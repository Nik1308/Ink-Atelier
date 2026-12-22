import React, { useCallback, useEffect, useState } from 'react';
import { api, day, openSignedLink, rupees, todayIndia } from '../api';
import { Badge, Button, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, Select, Skeleton, Stat } from '../components/ui';
import PhoneInput, { formatPhone } from '../components/PhoneInput';
import OldConsentView from '../components/OldConsentView';
import { DatePicker } from '../components/DatePicker';

const iso = (d) => (d ? new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : null);
const when = (d) => (d ? day(iso(d)) : '–');
const STATUS = { booked: 'Booked', confirmed: 'Confirmed', checked_in: 'Arrived', completed: 'Done', cancelled: 'Cancelled', no_show: 'No-show' };

/** Every client: search, add, and one profile with their whole history (new and old system). */
const HEARD = { 'social-media': 'Social media', 'google-search': 'Google search', 'friend-recommendation': 'Friend or family', 'walk-in': 'Walk-in', 'online-advertisement': 'Online advertisement', other: 'Other' };

const SORTS = [
  ['newest', 'Newest clients'], ['spent-high', 'Spent: highest first'], ['spent-low', 'Spent: lowest first'], ['visits', 'Most visits'],
  ['last-visit', 'Visited most recently'], ['longest-away', 'Longest since last visit'], ['referrals', 'Most referrals'], ['name', 'Name A–Z'],
];
const SHOWS = [
  ['all', 'All clients'], ['referrers', 'Referred someone'], ['referred', 'Came by referral'], ['whatsapp', 'WhatsApp agreed'],
  ['no-whatsapp', 'No WhatsApp consent'], ['inactive', 'Not seen in 6 months'], ['never-billed', 'Never billed'], ['birthday', 'Birthday this month'],
];

