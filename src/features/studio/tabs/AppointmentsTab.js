import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, day, openSignedLink, refreshCounts, rupees, todayIndia, uploadFile } from '../api';
import { Badge, Button, Check, DataTable, Drawer, ErrorBox, Input, Label, MoreMenu, Notice, Panel, SectionTabs, Select, Stat, Textarea } from '../components/ui';
import PhoneInput, { formatPhone, waDigits } from '../components/PhoneInput';

const STATUS = {
  held: ['Held', 'neutral'], booked: ['Booked', 'warn'], confirmed: ['Confirmed', 'ok'], checked_in: ['In studio', 'info'],
  completed: ['Done', 'ok'], no_show: ['No-show', 'danger'], cancelled: ['Cancelled', 'neutral'],
};
const time = (iso) => new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
const shiftDate = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const phoneDigits = (p) => String(p || '').replace(/\D/g, '');

export default function AppointmentsTab({ role }) {
  const canBook = ['admin', 'manager', 'front_desk'].includes(role);
  const canSetup = ['admin', 'manager'].includes(role);
  const [date, setDate] = useState(todayIndia());
  const [rows, setRows] = useState([]);
  const [attention, setAttention] = useState(null);
  const [moving, setMoving] = useState(null);
  const [section, setSection] = useState('day');
  const [fromInquiry, setFromInquiry] = useState(null); // booking an inquiry: the form starts with its client and service
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api.get(`/booking/appointments?from=${date}&to=${date}`).then(setRows).catch(setError);
    if (canBook) api.get('/booking/attention').then((a) => { setAttention(a); refreshCounts(); }).catch(() => {});
  }, [date, canBook]);
  useEffect(() => { load(); }, [load]);
  // Appointments turn Done by themselves when the client signs their consent form; keep the day current.
  useEffect(() => { const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const act = (id, action, body) => api.post(`/booking/appointments/${id}/${action}`, body).then(load).catch(setError);
  const byArtist = useMemo(() => {
    const m = new Map();
    for (const r of rows) m.set(r.employee.name, [...(m.get(r.employee.name) || []), r]);
    return [...m.entries()];
  }, [rows]);

  const needsCall = attention ? attention.unconfirmed.length + attention.conflicts.length : 0;
  const sections = [['day', 'Day'], ...(canBook ? [['new', 'New appointment'], ['inquiries', 'Inquiries']] : []), ...(canSetup ? [['setup', 'Setup']] : [])];

  return (
    <div className="space-y-4">
      <SectionTabs label="Appointment sections" items={sections.map(([k, l]) => [k, l, k === 'day' ? needsCall : 0])} value={section} onChange={(k) => { setSection(k); if (k !== 'new') setFromInquiry(null); }} />

      {section === 'day' && <>
      {attention && (attention.unconfirmed.length > 0 || attention.conflicts.length > 0) && (
        <Panel title="Needs a call">
          <div className="space-y-2 text-sm">
            {attention.conflicts.map((b) => (
              <AttentionRow key={`c${b.id}`} b={b} reason={<Badge tone="danger">{b.conflict}</Badge>} onMove={() => setMoving(b)} />
            ))}
            {attention.unconfirmed.map((b) => (
              <AttentionRow key={`u${b.id}`} b={b} reason={<Badge tone="warn">Not confirmed yet</Badge>} onConfirm={() => act(b.id, 'confirm')} />
            ))}
          </div>
        </Panel>
      )}

      <Panel
        title={`Appointments · ${day(date)}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDate(shiftDate(date, -1))} aria-label="Previous day">‹</Button>
            <Input type="date" className="!w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
            <Button variant="secondary" onClick={() => setDate(shiftDate(date, 1))} aria-label="Next day">›</Button>
            <Button variant="secondary" onClick={() => setDate(todayIndia())}>Today</Button>
            {canBook && <Button onClick={() => setSection('new')}>New appointment</Button>}
          </>
        }
      >
        <ErrorBox error={error} />
        {byArtist.length === 0 && <p className="text-white/60 text-sm py-6 text-center">No appointments on this day.</p>}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {byArtist.map(([artist, list]) => (
            <div key={artist} className="bg-black/30 rounded-xl p-3 space-y-2">
              <h3 className="font-semibold">{artist}</h3>
              {list.map((b) => <BookingCard key={b.id} b={b} canBook={canBook} act={act} onMove={() => setMoving(b)} onChanged={load} onError={setError} />)}
            </div>
          ))}
        </div>
      </Panel>

      </>}

      {moving && <Reschedule booking={moving} onClose={() => setMoving(null)} onDone={() => { setMoving(null); load(); }} />}
      {section === 'new' && canBook && <NewBooking key={fromInquiry?.id ?? 'new'} inquiry={fromInquiry} role={role} onBooked={(b) => { setFromInquiry(null); setDate(new Date(b.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })); load(); }} onShowDay={() => setSection('day')} />}
      {section === 'inquiries' && canBook && <Inquiries onBook={(q) => { setFromInquiry(q); setSection('new'); }} />}
      {section === 'setup' && canSetup && <Setup isOwner={role === 'admin'} />}
    </div>
  );
}

/** One appointment on the day: who and what, its state, the next step as one button, the rest under More. */
function BookingCard({ b, canBook, act, onMove, onChanged, onError }) {
  const [panel, setPanel] = useState(null);
  const upcoming = ['booked', 'confirmed'].includes(b.status);
  const next = b.status === 'booked' && canBook ? ['Mark confirmed', () => act(b.id, 'confirm')]
    : upcoming ? ['Arrived', () => act(b.id, 'check-in')]
    : b.status === 'checked_in' ? ['Done', () => act(b.id, 'complete')] : null;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold tabular-nums">{time(b.startsAt)} <span className="font-normal text-white/50 text-xs">· {b.durationMinutes} min</span></div>
          <div className="text-sm">{b.customer.name} <span className="text-white/50">· {b.catalogItem.name}</span></div>
          <div className="text-xs text-white/45">{formatPhone(b.customer.phone)}{b.source !== 'staff' ? ` · via ${b.source}` : ''}</div>
        </div>
        <Badge tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge>
      </div>
      {(b.advancePaid > 0 || b.advanceRequired || b.quotedTotal != null || b.conflict || b.designStyle || b.designTitle || b.hasDesign || b.notes) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
          {b.conflict && <Badge tone="danger">{b.conflict}</Badge>}
          {b.advancePaid > 0 ? <span>Advance {rupees(b.advancePaid)}</span> : b.advanceRequired && <Badge tone="danger">Take advance</Badge>}
          {b.quotedTotal != null && <span className="tabular-nums">Total {rupees(b.quotedTotal)} · due {rupees(b.balanceDue)}</span>}
          {(b.designTitle || b.designStyle) && <span>{[b.designTitle, b.designStyle].filter(Boolean).join(' · ')}</span>}
          {b.hasDesign && <button type="button" className="underline hover:text-white" onClick={() => openSignedLink(`/booking/appointments/${b.id}/design`).catch(onError)}>Design</button>}
          {b.notes && <span className="basis-full text-white/50">{b.notes}</span>}
        </div>
      )}
      {(next || canBook) && !panel && (
        <div className="flex items-center gap-2">
          {next && <Button size="sm" variant={b.status === 'checked_in' ? 'success' : 'secondary'} onClick={next[1]}>{next[0]}</Button>}
          {canBook && <MoreMenu items={[
            { label: 'Arrived', onClick: () => act(b.id, 'check-in'), hidden: b.status !== 'booked' },
            { label: 'Move', onClick: onMove, hidden: !upcoming },
            { label: b.advancePaid > 0 ? 'Add advance' : 'Record advance', onClick: () => setPanel('advance'), hidden: !upcoming },
            { label: b.catalogItem.category === 'tattoo' ? 'Price & design' : 'Price', onClick: () => setPanel('details'), hidden: !['booked', 'confirmed', 'checked_in'].includes(b.status) },
            { label: 'No-show', onClick: () => act(b.id, 'no-show'), hidden: !(upcoming && new Date(b.startsAt) < new Date()) },
            { label: 'Cancel appointment', onClick: () => setPanel('cancel'), danger: true, hidden: !['booked', 'confirmed', 'held'].includes(b.status) },
          ]} />}
        </div>
      )}
      {panel === 'advance' && <AdvanceButton booking={b} startOpen onClose={() => setPanel(null)} onDone={() => { setPanel(null); onChanged(); }} />}
      {panel === 'details' && <DetailsButton booking={b} startOpen onClose={() => setPanel(null)} onDone={() => { setPanel(null); onChanged(); }} />}
      {panel === 'cancel' && <CancelButton startOpen onClose={() => setPanel(null)} onCancel={(reason) => { setPanel(null); act(b.id, 'cancel', { reason }); }} />}
    </div>
  );
}

function AttentionRow({ b, reason, onConfirm, onMove }) {
  const msg = `Hi ${b.customer.name.split(' ')[0]}, this is Ink Atelier about your ${b.catalogItem.name.toLowerCase()} on ${new Date(b.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 py-2.5 last:border-0">
      <div>
        <div>{b.customer.name} · {b.catalogItem.name} with {b.employee.name}</div>
        <div className="text-white/60">{new Date(b.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} · {formatPhone(b.customer.phone)}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {reason}
        <a className="px-2.5 py-1 text-xs rounded-md font-semibold bg-white/10 border border-white/20 hover:bg-white/20" href={`https://wa.me/${waDigits(b.customer.phone)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" title="Opens a WhatsApp chat with them, with a message ready to send">Message them</a>
        <a className="px-2.5 py-1 text-xs rounded-md font-semibold bg-white/10 border border-white/20 hover:bg-white/20" href={`tel:${b.customer.phone}`}>Call</a>
        {onConfirm && <Button size="sm" onClick={onConfirm}>Mark confirmed</Button>}
        {onMove && <Button size="sm" onClick={onMove}>Move</Button>}
      </div>
    </div>
  );
}

function CancelButton({ onCancel, startOpen = false, onClose }) {
  const [open, setOpenRaw] = useState(startOpen);
  const setOpen = (v) => { setOpenRaw(v); if (!v && onClose) onClose(); };
  const [reason, setReason] = useState('');
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Cancel</Button>;
  return (
    <div className="flex gap-1 w-full">
      <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />
      <Button size="sm" variant="danger" disabled={reason.trim().length < 3} onClick={() => onCancel(reason)}>Cancel it</Button>
      <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Keep</Button>
    </div>
  );
}

/** Pick a day and see free times per artist for a service. */
function SlotPicker({ serviceId, employeeId, duration, onPick, selected }) {
  const [date, setDate] = useState(todayIndia());
  const [free, setFree] = useState(null);
  const [error, setError] = useState(null);
  const [who, setWho] = useState(null);
  const minutes = Number(duration) >= 5 && Number(duration) <= 720 ? Math.round(Number(duration)) : null;
  useEffect(() => {
    if (!serviceId) { setFree(null); return; }
    setFree(null); setError(null);
    if (duration !== undefined && !minutes) return;
    api.get(`/booking/availability?serviceId=${serviceId}&date=${date}${employeeId ? `&employeeId=${employeeId}` : ''}${minutes ? `&duration=${minutes}` : ''}`).then(setFree).catch(setError);
  }, [serviceId, date, employeeId, duration, minutes]);
  const shown = free?.find((f) => f.employee.id === who) ?? free?.[0];
  const today = todayIndia();
  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      <div className="flex flex-wrap gap-3 items-end">
        <Label label="Date">
          <div className="flex items-center gap-1">
            <Button variant="secondary" disabled={date <= today} onClick={() => setDate(shiftDate(date, -1))} aria-label="Previous day">‹</Button>
            <Input type="date" className="!w-44" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
            <Button variant="secondary" onClick={() => setDate(shiftDate(date, 1))} aria-label="Next day">›</Button>
          </div>
        </Label>
        {free && free.length > 0 && (
          <Label label="Artist">
            <Select className="!w-56" value={shown?.employee.id ?? ''} onChange={(e) => setWho(Number(e.target.value))}>
              {free.map((f) => <option key={f.employee.id} value={f.employee.id}>{f.employee.name} ({f.slots.length} free)</option>)}
            </Select>
          </Label>
        )}
      </div>
      {!free && !error && <p className="text-sm text-white/50">Finding free times…</p>}
      {free && free.length === 0 && <p className="text-sm text-white/60">No free times on {day(date)}. Try another day, or check working hours in Staff.</p>}
      {shown && (
        <div className="grid grid-cols-4 sm:grid-cols-6 xl:grid-cols-8 gap-1.5">
          {shown.slots.map((t) => {
            const on = selected?.startsAt === t && selected?.employeeId === shown.employee.id;
            return (
              <button key={t} type="button" aria-pressed={on} onClick={() => onPick({ employeeId: shown.employee.id, startsAt: t, employeeName: shown.employee.name })}
                className={`py-1.5 rounded-md text-sm tabular-nums border transition-colors ${on ? 'bg-white text-black border-white' : 'border-white/10 bg-white/[0.03] hover:bg-white/10'}`}>
                {time(t)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NewBooking({ onBooked, onShowDay, inquiry }) {
  const [services, setServices] = useState([]);
  const [customers, setCustomers] = useState([]);
  // From an inquiry: its client, or someone new with the name and number it noted.
  const [search, setSearch] = useState(inquiry?.customer ? `${inquiry.customer.name} · ${formatPhone(inquiry.customer.phone)}` : '');
  const [customerId, setCustomerId] = useState(inquiry?.customer ? inquiry.customer.id : '');
  const [newClient, setNewClient] = useState({ name: inquiry && !inquiry.customer ? inquiry.contactName || '' : '', phone: inquiry && !inquiry.customer ? inquiry.contactPhone || '' : '' });
  const [serviceId, setServiceId] = useState(inquiry?.catalogItem ? String(inquiry.catalogItem.id) : '');
  const [duration, setDuration] = useState('');
  const [slot, setSlot] = useState(null);
  const [notes, setNotes] = useState([inquiry?.interest, inquiry?.notes].filter(Boolean).join('. '));
  const [total, setTotal] = useState('');
  const [advance, setAdvance] = useState(EMPTY_ADVANCE());
  const [style, setStyle] = useState('');
  const [designTitle, setDesignTitle] = useState('');
  const [otherStyle, setOtherStyle] = useState('');
  const [design, setDesign] = useState(null);
  const [styles, setStyles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [addingClient, setAddingClient] = useState(Boolean(inquiry && !inquiry.customer));
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  useEffect(() => {
    api.get('/booking/services?all=1').then(setServices).catch(setError);
    api.get('/customer').then(setCustomers).catch(() => {});
    api.get('/booking/tattoo-styles').then(setStyles).catch(() => {});
  }, []);
  const service = services.find((s) => s.id === Number(serviceId));
  // A service carried over from an inquiry gets its usual length once the services have loaded.
  useEffect(() => { if (service && !duration) setDuration(String(service.durationMinutes || 60)); }, [service, duration]);
  const isTattoo = service?.category === 'tattoo';
  const designStyle = style === 'Other' ? otherStyle.trim() : style;
  const advanceAmount = advance.on ? Number(advance.amount) || 0 : 0;
  const totalAmount = total === '' ? null : Number(total);
  const overTotal = totalAmount != null && advanceAmount > totalAmount;
  const matches = search.trim() && !customerId
    ? customers.filter((c) => c.name?.toLowerCase().includes(search.toLowerCase()) || phoneDigits(c.phone).includes(search.replace(/\D/g, '') || '~')).slice(0, 6)
    : [];

  const book = async () => {
    setError(null); setBusy(true);
    try {
      const b = await api.post('/booking/appointments', {
        ...(customerId ? { customerId: Number(customerId) } : { newCustomer: newClient }),
        catalogItemId: Number(serviceId), employeeId: slot.employeeId, startsAt: slot.startsAt, durationMinutes: Math.round(Number(duration)), ...(notes ? { notes } : {}),
        ...(totalAmount != null ? { quotedTotal: totalAmount } : {}),
        ...(isTattoo && designStyle ? { designStyle } : {}),
        ...(isTattoo && designTitle.trim() ? { designTitle: designTitle.trim() } : {}),
        ...(advanceAmount > 0 ? { advance: { amount: advanceAmount, method: advance.method, receivedOn: advance.receivedOn, ...(advance.reference.trim() ? { reference: advance.reference.trim() } : {}) } } : {}),
        ...(inquiry && (!inquiry.customer || Number(customerId) === inquiry.customer.id) ? { inquiryId: inquiry.id } : {}),
      });
      let designNote = '';
      if (isTattoo && design) {
        try { await uploadFile(`/booking/appointments/${b.id}/design`, design); } catch (e) { designNote = ` The design picture didn't upload (${e.message}); add it from the appointment's Details.`; }
      }
      setDone(`Booked ${service?.name} with ${slot.employeeName} at ${time(slot.startsAt)}, ${day(new Date(slot.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))}.${advanceAmount ? ` Advance ${rupees(advanceAmount)} recorded.` : ''} They get a WhatsApp confirmation; send the consent form from Forms when they arrive.${b.advanceRequired && !advanceAmount ? ' This client has missed appointments before: take an advance.' : ''}${designNote}`);
      setSlot(null); setNotes(''); setCustomerId(''); setSearch(''); setNewClient({ name: '', phone: '' }); setAddingClient(false);
      setTotal(''); setAdvance(EMPTY_ADVANCE()); setStyle(''); setOtherStyle(''); setDesign(null); setDesignTitle('');
      onBooked(b);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  const clientReady = customerId || (addingClient && newClient.name && newClient.phone);
  const clientName = customerId ? search.split(' · ')[0] : newClient.name;
  const missing = !clientReady ? 'Choose or add the client' : !serviceId ? 'Choose the service' : !slot ? 'Pick a time' : null;
  return (
    <Panel title="New appointment">
      <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="space-y-5 min-w-0">
          <ErrorBox error={error} />
          {done && <Notice>{done} <button type="button" className="underline" onClick={onShowDay}>See the day</button></Notice>}
          {inquiry && !done && <Notice>Booking the inquiry from {inquiryWho(inquiry)}{inquiry.interest ? ` (${inquiry.interest})` : ''}.{inquiry.customer ? '' : ' Add their name and mobile to make them a client.'} Once booked it counts as converted.</Notice>}
          {services.length === 0 && <p className="text-sm text-white/60">No active services yet. Add services in Settings → Services you bill.</p>}

          {customerId ? (
            <Label label="Client">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2">
                <span className="truncate">{search}</span>
                <button type="button" className="text-sm underline text-white/60 hover:text-white shrink-0" onClick={() => { setCustomerId(''); setSearch(''); }}>Change</button>
              </div>
            </Label>
          ) : addingClient ? (
            <div className="space-y-1">
              <div className="grid sm:grid-cols-2 gap-3">
                <Label label="New client: name"><Input value={newClient.name} placeholder="Full name" onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} /></Label>
                <Label label="Mobile"><PhoneInput value={newClient.phone} onChange={(v) => setNewClient({ ...newClient, phone: v })} /></Label>
              </div>
              <button type="button" className="text-sm underline text-white/60 hover:text-white" onClick={() => { setAddingClient(false); setNewClient({ name: '', phone: '' }); }}>Search existing clients instead</button>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="relative">
                <Label label="Client">
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone…" autoComplete="off" name="client-search-nofill" />
                </Label>
                {matches.length > 0 && (
                  <ul className="absolute z-20 top-full mt-1 w-full rounded-lg bg-neutral-950 border border-white/15 divide-y divide-white/10 shadow-xl">
                    {matches.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-white/10" onClick={() => { setCustomerId(c.id); setSearch(`${c.name} · ${formatPhone(c.phone)}`); }}>{c.name} <span className="text-white/50">· {formatPhone(c.phone)}</span></button></li>)}
                  </ul>
                )}
              </div>
              <button type="button" className="text-sm underline text-white/60 hover:text-white" onClick={() => { setAddingClient(true); setNewClient({ name: /\d/.test(search) ? '' : search.trim(), phone: /\d/.test(search) ? search.replace(/[^\d+]/g, '') : '' }); setSearch(''); }}>+ New client</button>
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
            <Label label="Service">
              <ServicePicker services={services} value={service}
                onChange={(sv) => { setServiceId(sv ? String(sv.id) : ''); setSlot(null); setTotal(''); setDuration(sv ? String(sv.durationMinutes || 60) : ''); }} />
            </Label>
            <Label label="Minutes">
              <Input className="!w-24" type="number" min="5" max="720" step="5" value={duration} disabled={!serviceId} onChange={(e) => { setDuration(e.target.value); setSlot(null); }} />
            </Label>
          </div>

          {serviceId && <SlotPicker serviceId={serviceId} duration={duration} onPick={setSlot} selected={slot} />}

          {serviceId && (
            <div className="border-t border-white/10 pt-4">
              <button type="button" className="text-sm text-white/70 hover:text-white flex items-center gap-2" onClick={() => setMore(!more)} aria-expanded={more}>
                <span className={`transition-transform ${more ? 'rotate-90' : ''}`}>›</span>
                Price, advance{isTattoo ? ', design' : ''} and notes <span className="text-white/40">(optional)</span>
              </button>
              {more && (
                <div className="grid sm:grid-cols-2 gap-4 mt-3">
                  <div className="space-y-3">
                    <Label label="Total for this service ₹" hint={service ? `List price ${rupees(service.price)}` : undefined}>
                      <Input type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} placeholder={service ? String(Number(service.price)) : ''} />
                    </Label>
                    <AdvanceFields value={advance} onChange={setAdvance} />
                    {overTotal && <p className="text-sm text-amber-200">The advance is more than the total.</p>}
                  </div>
                  <div className="space-y-3">
                    {isTattoo && (
                      <>
                        <Label label="Design" hint="In the confirmation message, e.g. Lord Shiva portrait">
                          <Input value={designTitle} maxLength={80} onChange={(e) => setDesignTitle(e.target.value)} placeholder="What the tattoo is" />
                        </Label>
                        <Label label="Tattoo style">
                          <Select value={style} onChange={(e) => setStyle(e.target.value)}>
                            <option value="">Choose…</option>
                            {styles.map((x) => <option key={x} value={x}>{x}</option>)}
                          </Select>
                        </Label>
                        {style === 'Other' && <Input value={otherStyle} maxLength={60} onChange={(e) => setOtherStyle(e.target.value)} placeholder="Describe the style" aria-label="Other style" />}
                        <DesignPicker file={design} onChange={setDesign} />
                      </>
                    )}
                    <Label label="Notes for the artist"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Reference on WhatsApp, left forearm" /></Label>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="lg:sticky lg:top-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white/60">Summary</h3>
          <dl className="text-sm space-y-2">
            <SumRow label="Client" value={clientName} />
            <SumRow label="Service" value={service?.name} />
            <SumRow label="With" value={slot?.employeeName} />
            <SumRow label="When" value={slot ? `${new Date(slot.startsAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' })}, ${time(slot.startsAt)}` : null} />
            <SumRow label="Length" value={serviceId && duration ? `${duration} min` : null} />
            {serviceId && <SumRow label="Total" value={rupees(totalAmount ?? Number(service?.price || 0))} />}
            {advanceAmount > 0 && <SumRow label="Advance" value={`− ${rupees(advanceAmount)}`} />}
            {advanceAmount > 0 && !overTotal && <SumRow label="To pay" value={<b>{rupees((totalAmount ?? Number(service?.price || 0)) - advanceAmount)}</b>} />}
          </dl>
          <Button className="w-full" busy={busy} disabled={!!missing || overTotal} onClick={book}>Book appointment</Button>
          <p className="text-xs text-white/45 text-center">{missing || 'They get a WhatsApp confirmation and reminders.'}</p>
        </aside>
      </div>
    </Panel>
  );
}

function Reschedule({ booking, onDone, onClose }) {
  const [slot, setSlot] = useState(null);
  const [anyone, setAnyone] = useState(false);
  const [error, setError] = useState(null);
  const move = async () => {
    try {
      await api.post(`/booking/appointments/${booking.id}/reschedule`, { startsAt: slot.startsAt, employeeId: slot.employeeId });
      onDone();
    } catch (e) { setError(e); }
  };
  return (
    <Drawer title={`Move ${booking.customer.name}'s ${booking.catalogItem.name}`} onClose={onClose}>
      <div className="space-y-4">
        <ErrorBox error={error} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={anyone} onChange={(e) => setAnyone(e.target.checked)} /> Show other artists too</label>
        <SlotPicker serviceId={booking.catalogItem.id} employeeId={anyone ? undefined : booking.employee.id} duration={booking.durationMinutes} onPick={setSlot} selected={slot} />
        <Button disabled={!slot} onClick={move}>{slot ? `Move to ${time(slot.startsAt)} with ${slot.employeeName}` : 'Choose a new time'}</Button>
        <p className="text-xs text-white/50">The client gets a new confirmation and reminders on WhatsApp.</p>
      </div>
    </Drawer>
  );
}

function Setup({ isOwner }) {
  const [people, setPeople] = useState([]);
  const [services, setServices] = useState([]);
  const [closures, setClosures] = useState([]);
  const [settings, setSettings] = useState(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => {
    api.get('/staff/performers').then(setPeople).catch(setError);
    api.get('/catalog?category=').then((items) => setServices(items.filter((i) => i.kind === 'service'))).catch(setError);
    api.get('/booking/closures').then(setClosures).catch(() => {});
    api.get('/booking/settings').then(setSettings).catch(() => {});
    api.get('/public/features').then((f) => setOnline(!!f.onlineBooking)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  const saveService = (id, patch) => api.patch(`/catalog/${id}`, patch).then(() => { setNotice('Service updated.'); load(); }).catch(setError);
  const noHours = people.filter((x) => !x.hasHours);

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />
      {notice && <Notice>{notice}</Notice>}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Box title="Working hours" hint="Set per person in Staff → the person → Working hours. Leave and closed days are taken out.">
          {people.length === 0 ? <p className="text-sm text-white/60">No artists, piercers or PMU artists yet.</p> : (
            <ul className="text-sm divide-y divide-white/10">
              {people.map((x) => (
                <li key={x.id} className="flex items-center justify-between py-1.5">
                  <span>{x.name}</span>
                  {x.hasHours ? <Badge tone="ok">Set</Badge> : <Badge tone="warn">Not set: no times offered</Badge>}
                </li>
              ))}
            </ul>
          )}
          {noHours.length > 0 && <p className="text-xs text-white/45 mt-2">Who can do each service follows their role (tattoo artist, piercer, PMU artist).</p>}
        </Box>
        {isOwner && <Box title="Studio closed" hint="Existing bookings on a closed day appear under Needs a call."><Closures closures={closures} onChanged={load} onError={setError} /></Box>}
      </div>
      {isOwner && settings && <Box title="Booking rules"><BookingRules settings={settings} online={online} onSaved={() => setNotice('Booking rules saved.')} onError={setError} /></Box>}
      {online && (
        <Box title="Services clients can book online" hint="Ticked services are offered by the website assistant, with their length.">
          <DataTable rows={services} columns={[
            { key: 'name', label: 'Service' },
            { key: 'category', label: 'Category' },
            { key: 'duration', label: 'Minutes', render: (r) => (isOwner ? <Input className="!w-24" type="number" min="5" step="5" defaultValue={r.durationMinutes ?? ''} onBlur={(e) => e.target.value && Number(e.target.value) !== r.durationMinutes && saveService(r.id, { durationMinutes: Number(e.target.value) })} aria-label={`${r.name} minutes`} /> : r.durationMinutes) },
            { key: 'bookable', label: 'Online', render: (r) => (isOwner ? <input type="checkbox" checked={!!r.bookable} disabled={!r.durationMinutes} onChange={(e) => saveService(r.id, { bookable: e.target.checked })} aria-label={`${r.name} bookable`} /> : r.bookable ? 'Yes' : 'No') },
          ]} />
        </Box>
      )}
      {!online && <p className="text-xs text-white/45">Online booking is off: clients call or WhatsApp the studio. It can be switched on in Settings → Chat assistant.</p>}
    </div>
  );
}

function Box({ title, hint, children }) {
  return (
    <section className="bg-black/55 backdrop-blur-lg border border-white/15 rounded-2xl p-4 sm:p-5 space-y-3 text-white">
      <div>
        <h2>{title}</h2>
        {hint && <p className="text-xs text-white/50 mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Closures({ closures, onChanged, onError }) {
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="space-y-3">
      {closures.length === 0 && <p className="text-sm text-white/50">No closed days coming up.</p>}
      <ul className="text-sm divide-y divide-white/10">
        {closures.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
            <span>{day(c.date)}{c.note ? <span className="text-white/50"> · {c.note}</span> : ''}</span>
            <Button variant="secondary" onClick={() => api.del(`/booking/closures/${c.id}`).then(onChanged).catch(onError)}>Reopen</Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 items-end">
        <Label label="Date"><Input type="date" min={todayIndia()} value={date} onChange={(e) => setDate(e.target.value)} /></Label>
        <Label label="Reason"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Diwali" /></Label>
        <Button variant="secondary" disabled={!date} onClick={() => api.post('/booking/closures', { date, ...(note ? { note } : {}) }).then(() => { setDate(''); setNote(''); onChanged(); }).catch(onError)}>Close that day</Button>
      </div>
    </div>
  );
}

function BookingRules({ settings, online, onSaved, onError }) {
  const [s, setS] = useState(settings);
  const num = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const save = () => api.put('/booking/settings', {
    slotStepMinutes: Number(s.slotStepMinutes), minNoticeMinutes: Number(s.minNoticeMinutes), maxDaysAhead: Number(s.maxDaysAhead),
    holdMinutes: Number(s.holdMinutes), bufferMinutes: Number(s.bufferMinutes),
    noShowAdvanceThreshold: Number(s.noShowAdvanceThreshold),
  }).then(onSaved).catch(onError);
  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Label label="Times offered every (min)"><Select value={s.slotStepMinutes} onChange={num('slotStepMinutes')}>{[5, 10, 15, 20, 30, 60].map((v) => <option key={v} value={v}>{v}</option>)}</Select></Label>
        <Label label="Clean-up after each (min)"><Input type="number" min="0" value={s.bufferMinutes} onChange={num('bufferMinutes')} /></Label>
        <Label label="Minimum notice (min)"><Input type="number" min="0" value={s.minNoticeMinutes} onChange={num('minNoticeMinutes')} /></Label>
        <Label label="Book up to (days ahead)"><Input type="number" min="1" value={s.maxDaysAhead} onChange={num('maxDaysAhead')} /></Label>
        <Label label="Advance needed after no-shows"><Input type="number" min="1" value={s.noShowAdvanceThreshold} onChange={num('noShowAdvanceThreshold')} /></Label>
        {online && <Label label="Online hold (min)"><Input type="number" min="5" value={s.holdMinutes} onChange={num('holdMinutes')} /></Label>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-white/50">Confirmations and reminders: Settings → WhatsApp messages. Consent forms are sent from Forms when the client arrives.</p>
        <Button variant="secondary" onClick={save}>Save rules</Button>
      </div>
    </div>
  );
}

const CATEGORY_LABEL = { tattoo: 'Tattoo', piercing: 'Piercing', pmu: 'Permanent makeup', other: 'Other' };

/** Search the services by name or category; the chosen one shows with Change. Arrow keys and Enter work. */
function ServicePicker({ services, value, onChange }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = services.filter((s) => {
    const hay = `${s.name} ${s.category} ${CATEGORY_LABEL[s.category] || ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const pick = (s) => { onChange(s); setQ(''); setOpen(false); };
  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2">
        <span className="truncate">{value.name}<span className="text-white/50">{value.durationMinutes ? ` · ${value.durationMinutes} min` : ''} · {rupees(value.price)}</span></span>
        <button type="button" className="text-sm underline text-white/60 hover:text-white shrink-0" onClick={() => { onChange(null); setOpen(true); }}>Change</button>
      </div>
    );
  }
  let lastCat = null;
  return (
    <div className="relative">
      <Input value={q} autoComplete="off" name="service-search-nofill" placeholder={`Search ${services.length} services, e.g. helix, tattoo, brows`}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && list[active]) { e.preventDefault(); pick(list[active]); }
          if (e.key === 'Escape') setOpen(false);
        }} />
      {open && (
        <ul className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-lg bg-neutral-950 border border-white/15 shadow-xl">
          {list.length === 0 && <li className="px-3 py-2 text-sm text-white/50">No service matches "{q}"</li>}
          {list.map((s, i) => {
            const head = s.category !== lastCat ? (lastCat = s.category, <li key={`h-${s.category}`} className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-white/40">{CATEGORY_LABEL[s.category] || s.category}</li>) : null;
            return (
              <React.Fragment key={s.id}>
                {head}
                <li>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} onMouseEnter={() => setActive(i)}
                    className={`w-full text-left px-3 py-2 text-sm ${i === active ? 'bg-white/10' : 'hover:bg-white/10'}`}>
                    {s.name}<span className="text-white/50">{s.durationMinutes ? ` · ${s.durationMinutes} min` : ''} · {rupees(s.price)}</span>
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SumRow({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-white/50">{label}</dt>
      <dd className={`text-right ${value ? '' : 'text-white/25'}`}>{value || '—'}</dd>
    </div>
  );
}

/** Records money taken ahead of the appointment; it is used on the bill later (Billing → "Use advance"). */
function AdvanceButton({ booking, onDone, startOpen = false, onClose }) {
  const [open, setOpenRaw] = useState(startOpen);
  const setOpen = (v) => { setOpenRaw(v); if (!v && onClose) onClose(); };
  const [a, setA] = useState({ ...EMPTY_ADVANCE(), on: true });
  const [error, setError] = useState(null);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>{booking.advancePaid > 0 ? 'Add advance' : 'Record advance'}</Button>;
  const save = async () => {
    try {
      await api.post('/advances', { customerId: booking.customer.id, bookingId: booking.id, amount: Number(a.amount), method: a.method, receivedOn: a.receivedOn, ...(a.reference.trim() ? { reference: a.reference.trim() } : {}) });
      setOpen(false); onDone();
    } catch (e) { setError(e); }
  };
  return (
    <div className="w-full rounded-lg bg-black/40 p-2 space-y-2">
      <ErrorBox error={error} />
      <AdvanceFields value={a} onChange={setA} always />
      <div className="flex gap-2"><Button size="sm" onClick={save} disabled={!(Number(a.amount) > 0)}>Save advance</Button><Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Close</Button></div>
    </div>
  );
}

const EMPTY_ADVANCE = () => ({ on: false, amount: '', method: 'upi', receivedOn: todayIndia(), reference: '' });

/** Advance taken: amount, how, the day it was paid and a reference. With `always`, there's no on/off tick. */
function AdvanceFields({ value: a, onChange, always = false }) {
  const set = (patch) => onChange({ ...a, ...patch });
  return (
    <div className="space-y-2">
      {!always && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a.on} onChange={(e) => set({ on: e.target.checked })} /> Advance received</label>}
      {(always || a.on) && (
        <div className="grid grid-cols-2 gap-2">
          <Label label="Advance ₹"><Input type="number" min="1" value={a.amount} onChange={(e) => set({ amount: e.target.value })} /></Label>
          <Label label="Paid on"><Input type="date" max={todayIndia()} value={a.receivedOn} onChange={(e) => set({ receivedOn: e.target.value })} /></Label>
          <Label label="How"><Select value={a.method} onChange={(e) => set({ method: e.target.value })}><option value="upi">UPI</option><option value="card">Card</option><option value="cash">Cash</option></Select></Label>
          <Label label="Reference (optional)"><Input value={a.reference} maxLength={60} onChange={(e) => set({ reference: e.target.value })} placeholder="UPI ref" /></Label>
        </div>
      )}
    </div>
  );
}

/** Choose the design picture, with a small preview. */
function DesignPicker({ file, onChange }) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <div className="space-y-2">
      <span className="block text-sm text-white/80">Design picture</span>
      <div className="flex items-center gap-3">
        {url && <img src={url} alt="Design" className="h-20 w-20 rounded-lg object-cover border border-white/10" />}
        <label className="cursor-pointer rounded-lg border border-white/20 px-3 py-2 text-sm hover:bg-white/10">
          {file ? 'Change picture' : 'Upload picture'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f && f.size > 10 * 1024 * 1024) { window.alert('The picture is too big (10 MB at most).'); return; } onChange(f || null); e.target.value = ''; }} />
        </label>
        {file && <button type="button" className="text-xs underline text-white/60 hover:text-white" onClick={() => onChange(null)}>Remove</button>}
      </div>
      <p className="text-xs text-white/45">JPG, PNG or WebP, up to 10 MB. The artist sees it on the appointment.</p>
    </div>
  );
}

/** The agreed total, and for tattoos the style and design picture, changed after booking. */
function DetailsButton({ booking: b, onDone, startOpen = false, onClose }) {
  const tattoo = b.catalogItem.category === 'tattoo';
  const [open, setOpenRaw] = useState(startOpen);
  const setOpen = (v) => { setOpenRaw(v); if (!v && onClose) onClose(); };
  const [total, setTotal] = useState(b.quotedTotal != null ? String(b.quotedTotal) : '');
  const [style, setStyle] = useState(b.designStyle || '');
  const [title, setTitle] = useState(b.designTitle || '');
  const [design, setDesign] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>{tattoo ? 'Price & design' : 'Price'}</Button>;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.patch(`/booking/appointments/${b.id}/details`, { quotedTotal: total === '' ? null : Number(total), ...(tattoo ? { designStyle: style.trim() || null, designTitle: title.trim() || null } : {}) });
      if (tattoo && design) await uploadFile(`/booking/appointments/${b.id}/design`, design);
      setOpen(false); onDone();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const removeDesign = async () => {
    if (!window.confirm('Remove the design picture?')) return;
    try { await api.del(`/booking/appointments/${b.id}/design`); onDone(); } catch (e) { setError(e); }
  };
  return (
    <div className="w-full rounded-lg bg-black/40 p-2 space-y-2">
      <ErrorBox error={error} />
      <Label label="Total for this service ₹"><Input type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} /></Label>
      {b.advancePaid > 0 && total !== '' && <p className="text-xs text-white/60">Advance {rupees(b.advancePaid)} · to pay {rupees(Math.max(0, Number(total) - b.advancePaid))}</p>}
      {tattoo && (
        <>
          <Label label="Design"><Input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Lord Shiva portrait" /></Label>
          <Label label="Style"><Input value={style} maxLength={60} onChange={(e) => setStyle(e.target.value)} placeholder="e.g. Fine line / minimal" /></Label>
          <DesignPicker file={design} onChange={setDesign} />
          {b.hasDesign && !design && <button type="button" className="text-xs underline text-white/60 hover:text-white" onClick={removeDesign}>Remove the current design picture</button>}
        </>
      )}
      <div className="flex gap-2"><Button size="sm" busy={busy} onClick={save}>Save</Button><Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Close</Button></div>
    </div>
  );
}

// ── Inquiries ─────────────────────────────────────────────

const SOURCE = { call: 'Phone call', whatsapp: 'WhatsApp', instagram: 'Instagram', walk_in: 'Walk-in', website: 'Website', other: 'Other' };
const INQUIRY_STATUS = { open: ['Open', 'warn'], converted: ['Booked', 'ok'], lost: ['Lost', 'neutral'] };
const MESSAGE = { sent: 'Sent', sending: 'Sending', delivered: 'Delivered', read: 'Seen', failed: 'Not delivered', skipped: 'Not sent' };
const PERIODS = [['month', 'This month'], ['30', 'Last 30 days'], ['year', 'This year'], ['all', 'All time']];
const istDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const periodRange = (p) => {
  const t = todayIndia();
  if (p === 'month') return [`${t.slice(0, 8)}01`, t];
  if (p === '30') return [shiftDate(t, -29), t];
  if (p === 'year') return [`${t.slice(0, 4)}-01-01`, t];
  return [null, null];
};
/** Who asked: the client, else the name, Instagram ID or number noted. */
const inquiryWho = (r) => r.customer?.name || r.contactName || (r.instagram ? `@${r.instagram}` : '') || formatPhone(r.contactPhone) || 'Unknown';
const pct = (n) => `${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;

/** People who called, messaged or walked in to ask: noted here, thanked on WhatsApp, Booked when they book. */
function Inquiries({ onBook }) {
  const [period, setPeriod] = useState('month');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // { inquiry, lost }
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [from, to] = periodRange(period);

  const load = useCallback(() => {
    const range = [from && `from=${from}`, to && `to=${to}`].filter(Boolean);
    const filters = [...range, status && `status=${status}`, q.trim() && `q=${encodeURIComponent(q.trim())}`].filter(Boolean);
    api.get(`/booking/inquiries?${filters.join('&')}`).then(setRows).catch(setError);
    api.get(`/booking/inquiries/stats?${range.join('&')}`).then(setStats).catch(setError);
  }, [from, to, status, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const reopen = (r) => api.patch(`/booking/inquiries/${r.id}`, { status: 'open' }).then(load).catch(setError);

  const columns = [
    { key: 'date', label: 'Asked on', render: (r) => <span className="whitespace-nowrap">{day(istDay(r.createdAt))}</span> },
    {
      key: 'client', label: 'Who', render: (r) => {
        const phone = r.customer?.phone || r.contactPhone;
        const sub = [inquiryWho(r) !== formatPhone(phone) && phone && formatPhone(phone), r.instagram && inquiryWho(r) !== `@${r.instagram}` && `@${r.instagram}`, !r.customer && 'not a client yet'].filter(Boolean);
        return <div><div>{inquiryWho(r)}</div>{sub.length > 0 && <div className="text-xs text-white/50">{sub.join(' · ')}</div>}</div>;
      },
    },
    {
      key: 'about', label: 'Asked about', render: (r) => (
        <div className="max-w-xs">
          <div>{r.interest || r.catalogItem?.name || '—'}</div>
          <div className="text-xs text-white/50">
            {[r.interest && r.catalogItem?.name, r.preferredDate && `wants ${day(r.preferredDate)}`, r.notes].filter(Boolean).join(' · ')}
          </div>
        </div>
      ),
    },
    { key: 'source', label: 'Came by', render: (r) => SOURCE[r.source] || r.source },
    {
      key: 'status', label: 'Status', render: (r) => {
        const [label, tone] = INQUIRY_STATUS[r.status] || [r.status];
        return (
          <div>
            <Badge tone={tone}>{label}</Badge>
            {r.status === 'converted' && r.booking && <div className="text-xs text-white/50 mt-1">for {day(istDay(r.booking.startsAt))}, {time(r.booking.startsAt)}</div>}
            {r.status === 'lost' && r.lostReason && <div className="text-xs text-white/50 mt-1">{r.lostReason}</div>}
          </div>
        );
      },
    },
    { key: 'message', label: 'WhatsApp', render: (r) => <span className="text-xs text-white/60" title={r.message?.error || ''}>{r.message ? MESSAGE[r.message.status] || r.message.status : 'Not sent'}</span> },
    {
      key: 'act', label: '', right: true, render: (r) => (
        <div className="flex justify-end gap-2">
          {r.status === 'open' && <Button size="sm" onClick={() => onBook(r)}>Book</Button>}
          <MoreMenu items={[
            { label: 'Edit details', onClick: () => setEditing({ inquiry: r, lost: false }) },
            { label: 'Mark lost', onClick: () => setEditing({ inquiry: r, lost: true }), hidden: r.status !== 'open' },
            { label: 'Reopen', onClick: () => reopen(r), hidden: r.status !== 'lost' },
          ]} />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {adding
        ? <NewInquiry onClose={() => setAdding(false)} onSaved={(msg) => { setAdding(false); setNotice(msg); load(); }} />
        : null}
      <Panel
        title="Inquiries"
        actions={
          <>
            <Select className="!w-auto" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period">
              {PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
            {!adding && <Button onClick={() => { setAdding(true); setNotice(null); }}>New inquiry</Button>}
          </>
        }
      >
        <div className="space-y-4">
          <ErrorBox error={error} />
          {notice && <Notice>{notice}</Notice>}
          {stats && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Stat label="Inquiries" value={stats.total} />
                <Stat label="Booked" value={`${stats.converted} · ${pct(stats.conversionRate)}`} />
                <Stat label="Still open" value={stats.open} tone={stats.open ? 'warn' : undefined} />
                <Stat label="Lost" value={stats.lost} />
              </div>
              {stats.bySource.length > 0 && (
                <p className="text-sm text-white/60">
                  {stats.bySource.map((x) => `${SOURCE[x.source] || x.source}: ${x.total} asked, ${x.converted} booked (${pct(x.conversionRate)})`).join(' · ')}
                </p>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2 items-center">
            <Select className="!w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="converted">Booked</option>
              <option value="lost">Lost</option>
            </Select>
            <Input className="!w-72" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or Instagram ID…" aria-label="Search inquiries" />
          </div>
          <DataTable pageSize={20} columns={columns} rows={rows} empty="No inquiries in this period." />
        </div>
      </Panel>
      {editing && <InquiryEdit inquiry={editing.inquiry} lost={editing.lost} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

/** Noting a new inquiry: who, what they asked about, how they reached us; a WhatsApp thank-you goes straight away. */
function NewInquiry({ onClose, onSaved }) {
  const [services, setServices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [existing, setExisting] = useState(false); // usually someone new: name, mobile, Instagram ID (any of them)
  const [contact, setContact] = useState({ name: '', phone: '', instagram: '' });
  const [service, setService] = useState(null);
  const [interest, setInterest] = useState('');
  const [source, setSource] = useState('call');
  const [preferredDate, setPreferredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [sendMessage, setSendMessage] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    api.get('/booking/services?all=1').then(setServices).catch(setError);
    api.get('/customer').then(setCustomers).catch(() => {});
  }, []);
  const matches = search.trim() && !customerId
    ? customers.filter((c) => c.name?.toLowerCase().includes(search.toLowerCase()) || phoneDigits(c.phone).includes(search.replace(/\D/g, '') || '~')).slice(0, 6)
    : [];
  const known = contact.name.trim() || contact.phone || contact.instagram.trim();
  const clientReady = existing ? customerId : known;
  const hasNumber = existing ? Boolean(customerId) : Boolean(contact.phone);
  const missing = !clientReady ? (existing ? 'Choose the client' : 'Add their name, mobile or Instagram ID') : !service && !interest.trim() ? 'Say what they asked about' : null;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.post('/booking/inquiries', {
        ...(existing
          ? { customerId: Number(customerId) }
          : { contact: { ...(contact.name.trim() ? { name: contact.name.trim() } : {}), ...(contact.phone ? { phone: contact.phone } : {}), ...(contact.instagram.trim() ? { instagram: contact.instagram.trim() } : {}) } }),
        source, sendMessage: sendMessage && hasNumber,
        ...(service ? { catalogItemId: service.id } : {}),
        ...(interest.trim() ? { interest: interest.trim() } : {}),
        ...(preferredDate ? { preferredDate } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      const m = r.message;
      onSaved(`Inquiry noted for ${inquiryWho(r)}.${!m ? '' : ['sent', 'delivered', 'read'].includes(m.status) ? ' The WhatsApp thank-you was sent.' : m.status === 'skipped' ? ' No WhatsApp sent: they asked not to get messages.' : ` The WhatsApp message didn't go out${m.error ? `: ${m.error}` : ''}.`}`);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  return (
    <Panel title="New inquiry" actions={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="space-y-4 max-w-3xl">
        <ErrorBox error={error} />
        {!existing ? (
          <div className="space-y-1">
            <div className="grid sm:grid-cols-3 gap-3">
              <Label label="Name (optional)"><Input value={contact.name} placeholder="If they gave it" onChange={(e) => setContact({ ...contact, name: e.target.value })} /></Label>
              <Label label="Mobile (optional)"><PhoneInput value={contact.phone} onChange={(v) => setContact({ ...contact, phone: v })} /></Label>
              <Label label="Instagram ID (optional)"><Input value={contact.instagram} placeholder="@their.id" autoComplete="off" onChange={(e) => setContact({ ...contact, instagram: e.target.value })} /></Label>
            </div>
            <p className="text-xs text-white/45">Fill in what you know; at least one. A mobile that's already a client's links that client.</p>
            <button type="button" className="text-sm underline text-white/60 hover:text-white" onClick={() => setExisting(true)}>An existing client instead</button>
          </div>
        ) : customerId ? (
          <Label label="Client">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2">
              <span className="truncate">{search}</span>
              <button type="button" className="text-sm underline text-white/60 hover:text-white shrink-0" onClick={() => { setCustomerId(''); setSearch(''); }}>Change</button>
            </div>
          </Label>
        ) : (
          <div className="space-y-1">
            <div className="relative">
              <Label label="Existing client">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone…" autoComplete="off" name="inquiry-client-search-nofill" />
              </Label>
              {matches.length > 0 && (
                <ul className="absolute z-20 top-full mt-1 w-full rounded-lg bg-neutral-950 border border-white/15 divide-y divide-white/10 shadow-xl">
                  {matches.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-white/10" onClick={() => { setCustomerId(c.id); setSearch(`${c.name} · ${formatPhone(c.phone)}`); }}>{c.name} <span className="text-white/50">· {formatPhone(c.phone)}</span></button></li>)}
                </ul>
              )}
            </div>
            <button type="button" className="text-sm underline text-white/60 hover:text-white" onClick={() => { setExisting(false); setCustomerId(''); setSearch(''); }}>Someone new instead</button>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-4">
          <Label label="How they reached us">
            <Select value={source} onChange={(e) => setSource(e.target.value)}>
              {Object.entries(SOURCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Label>
          <Label label="Preferred date (optional)"><Input type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} /></Label>
        </div>
        <Label label="Service (optional)"><ServicePicker services={services} value={service} onChange={setService} /></Label>
        <Label label="What they asked about" hint="Goes in the WhatsApp message, e.g. a half-sleeve tattoo">
          <Input value={interest} maxLength={200} onChange={(e) => setInterest(e.target.value)} placeholder={service ? service.name.toLowerCase() : 'e.g. a half-sleeve tattoo'} />
        </Label>
        <Label label="Notes (optional)"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Budget ₹15,000, sending references on Instagram" /></Label>
        <Check checked={sendMessage && hasNumber} disabled={!hasNumber} onChange={setSendMessage} label="Send the WhatsApp thank-you now"
          hint={hasNumber ? 'The Inquiry thank-you message (wording in Settings → WhatsApp messages).' : 'Needs their mobile number.'} />
        <div className="flex items-center gap-3">
          <Button busy={busy} disabled={!!missing} onClick={save}>Save inquiry</Button>
          {missing && <span className="text-xs text-white/50">{missing}</span>}
        </div>
      </div>
    </Panel>
  );
}

/** Changing an inquiry's details, or marking it lost with the reason. */
function InquiryEdit({ inquiry, lost, onClose, onSaved }) {
  const [contact, setContact] = useState({ name: inquiry.contactName || '', phone: inquiry.contactPhone || '', instagram: inquiry.instagram || '' });
  const [interest, setInterest] = useState(inquiry.interest || '');
  const [source, setSource] = useState(inquiry.source);
  const [preferredDate, setPreferredDate] = useState(inquiry.preferredDate ? inquiry.preferredDate.slice(0, 10) : '');
  const [notes, setNotes] = useState(inquiry.notes || '');
  const [reason, setReason] = useState(inquiry.lostReason || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.patch(`/booking/inquiries/${inquiry.id}`, lost
        ? { status: 'lost', lostReason: reason.trim() }
        : {
          interest: interest.trim(), source, preferredDate: preferredDate || null, notes: notes.trim(), ...(inquiry.status === 'lost' ? { lostReason: reason.trim() } : {}),
          ...(inquiry.customer ? {} : { contact: { name: contact.name.trim(), ...(contact.phone ? { phone: contact.phone } : {}), instagram: contact.instagram.trim() } }),
        });
      onSaved();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Drawer title={`${lost ? 'Mark lost' : 'Inquiry'} · ${inquiryWho(inquiry)}`} onClose={onClose} width="max-w-lg">
      <div className="space-y-4">
        <ErrorBox error={error} />
        {lost ? (
          <Label label="Why they didn't book (optional)"><Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Price too high, went elsewhere, no reply" /></Label>
        ) : (
          <>
            {!inquiry.customer && (
              <>
                <Label label="Name"><Input value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} /></Label>
                <Label label="Mobile"><PhoneInput value={contact.phone} onChange={(v) => setContact({ ...contact, phone: v })} /></Label>
                <Label label="Instagram ID"><Input value={contact.instagram} placeholder="@their.id" onChange={(e) => setContact({ ...contact, instagram: e.target.value })} /></Label>
              </>
            )}
            <Label label="What they asked about"><Input value={interest} maxLength={200} onChange={(e) => setInterest(e.target.value)} /></Label>
            <Label label="How they reached us">
              <Select value={source} onChange={(e) => setSource(e.target.value)}>
                {Object.entries(SOURCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Label>
            <Label label="Preferred date"><Input type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} /></Label>
            <Label label="Notes"><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Label>
            {inquiry.status === 'lost' && <Label label="Why they didn't book"><Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Label>}
          </>
        )}
        <Button busy={busy} onClick={save}>{lost ? 'Mark lost' : 'Save'}</Button>
      </div>
    </Drawer>
  );
}
