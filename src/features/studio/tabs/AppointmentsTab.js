import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, day, openSignedLink, rupees, todayIndia, uploadFile } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Label, Notice, Panel, Select } from '../components/ui';
import PhoneInput, { formatPhone, waDigits } from '../components/PhoneInput';

const STATUS = {
  held: ['Held', 'neutral'], booked: ['Booked', 'warn'], confirmed: ['Confirmed', 'ok'], checked_in: ['In studio', 'info'],
  completed: ['Done', 'ok'], no_show: ['No-show', 'danger'], cancelled: ['Cancelled', 'neutral'],
};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api.get(`/booking/appointments?from=${date}&to=${date}`).then(setRows).catch(setError);
    if (canBook) api.get('/booking/attention').then(setAttention).catch(() => {});
  }, [date, canBook]);
  useEffect(() => { load(); }, [load]);

  const act = (id, action, body) => api.post(`/booking/appointments/${id}/${action}`, body).then(load).catch(setError);
  const byArtist = useMemo(() => {
    const m = new Map();
    for (const r of rows) m.set(r.employee.name, [...(m.get(r.employee.name) || []), r]);
    return [...m.entries()];
  }, [rows]);

  return (
    <div className="space-y-6">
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
          </>
        }
      >
        <ErrorBox error={error} />
        {byArtist.length === 0 && <p className="text-white/60 text-sm">No appointments on this day.</p>}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {byArtist.map(([artist, list]) => (
            <div key={artist} className="bg-black/30 rounded-xl p-3 space-y-2">
              <h3 className="font-semibold">{artist}</h3>
              {list.map((b) => (
                <div key={b.id} className="rounded-lg border border-white/10 p-3 space-y-2">
                  <div className="flex justify-between gap-2">
                    <div>
                      <div className="font-semibold tabular-nums">{time(b.startsAt)}</div>
                      <div className="text-sm">{b.catalogItem.name} · {b.customer.name}</div>
                      <div className="text-xs text-white/50">{formatPhone(b.customer.phone)}{b.source !== 'staff' ? ` · via ${b.source}` : ''}</div>
                    </div>
                    <div className="text-right space-y-1">
                      <Badge tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge>
                      {b.advancePaid > 0
                        ? <div><Badge tone="ok">Advance {rupees(b.advancePaid)} paid</Badge></div>
                        : b.advanceRequired && <div><Badge tone="danger">Take advance</Badge></div>}
                      {b.quotedTotal != null && <div className="text-xs text-white/60 tabular-nums">Total {rupees(b.quotedTotal)} · due {rupees(b.balanceDue)}</div>}
                      {b.conflict && <div><Badge tone="danger">{b.conflict}</Badge></div>}
                    </div>
                  </div>
                  {b.notes && <p className="text-xs text-white/60">{b.notes}</p>}
                  {(b.designStyle || b.hasDesign) && (
                    <p className="text-xs text-white/70 flex flex-wrap items-center gap-2">
                      {b.designStyle && <span><span className="text-white/45">Style </span>{b.designStyle}</span>}
                      {b.hasDesign && <button type="button" className="underline hover:text-white" onClick={() => openSignedLink(`/booking/appointments/${b.id}/design`).catch(setError)}>View design</button>}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {b.status === 'booked' && canBook && <Button variant="secondary" onClick={() => act(b.id, 'confirm')}>Confirmed</Button>}
                    {['booked', 'confirmed'].includes(b.status) && <Button variant="secondary" onClick={() => act(b.id, 'check-in')}>Arrived</Button>}
                    {b.status === 'checked_in' && <Button variant="success" onClick={() => act(b.id, 'complete')}>Done</Button>}
                    {['booked', 'confirmed'].includes(b.status) && canBook && new Date(b.startsAt) < new Date() && <Button variant="secondary" onClick={() => act(b.id, 'no-show')}>No-show</Button>}
                    {['booked', 'confirmed'].includes(b.status) && canBook && <Button variant="secondary" onClick={() => setMoving(b)}>Move</Button>}
                    {['booked', 'confirmed', 'held'].includes(b.status) && canBook && <CancelButton onCancel={(reason) => act(b.id, 'cancel', { reason })} />}
                    {['booked', 'confirmed'].includes(b.status) && canBook && <AdvanceButton booking={b} onDone={load} />}
                    {['booked', 'confirmed', 'checked_in'].includes(b.status) && canBook && <DetailsButton booking={b} onDone={load} />}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Panel>

      {moving && <Reschedule booking={moving} role={role} onDone={() => { setMoving(null); load(); }} />}
      {canBook && <NewBooking role={role} onBooked={(b) => { setDate(new Date(b.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })); load(); }} />}
      {canSetup && <Setup isOwner={role === 'admin'} />}
    </div>
  );
}

function AttentionRow({ b, reason, onConfirm, onMove }) {
  const msg = `Hi ${b.customer.name.split(' ')[0]}, this is Ink Atelier about your ${b.catalogItem.name.toLowerCase()} on ${new Date(b.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-black/30 rounded-lg p-3">
      <div>
        <div>{b.customer.name} · {b.catalogItem.name} with {b.employee.name}</div>
        <div className="text-white/60">{new Date(b.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} · {formatPhone(b.customer.phone)}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {reason}
        <a className="underline" href={`https://wa.me/${waDigits(b.customer.phone)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        {onConfirm && <Button variant="secondary" onClick={onConfirm}>Mark confirmed</Button>}
        {onMove && <Button variant="secondary" onClick={onMove}>Move</Button>}
      </div>
    </div>
  );
}

function CancelButton({ onCancel }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Cancel</Button>;
  return (
    <div className="flex gap-1 w-full">
      <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />
      <Button variant="danger" disabled={reason.trim().length < 3} onClick={() => onCancel(reason)}>Cancel it</Button>
      <Button variant="secondary" onClick={() => setOpen(false)}>Keep</Button>
    </div>
  );
}

/** Pick a day and see free times per artist for a service. */
function SlotPicker({ serviceId, employeeId, duration, onPick, selected }) {
  const [date, setDate] = useState(todayIndia());
  const [free, setFree] = useState(null);
  const [error, setError] = useState(null);
  const minutes = Number(duration) >= 5 && Number(duration) <= 720 ? Math.round(Number(duration)) : null;
  useEffect(() => {
    if (!serviceId) { setFree(null); return; }
    setFree(null); setError(null);
    if (duration !== undefined && !minutes) return;
    api.get(`/booking/availability?serviceId=${serviceId}&date=${date}${employeeId ? `&employeeId=${employeeId}` : ''}${minutes ? `&duration=${minutes}` : ''}`).then(setFree).catch(setError);
  }, [serviceId, date, employeeId, duration, minutes]);
  return (
    <div className="space-y-2">
      <ErrorBox error={error} />
      <div className="flex gap-2 items-end">
        <Label label="Day"><Input type="date" min={todayIndia()} value={date} onChange={(e) => setDate(e.target.value)} /></Label>
        <Button variant="secondary" onClick={() => setDate(shiftDate(date, 1))}>Next day</Button>
      </div>
      {free && free.length === 0 && <p className="text-sm text-white/60">No free times on {day(date)}. Try another day.</p>}
      {free && free.map((f) => (
        <div key={f.employee.id}>
          <div className="text-sm text-white/80 mb-1">{f.employee.name}</div>
          <div className="flex flex-wrap gap-1">
            {f.slots.map((s) => (
              <button key={s} type="button" onClick={() => onPick({ employeeId: f.employee.id, startsAt: s, employeeName: f.employee.name })}
                className={`px-3 py-1 rounded-lg text-sm border tabular-nums ${selected?.startsAt === s && selected?.employeeId === f.employee.id ? 'bg-white text-black border-white' : 'border-white/20 hover:bg-white/10'}`}>
                {time(s)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function NewBooking({ onBooked }) {
  const [services, setServices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [newClient, setNewClient] = useState({ name: '', phone: '' });
  const [serviceId, setServiceId] = useState('');
  const [duration, setDuration] = useState('');
  const [slot, setSlot] = useState(null);
  const [notes, setNotes] = useState('');
  const [total, setTotal] = useState('');
  const [advance, setAdvance] = useState(EMPTY_ADVANCE());
  const [style, setStyle] = useState('');
  const [otherStyle, setOtherStyle] = useState('');
  const [design, setDesign] = useState(null);
  const [styles, setStyles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  useEffect(() => {
    api.get('/booking/services?all=1').then(setServices).catch(setError);
    api.get('/customer').then(setCustomers).catch(() => {});
    api.get('/booking/tattoo-styles').then(setStyles).catch(() => {});
  }, []);
  const service = services.find((s) => s.id === Number(serviceId));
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
        ...(advanceAmount > 0 ? { advance: { amount: advanceAmount, method: advance.method, receivedOn: advance.receivedOn, ...(advance.reference.trim() ? { reference: advance.reference.trim() } : {}) } } : {}),
      });
      let designNote = '';
      if (isTattoo && design) {
        try { await uploadFile(`/booking/appointments/${b.id}/design`, design); } catch (e) { designNote = ` The design picture didn't upload (${e.message}); add it from the appointment's Details.`; }
      }
      setDone(`Booked ${service?.name} with ${slot.employeeName} at ${time(slot.startsAt)}, ${day(new Date(slot.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))}.${advanceAmount ? ` Advance ${rupees(advanceAmount)} recorded.` : ''} The client gets a WhatsApp confirmation and consent form link.${b.advanceRequired && !advanceAmount ? ' This client has missed appointments before: take an advance.' : ''}${designNote}`);
      setSlot(null); setNotes(''); setCustomerId(''); setSearch(''); setNewClient({ name: '', phone: '' });
      setTotal(''); setAdvance(EMPTY_ADVANCE()); setStyle(''); setOtherStyle(''); setDesign(null);
      onBooked(b);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  return (
    <Panel title="New appointment">
      <div className="space-y-4">
        <ErrorBox error={error} />
        {done && <Notice>{done}</Notice>}
        {services.length === 0 && <p className="text-sm text-white/60">No active services yet. Add services in Settings → Services and prices.</p>}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            {customerId ? (
              <Label label="Existing client">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2">
                  <span className="truncate">{search}</span>
                  <button type="button" className="text-sm underline text-white/60 hover:text-white shrink-0" onClick={() => { setCustomerId(''); setSearch(''); }}>Change</button>
                </div>
              </Label>
            ) : (
              <Label label="Existing client">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone…" autoComplete="off" name="client-search-nofill" />
              </Label>
            )}
            {matches.length > 0 && (
              <ul className="rounded-lg bg-black/70 border border-white/15 divide-y divide-white/10">
                {matches.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-2 hover:bg-white/10" onClick={() => { setCustomerId(c.id); setSearch(`${c.name} · ${formatPhone(c.phone)}`); }}>{c.name} <span className="text-white/50">· {formatPhone(c.phone)}</span></button></li>)}
              </ul>
            )}
            {!customerId && (
              <div className="grid grid-cols-2 gap-2">
                <Label label="or new client: name"><Input value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} /></Label>
                <Label label="Mobile"><PhoneInput value={newClient.phone} onChange={(v) => setNewClient({ ...newClient, phone: v })} /></Label>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label label="Service">
              <ServicePicker services={services} value={service}
                onChange={(sv) => { setServiceId(sv ? String(sv.id) : ''); setSlot(null); setTotal(''); setDuration(sv ? String(sv.durationMinutes || 60) : ''); }} />
            </Label>
            {serviceId && (
              <Label label="Length (minutes)" hint={service?.durationMinutes ? undefined : 'This service has no set length; 60 minutes to start with'}>
                <Input className="!w-32" type="number" min="5" max="720" step="5" value={duration} onChange={(e) => { setDuration(e.target.value); setSlot(null); }} />
              </Label>
            )}
            <Label label="Notes for the artist (optional)"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Reference on WhatsApp, left forearm" /></Label>
          </div>
        </div>
        {serviceId && (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-3 rounded-xl border border-white/10 p-3">
              <h4 className="text-sm font-semibold">Payment <span className="font-normal text-white/50">(optional)</span></h4>
              <Label label="Total for this service ₹" hint={service ? `List price ${rupees(service.price)}; enter the agreed price for a custom piece` : undefined}>
                <Input type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} placeholder={service ? String(Number(service.price)) : ''} />
              </Label>
              <AdvanceFields value={advance} onChange={setAdvance} />
              {advanceAmount > 0 && totalAmount != null && !overTotal && <p className="text-sm text-white/70">To pay at the studio: <b>{rupees(totalAmount - advanceAmount)}</b></p>}
              {overTotal && <p className="text-sm text-amber-200">The advance is more than the total.</p>}
            </div>
            {isTattoo && (
              <div className="space-y-3 rounded-xl border border-white/10 p-3">
                <h4 className="text-sm font-semibold">Tattoo design <span className="font-normal text-white/50">(optional)</span></h4>
                <Label label="Style">
                  <Select value={style} onChange={(e) => setStyle(e.target.value)}>
                    <option value="">Choose…</option>
                    {styles.map((x) => <option key={x} value={x}>{x}</option>)}
                  </Select>
                </Label>
                {style === 'Other' && <Input value={otherStyle} maxLength={60} onChange={(e) => setOtherStyle(e.target.value)} placeholder="Describe the style" aria-label="Other style" />}
                <DesignPicker file={design} onChange={setDesign} />
              </div>
            )}
          </div>
        )}
        {serviceId && <SlotPicker serviceId={serviceId} duration={duration} onPick={setSlot} selected={slot} />}
        <Button busy={busy} disabled={!slot || overTotal || (!customerId && !(newClient.name && newClient.phone))} onClick={book}>
          {slot ? `Book ${time(slot.startsAt)} with ${slot.employeeName}` : 'Choose a time'}
        </Button>
      </div>
    </Panel>
  );
}

function Reschedule({ booking, onDone }) {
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
    <Panel title={`Move ${booking.customer.name}'s ${booking.catalogItem.name}`} actions={<Button variant="secondary" onClick={onDone}>Close</Button>}>
      <div className="space-y-3">
        <ErrorBox error={error} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={anyone} onChange={(e) => setAnyone(e.target.checked)} /> Show other artists too</label>
        <SlotPicker serviceId={booking.catalogItem.id} employeeId={anyone ? undefined : booking.employee.id} duration={booking.durationMinutes} onPick={setSlot} selected={slot} />
        <Button disabled={!slot} onClick={move}>{slot ? `Move to ${time(slot.startsAt)} with ${slot.employeeName}` : 'Choose a new time'}</Button>
        <p className="text-xs text-white/50">The client gets a new confirmation and reminders on WhatsApp.</p>
      </div>
    </Panel>
  );
}

function Setup({ isOwner }) {
  const [people, setPeople] = useState([]);
  const [services, setServices] = useState([]);
  const [closures, setClosures] = useState([]);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => {
    api.get('/staff/performers').then(setPeople).catch(setError);
    api.get('/catalog?category=').then((items) => setServices(items.filter((i) => i.kind === 'service'))).catch(setError);
    api.get('/booking/closures').then(setClosures).catch(() => {});
    api.get('/booking/settings').then(setSettings).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  const saveService = (id, patch) => api.patch(`/catalog/${id}`, patch).then(() => { setNotice('Service updated.'); load(); }).catch(setError);

  return (
    <Panel title="Appointments setup">
      <div className="space-y-6">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <div>
          <h3 className="font-semibold mb-1">Services clients can book online</h3>
          <p className="text-xs text-white/50 mb-2">Ticked services are offered on the website and WhatsApp assistant, with their length. The studio can book any active service from New appointment.</p>
          <DataTable rows={services} columns={[
            { key: 'name', label: 'Service' },
            { key: 'category', label: 'Category' },
            { key: 'duration', label: 'Minutes', render: (r) => (isOwner ? <Input className="w-24" type="number" min="5" step="5" defaultValue={r.durationMinutes ?? ''} onBlur={(e) => e.target.value && Number(e.target.value) !== r.durationMinutes && saveService(r.id, { durationMinutes: Number(e.target.value) })} aria-label={`${r.name} minutes`} /> : r.durationMinutes) },
            { key: 'bookable', label: 'Online', render: (r) => (isOwner ? <input type="checkbox" checked={!!r.bookable} disabled={!r.durationMinutes} onChange={(e) => saveService(r.id, { bookable: e.target.checked })} aria-label={`${r.name} bookable`} /> : r.bookable ? 'Yes' : 'No') },
          ]} />
          <p className="text-xs text-white/50 mt-1">Who can do each service follows their role (tattoo artist, piercer, PMU artist).</p>
        </div>
        {people.map((p) => <Hours key={p.id} person={p} onSaved={() => setNotice(`Hours saved for ${p.name}.`)} onError={setError} />)}
        {people.length === 0 && <p className="text-sm text-white/60">Add artists in the Staff tab first.</p>}
        {isOwner && <Closures closures={closures} onChanged={load} onError={setError} />}
        {isOwner && settings && <BookingRules settings={settings} onSaved={() => setNotice('Booking rules saved.')} onError={setError} />}
      </div>
    </Panel>
  );
}

function Hours({ person, onSaved, onError }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get(`/booking/hours/${person.id}`).then(setRows).catch(onError); }, [person.id, onError]);
  if (!rows) return null;
  const save = () => api.put(`/booking/hours/${person.id}`, { hours: rows }).then(() => onSaved()).catch(onError);
  const toggleDay = (weekday) =>
    setRows(rows.some((r) => r.weekday === weekday) ? rows.filter((r) => r.weekday !== weekday) : [...rows, { weekday, start: '11:00', end: '19:00' }].sort((a, b) => a.weekday - b.weekday));
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">{person.name}'s working hours</h3>
      <div className="flex flex-wrap gap-1">
        {WEEKDAYS.map((w, i) => (
          <button key={w} type="button" onClick={() => toggleDay(i)} className={`px-3 py-1 rounded-lg text-sm border ${rows.some((r) => r.weekday === i) ? 'bg-white text-black border-white' : 'border-white/20'}`}>{w}</button>
        ))}
      </div>
      {rows.map((r, idx) => (
        <div key={idx} className="flex items-center gap-2 text-sm">
          <span className="w-10">{WEEKDAYS[r.weekday]}</span>
          <Input className="!w-36" type="time" value={r.start} onChange={(e) => setRows(rows.map((x, j) => (j === idx ? { ...x, start: e.target.value } : x)))} aria-label={`${WEEKDAYS[r.weekday]} start`} />
          <span>to</span>
          <Input className="!w-36" type="time" value={r.end} onChange={(e) => setRows(rows.map((x, j) => (j === idx ? { ...x, end: e.target.value } : x)))} aria-label={`${WEEKDAYS[r.weekday]} end`} />
        </div>
      ))}
      <Button variant="secondary" onClick={save}>Save hours</Button>
    </div>
  );
}

function Closures({ closures, onChanged, onError }) {
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Studio closed</h3>
      <ul className="text-sm space-y-1">
        {closures.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            {day(c.date)}{c.note ? ` · ${c.note}` : ''}
            <Button variant="secondary" onClick={() => api.del(`/booking/closures/${c.id}`).then(onChanged).catch(onError)}>Reopen</Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 items-end">
        <Label label="Date"><Input type="date" min={todayIndia()} value={date} onChange={(e) => setDate(e.target.value)} /></Label>
        <Label label="Reason"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Diwali" /></Label>
        <Button variant="secondary" disabled={!date} onClick={() => api.post('/booking/closures', { date, ...(note ? { note } : {}) }).then(() => { setDate(''); setNote(''); onChanged(); }).catch(onError)}>Close studio that day</Button>
      </div>
      <p className="text-xs text-white/50">Existing bookings on that day appear under "Needs a call".</p>
    </div>
  );
}

function BookingRules({ settings, onSaved, onError }) {
  const [s, setS] = useState(settings);
  const num = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const save = () => api.put('/booking/settings', {
    slotStepMinutes: Number(s.slotStepMinutes), minNoticeMinutes: Number(s.minNoticeMinutes), maxDaysAhead: Number(s.maxDaysAhead),
    holdMinutes: Number(s.holdMinutes), bufferMinutes: Number(s.bufferMinutes),
    noShowAdvanceThreshold: Number(s.noShowAdvanceThreshold),
  }).then(onSaved).catch(onError);
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Booking rules</h3>
      <div className="grid md:grid-cols-4 gap-3">
        <Label label="Times offered every (min)"><Select value={s.slotStepMinutes} onChange={num('slotStepMinutes')}>{[5, 10, 15, 20, 30, 60].map((v) => <option key={v} value={v}>{v}</option>)}</Select></Label>
        <Label label="Clean-up after each (min)"><Input type="number" min="0" value={s.bufferMinutes} onChange={num('bufferMinutes')} /></Label>
        <Label label="Minimum notice (min)"><Input type="number" min="0" value={s.minNoticeMinutes} onChange={num('minNoticeMinutes')} /></Label>
        <Label label="Book up to (days ahead)"><Input type="number" min="1" value={s.maxDaysAhead} onChange={num('maxDaysAhead')} /></Label>
        <Label label="Advance needed after no-shows"><Input type="number" min="1" value={s.noShowAdvanceThreshold} onChange={num('noShowAdvanceThreshold')} /></Label>
        <Label label="Chatbot hold (min)"><Input type="number" min="5" value={s.holdMinutes} onChange={num('holdMinutes')} /></Label>
      </div>
      <p className="text-xs text-white/50">Booking confirmations, the consent form link and reminders: Settings → WhatsApp messages.</p>
      <Button variant="secondary" onClick={save}>Save rules</Button>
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

/** Records money taken ahead of the appointment; it is used on the bill later (Billing → "Use advance"). */
function AdvanceButton({ booking, onDone }) {
  const [open, setOpen] = useState(false);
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
      <div className="flex gap-2"><Button onClick={save} disabled={!(Number(a.amount) > 0)}>Save advance</Button><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button></div>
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
function DetailsButton({ booking: b, onDone }) {
  const tattoo = b.catalogItem.category === 'tattoo';
  const [open, setOpen] = useState(false);
  const [total, setTotal] = useState(b.quotedTotal != null ? String(b.quotedTotal) : '');
  const [style, setStyle] = useState(b.designStyle || '');
  const [design, setDesign] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>{tattoo ? 'Price & design' : 'Price'}</Button>;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.patch(`/booking/appointments/${b.id}/details`, { quotedTotal: total === '' ? null : Number(total), ...(tattoo ? { designStyle: style.trim() || null } : {}) });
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
          <Label label="Style"><Input value={style} maxLength={60} onChange={(e) => setStyle(e.target.value)} placeholder="e.g. Fine line / minimal" /></Label>
          <DesignPicker file={design} onChange={setDesign} />
          {b.hasDesign && !design && <button type="button" className="text-xs underline text-white/60 hover:text-white" onClick={removeDesign}>Remove the current design picture</button>}
        </>
      )}
      <div className="flex gap-2"><Button busy={busy} onClick={save}>Save</Button><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button></div>
    </div>
  );
}
