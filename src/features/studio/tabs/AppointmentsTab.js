import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, day, rupees, todayIndia } from '../api';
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
                      {b.conflict && <div><Badge tone="danger">{b.conflict}</Badge></div>}
                    </div>
                  </div>
                  {b.notes && <p className="text-xs text-white/60">{b.notes}</p>}
                  <div className="flex flex-wrap gap-1">
                    {b.status === 'booked' && canBook && <Button variant="secondary" onClick={() => act(b.id, 'confirm')}>Confirmed</Button>}
                    {['booked', 'confirmed'].includes(b.status) && <Button variant="secondary" onClick={() => act(b.id, 'check-in')}>Arrived</Button>}
                    {b.status === 'checked_in' && <Button variant="success" onClick={() => act(b.id, 'complete')}>Done</Button>}
                    {['booked', 'confirmed'].includes(b.status) && canBook && new Date(b.startsAt) < new Date() && <Button variant="secondary" onClick={() => act(b.id, 'no-show')}>No-show</Button>}
                    {['booked', 'confirmed'].includes(b.status) && canBook && <Button variant="secondary" onClick={() => setMoving(b)}>Move</Button>}
                    {['booked', 'confirmed', 'held'].includes(b.status) && canBook && <CancelButton onCancel={(reason) => act(b.id, 'cancel', { reason })} />}
                    {['booked', 'confirmed'].includes(b.status) && canBook && <AdvanceButton booking={b} onDone={load} />}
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
function SlotPicker({ serviceId, employeeId, onPick, selected }) {
  const [date, setDate] = useState(todayIndia());
  const [free, setFree] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!serviceId) { setFree(null); return; }
    setFree(null);
    api.get(`/booking/availability?serviceId=${serviceId}&date=${date}${employeeId ? `&employeeId=${employeeId}` : ''}`).then(setFree).catch(setError);
  }, [serviceId, date, employeeId]);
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
  const [slot, setSlot] = useState(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  useEffect(() => {
    api.get('/booking/services').then(setServices).catch(setError);
    api.get('/customer').then(setCustomers).catch(() => {});
  }, []);
  const matches = search.trim() && !customerId
    ? customers.filter((c) => c.name?.toLowerCase().includes(search.toLowerCase()) || phoneDigits(c.phone).includes(search.replace(/\D/g, '') || '~')).slice(0, 6)
    : [];

  const book = async () => {
    setError(null);
    try {
      const b = await api.post('/booking/appointments', {
        ...(customerId ? { customerId: Number(customerId) } : { newCustomer: newClient }),
        catalogItemId: Number(serviceId), employeeId: slot.employeeId, startsAt: slot.startsAt, ...(notes ? { notes } : {}),
      });
      setDone(`Booked ${services.find((s) => s.id === Number(serviceId))?.name} with ${slot.employeeName} at ${time(slot.startsAt)}, ${day(new Date(slot.startsAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))}. The client gets a WhatsApp confirmation and consent form link.${b.advanceRequired ? ' This client has missed appointments before: take an advance.' : ''}`);
      setSlot(null); setNotes(''); setCustomerId(''); setSearch(''); setNewClient({ name: '', phone: '' });
      onBooked(b);
    } catch (e) { setError(e); }
  };

  return (
    <Panel title="New appointment">
      <div className="space-y-4">
        <ErrorBox error={error} />
        {done && <Notice>{done}</Notice>}
        {services.length === 0 && <p className="text-sm text-white/60">No services can be booked yet. Set a duration and switch on booking for services below.</p>}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label label="Existing client"><Input value={search} onChange={(e) => { setSearch(e.target.value); setCustomerId(''); }} placeholder="Search name or phone…" /></Label>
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
              <Select value={serviceId} onChange={(e) => { setServiceId(e.target.value); setSlot(null); }}>
                <option value="">Choose…</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} min · {rupees(s.price)}</option>)}
              </Select>
            </Label>
            <Label label="Notes for the artist (optional)"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Reference on WhatsApp, left forearm" /></Label>
          </div>
        </div>
        {serviceId && <SlotPicker serviceId={serviceId} onPick={setSlot} selected={slot} />}
        <Button disabled={!slot || (!customerId && !(newClient.name && newClient.phone))} onClick={book}>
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
        <SlotPicker serviceId={booking.catalogItem.id} employeeId={anyone ? undefined : booking.employee.id} onPick={setSlot} selected={slot} />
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
          <h3 className="font-semibold mb-2">Services clients can book</h3>
          <DataTable rows={services} columns={[
            { key: 'name', label: 'Service' },
            { key: 'category', label: 'Category' },
            { key: 'duration', label: 'Minutes', render: (r) => (isOwner ? <Input className="w-24" type="number" min="5" step="5" defaultValue={r.durationMinutes ?? ''} onBlur={(e) => e.target.value && Number(e.target.value) !== r.durationMinutes && saveService(r.id, { durationMinutes: Number(e.target.value) })} aria-label={`${r.name} minutes`} /> : r.durationMinutes) },
            { key: 'bookable', label: 'Bookable', render: (r) => (isOwner ? <input type="checkbox" checked={!!r.bookable} disabled={!r.durationMinutes} onChange={(e) => saveService(r.id, { bookable: e.target.checked })} aria-label={`${r.name} bookable`} /> : r.bookable ? 'Yes' : 'No') },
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
    holdMinutes: Number(s.holdMinutes), bufferMinutes: Number(s.bufferMinutes), reminderHoursBefore: Number(s.reminderHoursBefore),
    noShowAdvanceThreshold: Number(s.noShowAdvanceThreshold), sendConsentLink: s.sendConsentLink,
  }).then(onSaved).catch(onError);
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Booking rules</h3>
      <div className="grid md:grid-cols-4 gap-3">
        <Label label="Times offered every (min)"><Select value={s.slotStepMinutes} onChange={num('slotStepMinutes')}>{[5, 10, 15, 20, 30, 60].map((v) => <option key={v} value={v}>{v}</option>)}</Select></Label>
        <Label label="Clean-up after each (min)"><Input type="number" min="0" value={s.bufferMinutes} onChange={num('bufferMinutes')} /></Label>
        <Label label="Minimum notice (min)"><Input type="number" min="0" value={s.minNoticeMinutes} onChange={num('minNoticeMinutes')} /></Label>
        <Label label="Book up to (days ahead)"><Input type="number" min="1" value={s.maxDaysAhead} onChange={num('maxDaysAhead')} /></Label>
        <Label label="Reminder (hours before)"><Input type="number" min="2" value={s.reminderHoursBefore} onChange={num('reminderHoursBefore')} /></Label>
        <Label label="Advance needed after no-shows"><Input type="number" min="1" value={s.noShowAdvanceThreshold} onChange={num('noShowAdvanceThreshold')} /></Label>
        <Label label="Chatbot hold (min)"><Input type="number" min="5" value={s.holdMinutes} onChange={num('holdMinutes')} /></Label>
        <label className="flex items-center gap-2 text-sm pt-6"><input type="checkbox" checked={s.sendConsentLink} onChange={(e) => setS({ ...s, sendConsentLink: e.target.checked })} /> Send consent form link with booking</label>
      </div>
      <Button variant="secondary" onClick={save}>Save rules</Button>
    </div>
  );
}

/** Records money taken ahead of the appointment; it is used on the bill later (Billing → "Use advance"). */
function AdvanceButton({ booking, onDone }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('upi');
  const [reference, setReference] = useState('');
  const [error, setError] = useState(null);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>{booking.advancePaid > 0 ? 'Add advance' : 'Record advance'}</Button>;
  const save = async () => {
    try {
      await api.post('/advances', { customerId: booking.customer.id, bookingId: booking.id, amount: Number(amount), method, ...(reference ? { reference } : {}) });
      setOpen(false); onDone();
    } catch (e) { setError(e); }
  };
  return (
    <div className="w-full rounded-lg bg-black/40 p-2 space-y-2">
      <ErrorBox error={error} />
      <div className="flex flex-wrap gap-2">
        <Input className="!w-28" type="number" min="1" placeholder="₹ amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Select className="!w-24" value={method} onChange={(e) => setMethod(e.target.value)}><option value="upi">UPI</option><option value="card">Card</option><option value="cash">Cash</option></Select>
        <Input className="!w-32" placeholder="Reference" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
      <div className="flex gap-2"><Button onClick={save} disabled={!(Number(amount) > 0)}>Save advance</Button><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button></div>
    </div>
  );
}