export default function ClientsTab({ role }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('newest');
  const [show, setShow] = useState('all');
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(() => api.get(`/clients?q=${encodeURIComponent(q)}&page=${page}&sort=${sort}&show=${show}`).then(setData).catch(setError), [q, page, sort, show]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const open = (id) => setSelected(id);
  const close = useCallback(() => { setSelected(null); load(); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div className="space-y-6">
      {selected && (
        <Drawer title="Client" onClose={close} width="max-w-5xl">
          <ClientProfile key={selected} id={selected} role={role} onOpen={open} />
        </Drawer>
      )}
      <Panel title="Clients" actions={<Button onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add client'}</Button>}>
        <div className="space-y-4">
          <ErrorBox error={error} />
          {adding && <NewClient onAdded={(c) => { setAdding(false); open(c.id); }} />}
          <div className="grid md:grid-cols-4 gap-3">
            <Input className="md:col-span-2" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by name or phone…" aria-label="Search clients" />
            <Select value={show} onChange={(e) => { setShow(e.target.value); setPage(1); }} aria-label="Show">{SHOWS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
            <Select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort by">{SORTS.map(([v, t]) => <option key={v} value={v}>Sort: {t}</option>)}</Select>
          </div>
          {data && (
            <>
              <DataTable
                rows={data.clients}
                empty={q || show !== 'all' ? 'No client matches that.' : 'No clients yet.'}
                onRowClick={(r) => open(r.id)}
                columns={[
                  { key: 'name', label: 'Client', render: (r) => <div><div className="font-medium">{r.name}{r.wasReferred && <span className="ml-2 text-xs text-white/50">via referral</span>}</div><div className="text-xs text-white/50">{formatPhone(r.phone)}{!r.phoneOk && <span className="ml-2"><Badge tone="warn">Check number</Badge></span>}</div></div> },
                  { key: 'visits', label: 'Visits', right: true },
                  { key: 'spent', label: 'Spent', right: true, render: (r) => rupees(r.spent) },
                  { key: 'lastVisit', label: 'Last visit', render: (r) => when(r.lastVisit) },
                  { key: 'referred', label: 'Referred', right: true, render: (r) => (r.referred ? <span className="text-emerald-300">{r.referred}</span> : <span className="text-white/30">0</span>) },
                  { key: 'wa', label: 'WhatsApp', render: (r) => (r.whatsappOptIn ? <Badge tone="ok">Agreed</Badge> : r.whatsappOptIn === false ? <Badge tone="warn">Opted out</Badge> : <Badge>Not asked</Badge>) },
                ]}
              />
              <div className="flex items-center gap-2 text-sm text-white/70">
                <span>{data.total} clients</span>
                <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</Button>
                <span>Page {page} of {pages}</span>
                <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</Button>
              </div>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}

function NewClient({ onAdded }) {
  const [f, setF] = useState({ name: '', phone: '', dateOfBirth: '', email: '', whatsappOptIn: false });
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      onAdded(await api.post('/clients', { name: f.name, phone: f.phone, whatsappOptIn: f.whatsappOptIn, ...(f.dateOfBirth ? { dateOfBirth: f.dateOfBirth } : {}), ...(f.email ? { email: f.email } : {}) }));
    } catch (err) { setError(err); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={save} className="rounded-xl border border-white/10 p-3 space-y-3">
      <ErrorBox error={error} />
      <div className="grid md:grid-cols-4 gap-3">
        <Label label="Name"><Input value={f.name} onChange={set('name')} required minLength={2} /></Label>
        <Label label="Mobile"><PhoneInput value={f.phone} onChange={(v) => setF({ ...f, phone: v })} required /></Label>
        <Label label="Date of birth (optional)"><DatePicker value={f.dateOfBirth} onChange={(v) => set('dateOfBirth')({ target: { value: v } })} yearPicker clearable max={todayIndia()} /></Label>
        <Label label="Email (optional)"><Input type="email" value={f.email} onChange={set('email')} /></Label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.whatsappOptIn} onChange={(e) => setF({ ...f, whatsappOptIn: e.target.checked })} /> Client agreed to WhatsApp messages (offers and reminders)</label>
      <Button type="submit">Save client</Button>
    </form>
  );
}

function ClientProfile({ id, role, onOpen }) {
  const [p, setP] = useState(null);
  const [loyalty, setLoyalty] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [oldForm, setOldForm] = useState(null);
  const canRefund = role === 'admin' || role === 'manager';

  const load = useCallback(() => {
    api.get(`/clients/${id}`).then(setP).catch(setError);
    api.get(`/loyalty/customers/${id}`).then(setLoyalty).catch(() => setLoyalty(null));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/clients/${id}`, { name: edit.name, phone: edit.phone, email: edit.email || null, dateOfBirth: edit.dateOfBirth || null, address: edit.address || null, whatsappOptIn: edit.whatsappOptIn });
      setEdit(null); setNotice('Saved.'); load();
    } catch (err) { setError(err); }
  };
  const refund = async (a) => {
    const reason = window.prompt(`Refund advance of ${rupees(a.amount)}? Reason:`);
    if (!reason) return;
    try { await api.post(`/advances/${a.id}/refund`, { reason }); setNotice('Advance marked as refunded.'); load(); } catch (err) { setError(err); }
  };

  if (!p) {
    return (
      <div className="space-y-6">
        {error ? <ErrorBox error={error} /> : (
          <div className="space-y-4" aria-busy="true" aria-label="Loading client">
            <Skeleton className="h-28" />
            <div className="grid sm:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>
            <Skeleton className="h-56" />
          </div>
        )}
      </div>
    );
  }
  if (oldForm) return <OldConsentView type={oldForm.type} id={oldForm.id} onBack={() => setOldForm(null)} backLabel={p.client.name} />;
  const c = p.client;
  // New and old-system forms together, newest first.
  const forms = [
    ...p.consents.map((r) => ({ id: `new-${r.id}`, date: r.signedAt, type: r.type, artist: r.artistName, old: false, r })),
    ...p.oldConsents.map((o) => ({ id: `old-${o.type}-${o.id}`, date: o.date, type: o.type, artist: o.artist, detail: o.detail, old: true, o })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  return (
    <div className="space-y-6 ia-stagger">
      <ErrorBox error={error} />
      {notice && <Notice>{notice}</Notice>}
      <Panel title={c.name} actions={!edit && <Button variant="secondary" onClick={() => setEdit({ name: c.name, phone: c.phone, email: c.email || '', dateOfBirth: iso(c.dateOfBirth) || '', address: c.address || '', whatsappOptIn: Boolean(c.whatsappOptIn) })}>Edit details</Button>}>
        {edit ? (
          <form onSubmit={save} className="space-y-3">
            <div className="grid md:grid-cols-3 gap-3">
              <Label label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></Label>
              <Label label="Mobile"><PhoneInput value={edit.phone} onChange={(v) => setEdit({ ...edit, phone: v })} required /></Label>
              <Label label="Email"><Input type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Label>
              <Label label="Date of birth"><DatePicker value={edit.dateOfBirth} onChange={(v) => setEdit({ ...edit, dateOfBirth: v })} yearPicker clearable max={todayIndia()} /></Label>
              <Label label="Address" className="md:col-span-2"><Input value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.whatsappOptIn} onChange={(e) => setEdit({ ...edit, whatsappOptIn: e.target.checked })} /> Agreed to WhatsApp messages (offers and reminders)</label>
            <div className="flex gap-2"><Button type="submit">Save</Button><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button></div>
          </form>
        ) : (
          <div className="space-y-4">
            {!c.phoneOk && <p className="text-sm text-amber-200">This phone number can't be right (wrong number of digits or missing country code). Fix it under Edit details, or WhatsApp messages won't reach them.</p>}
            <p className="text-sm text-white/70">
              {formatPhone(c.phone)}{c.email ? ` · ${c.email}` : ''}{c.dateOfBirth ? ` · born ${when(c.dateOfBirth)}` : ''} · WhatsApp: {c.whatsappOptIn ? 'agreed' : c.whatsappOptIn === false ? 'opted out' : 'not asked'} · client since {when(c.createdAt)}
            </p>
            {c.heardAboutUs && (
              <p className="text-sm text-white/70">
                Heard about us: {HEARD[c.heardAboutUs] || c.heardAboutUs}
                {c.referredBy && <> · referred by <strong className="text-white">{c.referredBy.name}</strong></>}
                {!c.referredBy && c.referralNote && <> · said their friend is “{c.referralNote}” (not matched to a client)</>}
              </p>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Spent (all time)" value={rupees(p.totals.spent)} />
              <Stat label="Visits" value={p.totals.visits} />
              <Stat label="Loyalty" value={loyalty ? `${loyalty.tier.name} · ${loyalty.available} pts` : '–'} />
              <Stat label="Advance held" value={rupees(p.advances.filter((a) => a.status === 'held').reduce((s, a) => s + a.left, 0))} />
            </div>
          </div>
        )}
      </Panel>

      <div className="grid xl:grid-cols-2 gap-6">
        <Panel title="Appointments">
          <DataTable pageSize={5} rows={p.bookings} empty="No appointments." columns={[
            { key: 'startsAt', label: 'When', render: (r) => new Date(r.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) },
            { key: 'service', label: 'Service', render: (r) => `${r.service} · ${r.artist}` },
            { key: 'status', label: 'Status', render: (r) => STATUS[r.status] || r.status },
          ]} />
        </Panel>
        <Panel title="Bills">
          <DataTable pageSize={5} rows={p.invoices} empty="No bills in the new system." columns={[
            { key: 'number', label: 'Invoice', render: (r) => <button type="button" className="underline" onClick={() => openSignedLink(`/billing/invoices/${r.id}/pdf-link`).catch(setError)}>{r.number}</button> },
            { key: 'invoiceDate', label: 'Date', render: (r) => day(String(r.invoiceDate).slice(0, 10)) },
            { key: 'grandTotal', label: 'Total', right: true, render: (r) => rupees(r.grandTotal) },
            { key: 'status', label: '', render: (r) => (r.status === 'cancelled' ? <Badge tone="warn">Cancelled</Badge> : null) },
          ]} />
          {p.oldPayments.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold mb-1">Before the new billing</h3>
              <DataTable pageSize={5} rows={p.oldPayments} columns={[
                { key: 'paymentDate', label: 'Date', render: (r) => when(r.paymentDate) },
                { key: 'service', label: 'Service' },
                { key: 'amount', label: 'Amount (incl. GST)', right: true, render: (r) => rupees(Number(r.amount) + Number(r.gst || 0)) },
                { key: 'paymentType', label: 'Paid by' },
                { key: 'invoice', label: 'Invoice', render: (r) => (r.invoice?.pdfKey
                  ? <button type="button" className="underline" onClick={() => openSignedLink(`/records/old-invoices/${r.invoice.id}/pdf-link`).catch(setError)}>{r.invoice.invoiceNumber || 'PDF'}</button>
                  : (r.invoice?.invoiceNumber ? <span className="text-white/50" title="The PDF hasn't been saved from Zoho yet">{r.invoice.invoiceNumber} <span className="text-xs">(PDF not saved yet)</span></span> : '–')) },
              ]} />
            </div>
          )}
        </Panel>
        <Panel title="Consent forms">
          <DataTable pageSize={5} rows={forms} empty="No consent forms." onRowClick={(f) => (f.old ? setOldForm({ type: f.o.type, id: f.o.id }) : null)} columns={[
            { key: 'date', label: 'Date', render: (f) => when(f.date) },
            { key: 'type', label: 'Form', render: (f) => <span className="capitalize">{f.type === 'pmu' ? 'PMU' : f.type}{f.detail ? <span className="text-white/50"> · {f.detail}</span> : null}</span> },
            { key: 'artist', label: 'Artist', render: (f) => f.artist || '–' },
            { key: 'state', label: '', render: (f) => (f.old ? <Badge>Old system</Badge> : f.r.needsReview && !f.r.reviewOutcome ? <Badge tone="warn">To check</Badge> : f.r.reviewOutcome === 'declined' ? <Badge tone="danger">Declined</Badge> : null) },
          ]} />
          {p.oldConsents.length > 0 && <p className="text-xs text-white/50 mt-2">Tap an old-system form to open it. New forms are reviewed in the Forms tab.</p>}
        </Panel>
        <Panel title={`Referrals${p.referrals?.length ? ` (${p.referrals.length})` : ''}`}>
          <div className="space-y-3">
            <p className="text-sm text-white/70">
              {c.referredBy
                ? <>Referred by <button type="button" className="underline text-white" onClick={() => onOpen?.(c.referredBy.id)}>{c.referredBy.name}</button></>
                : c.referralNote ? <>Said their friend is “{c.referralNote}” (not matched to a client)</>
                : c.heardAboutUs ? <>Found us through: {HEARD[c.heardAboutUs] || c.heardAboutUs}</>
                : 'How they found us: not recorded'}
            </p>
            <DataTable pageSize={5} rows={p.referrals || []} empty="Hasn't referred anyone yet." onRowClick={onOpen ? (r) => onOpen(r.id) : undefined} columns={[
              { key: 'name', label: 'Referred', render: (r) => <span className="underline decoration-white/30">{r.name}</span> },
              { key: 'joined', label: 'Joined', render: (r) => when(r.joined) },
              { key: 'bills', label: 'Bills', right: true, render: (r) => r.bills },
              { key: 'reward', label: 'Reward', render: (r) => (r.reward
                ? (r.reward.cancelled ? <Badge tone="warn">Taken back</Badge> : <span className="text-emerald-300 text-sm">+{r.reward.points} pts</span>)
                : <span className="text-xs text-white/50">{r.bills ? 'First bill below the minimum, or yearly limit reached' : 'After their first bill'}</span>) },
            ]} />
          </div>
        </Panel>
        {loyalty && <div className="xl:col-span-2"><LoyaltyHistory customerId={id} loyalty={loyalty} onError={setError} /></div>}
        <Panel title="Advances">
          <DataTable pageSize={5} rows={p.advances} empty="No advances. Record one from the appointment." columns={[
            { key: 'createdAt', label: 'Paid', render: (r) => when(r.createdAt) },
            { key: 'amount', label: 'Amount', right: true, render: (r) => rupees(r.amount) },
            { key: 'left', label: 'Left', right: true, render: (r) => (r.status === 'held' ? rupees(r.left) : '–') },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'held' ? 'info' : r.status === 'refunded' ? 'warn' : 'ok'}>{r.status === 'held' ? 'Held' : r.status === 'used' ? 'Used on bill' : 'Refunded'}</Badge> },
            { key: 'x', label: '', right: true, render: (r) => (canRefund && r.status === 'held' && Number(r.usedAmount) === 0 ? <Button size="sm" variant="secondary" onClick={() => refund(r)}>Refund</Button> : null) },
          ]} />
          <p className="text-xs text-white/50 mt-2">Held advances appear as "Use advance" when you bill this client.</p>
        </Panel>
        <Panel title="Follow-ups and messages">
          <ul className="text-sm space-y-1">
            {p.followUps.map((f) => <li key={`f${f.id}`}>{when(f.createdAt)}: {f.reason} <span className="text-white/50">({f.status})</span></li>)}
            {p.messages.map((m) => <li key={`m${m.id}`} className="text-white/75">{when(m.sentAt || m.scheduledFor)}: WhatsApp “{m.template.replace(/_/g, ' ')}” <span className="text-white/50">({m.status})</span></li>)}
            {!p.followUps.length && !p.messages.length && <li className="text-white/60">Nothing yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

const POINT_KIND = {
  earn: 'Earned on a bill',
  first_visit: 'First-visit bonus',
  new_category: 'Bonus: new kind of service',
  referral: 'Referral bonus',
  redeem: 'Used on a bill',
  reversal: 'Taken back',
  expire: 'Expired',
  adjust: 'Adjusted by staff',
};

/** How and when the client earned and used points, newest first, with the bill each came from. */
function LoyaltyHistory({ customerId, loyalty: l, onError }) {
  const now = Date.now();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  useEffect(() => { api.get(`/loyalty/customers/${customerId}/history?page=${page}&pageSize=10`).then(setData).catch(onError); }, [customerId, page, l.available, l.pending]); // eslint-disable-line react-hooks/exhaustive-deps
  const bill = (r) => (r.invoice
    ? <button type="button" className="underline" onClick={() => openSignedLink(`/billing/invoices/${r.invoice.id}/pdf-link`).catch(onError)}>{r.invoice.number}</button>
    : r.creditNote ? r.creditNote.number : null);
  return (
    <Panel title="Loyalty points">
      <div className="grid sm:grid-cols-4 gap-3 mb-4">
        <Stat label="Available now" value={`${l.available} pts`} />
        <Stat label="Pending" value={`${l.pending} pts`} />
        <Stat label="Tier" value={l.tier.name} />
        <Stat label="Next to expire" value={l.nextExpiry ? `${l.nextExpiry.points} on ${day(String(l.nextExpiry.on).slice(0, 10))}` : '–'} />
      </div>
      {l.nextTier && <p className="text-xs text-white/60 mb-3">Spent {rupees(l.rollingSpend)} in the last 12 months (before tax). {rupees(l.nextTier.spendNeeded)} more to reach {l.nextTier.name}.</p>}
      <DataTable rows={data?.rows || []} empty={data ? 'No points yet.' : 'Loading…'} columns={[
        { key: 'createdAt', label: 'Date', render: (r) => when(r.createdAt) },
        { key: 'kind', label: 'What', render: (r) => (
          <span>
            {r.kind === 'reversal' && r.points > 0 ? 'Given back' : POINT_KIND[r.kind] || r.kind}
            {r.note && <span className="text-white/50"> · {r.note}</span>}
          </span>
        ) },
        { key: 'bill', label: 'Bill', render: (r) => (
          <span>{bill(r)}{r.invoice && r.kind === 'earn' && <span className="text-white/50"> · {rupees(r.invoice.total)}</span>}{r.invoice?.status === 'cancelled' && <span className="ml-1"><Badge tone="warn">Cancelled</Badge></span>}</span>
        ) },
        { key: 'points', label: 'Points', right: true, render: (r) => <span className={`tabular-nums font-medium ${r.points > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{r.points > 0 ? '+' : ''}{r.points}</span> },
        { key: 'status', label: 'Usable', render: (r) => {
          if (r.points <= 0) return null;
          if (new Date(r.availableAt).getTime() > now) return <Badge tone="info">From {day(String(r.availableAt).slice(0, 10))}</Badge>;
          if (r.kind !== 'reversal' && r.invoice?.status === 'cancelled') return <span className="text-xs text-white/50">Taken back (bill cancelled)</span>;
          if (r.remaining <= 0) return <span className="text-xs text-white/50">All used</span>;
          return <span className="text-xs text-white/70">{r.remaining} left{r.expiresAt ? `, expire ${day(String(r.expiresAt).slice(0, 10))}` : ''}</span>;
        } },
      ]} />
      {data?.pages > 1 && (
        <div className="flex items-center gap-2 text-sm text-white/70 mt-3">
          <span>{data.total} entries</span>
          <Button variant="secondary" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)} aria-label="Previous page">‹</Button>
          <span>Page {data.page} of {data.pages}</span>
          <Button variant="secondary" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)} aria-label="Next page">›</Button>
        </div>
      )}
    </Panel>
  );
}
