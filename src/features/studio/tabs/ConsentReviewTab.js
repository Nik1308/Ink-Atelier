import React, { useCallback, useEffect, useState } from 'react';
import { api, day, openSignedLink, refreshCounts, todayIndia } from '../api';
import ClientSearch from '../components/ClientSearch';
import { Badge, Button, CopyField, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, Pills, SectionTabs, Select, Textarea } from '../components/ui';
import { formatPhone } from '../components/PhoneInput';
import { OldConsentList } from '../components/OldConsentView';
import { DatePicker } from '../components/DatePicker';

const TYPE = { tattoo: 'Tattoo', piercing: 'Piercing', pmu: 'PMU' };
const CHANNEL = { kiosk: 'Studio tablet', remote: 'Home link', staff: 'Staff' };
const MEDICAL_ROLES = ['admin', 'artist'];

const fmt = (v) => (v === true ? 'Yes' : v === false ? 'No' : Array.isArray(v) ? (v.length ? v.join(', ') : 'None') : v ?? '');

export default function ConsentReviewTab({ role }) {
  const canSend = ['admin', 'manager', 'front_desk'].includes(role);
  const [section, setSection] = useState(canSend ? 'send' : 'signed');
  const [filter, setFilter] = useState('today');
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);

  // Health checks happen on the tablet before signing; only forms filled at home can still need an artist.
  const [toCheck, setToCheck] = useState([]);
  const load = useCallback(() => {
    api.get('/consents?needsReview=true').then((r) => { setToCheck(r); refreshCounts(); }).catch(() => setToCheck([]));
    if (filter === 'old') return;
    const q = filter === 'today' ? `?from=${todayIndia()}&to=${todayIndia()}` : '';
    api.get(`/consents${q}`).then(setRows).catch(setError);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const sections = [...(canSend ? [['send', 'Send form']] : []), ['signed', 'Signed forms']];
  return (
    <div className="space-y-4">
      <SectionTabs label="Form sections" items={sections.map(([k, l]) => [k, l, k === 'signed' ? toCheck.length : 0])} value={section} onChange={setSection} />

      {section === 'send' && canSend && <SendAtStudio onSigned={load} />}

      {section === 'signed' && <Panel
        title="Consent forms"
        actions={
          <Pills label="Which forms" value={filter} onChange={setFilter} items={[['today', 'Today'], ['all', 'All recent'], ['old', 'Old system']]} />
        }
      >
        <ErrorBox error={error} />
        {toCheck.length > 0 && (
          <div className="mb-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm">
            Filled at home, health answers still to check with an artist:{' '}
            {toCheck.map((r, i) => (
              <span key={r.id}>{i > 0 && ', '}<button type="button" className="underline" onClick={() => setSelected(r.id)}>{r.customer.name} ({TYPE[r.type]}, {day(r.serviceDate)})</button></span>
            ))}
          </div>
        )}
        {filter === 'old' ? <OldConsentList /> : <DataTable
          rows={rows}
          onRowClick={(r) => setSelected(r.id)}
          empty={filter === 'today' ? 'No forms for today\'s appointments yet.' : 'No forms.'}
          columns={[
            { key: 'signed', label: 'Signed', render: (r) => new Date(r.signedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) },
            { key: 'client', label: 'Client', render: (r) => <><div>{r.customer.name}</div><div className="text-xs text-white/50">{formatPhone(r.customer.phone)}</div></> },
            { key: 'type', label: 'Form', render: (r) => `${TYPE[r.type]} v${r.template.version}` },
            { key: 'date', label: 'Appointment', render: (r) => day(r.serviceDate) },
            { key: 'channel', label: 'Signed on', render: (r) => CHANNEL[r.channel] },
            {
              key: 'state', label: '', render: (r) =>
                r.status === 'voided' ? <Badge>Voided</Badge>
                  : r.needsReview ? <Badge tone="warn">{r.reviewFlagCount} to check</Badge>
                  : r.reviewOutcome === 'declined' ? <Badge tone="danger">Declined</Badge>
                  : <Badge tone="ok">Ready</Badge>,
            },
          ]}
        />}
      </Panel>}

      {selected && <ConsentDetail id={selected} role={role} onClose={() => setSelected(null)} onChanged={load} />}
    </div>
  );
}

function ConsentDetail({ id, role, onClose, onChanged }) {
  const [form, setForm] = useState(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState(null);
  const canReview = MEDICAL_ROLES.includes(role);

  const load = useCallback(() => api.get(`/consents/${id}`).then(setForm).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);

  const review = async (outcome) => {
    try {
      await api.post(`/consents/${id}/review`, { outcome, ...(notes ? { notes } : {}) });
      setNotes('');
      load(); onChanged();
    } catch (e) { setError(e); }
  };

  if (!form) return <Drawer title="Form" onClose={onClose}>{error ? <ErrorBox error={error} /> : <p className="text-sm text-white/60">Loading…</p>}</Drawer>;
  const schema = form.template.schema;
  const all = { ...form.answers, ...(form.medical || {}) };

  const answerRow = (f, source, key, values = source) => (
    <div key={key} className="contents">
      <dt className="text-white/60">{f.label}</dt>
      <dd>
        {f.type === 'image' && source[`${f.id}Url`]
          ? <a href={source[`${f.id}Url`]} target="_blank" rel="noreferrer"><img src={source[`${f.id}Url`]} alt={f.label} className="max-h-40 rounded" /></a>
          : f.type === 'product' ? `Item #${values[f.id]} (held for this client)` : fmt(values[f.id])}
      </dd>
    </div>
  );

  return (
    <Drawer title={`${form.customer.name} · ${form.template.title}`} onClose={onClose}>
      <div className="space-y-5">
        {canReview && (
          <div className="flex justify-end -mt-1">
            <Button variant="secondary" onClick={() => openSignedLink(`/consents/${id}/pdf-link`).catch(setError)}>Signed PDF</Button>
          </div>
        )}
        <ErrorBox error={error} />
        {!canReview && <p className="text-sm text-white/60">Health answers are visible to artists and the owner only.</p>}

        {canReview && form.reviewFlags?.length > 0 && (
          <div className="rounded-lg border border-amber-300/40 bg-amber-400/10 p-4 space-y-2">
            <h3 className="font-semibold text-amber-100">Check with the client before starting</h3>
            <ul className="list-disc pl-5 text-sm space-y-1">
              {form.reviewFlags.map((f) => <li key={f.field}>{f.label}{all[f.field] !== undefined ? `: ${fmt(all[f.field])}` : ''}</li>)}
            </ul>
          </div>
        )}

        {form.isMinor && form.guardian && (
          <Notice>Under 18. Guardian: {form.guardian.name} ({form.guardian.relationship}), {form.guardian.phone}. Check their ID before starting.</Notice>
        )}

        {schema.sections.map((s) => {
          const shown = s.fields.filter((f) => all[f.id] !== undefined);
          if (!shown.length) return null;
          return (
            <div key={s.id}>
              <h3 className="font-semibold mb-2">{s.title}</h3>
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {shown.flatMap((f) => (f.type === 'group'
                  // Each piercing / tattoo on the form, one after the other.
                  ? (all[f.id] || []).flatMap((entry, n) => [
                    <div key={`${f.id}.${n}`} className="sm:col-span-2 font-medium mt-2">{f.repeat?.itemLabel || f.label} {(all[f.id] || []).length > 1 ? n + 1 : ''}</div>,
                    ...(f.fields || []).filter((sub) => entry[sub.id] !== undefined).map((sub) => answerRow(sub, entry, `${f.id}.${n}.${sub.id}`)),
                  ])
                  : [answerRow(f, form.answers, f.id, all)]))}
              </dl>
            </div>
          );
        })}

        {form.reviewOutcome && (
          <p className="text-sm">
            <Badge tone={form.reviewOutcome === 'approved' ? 'ok' : 'danger'}>{form.reviewOutcome}</Badge>{' '}
            {form.reviewNotes && <span className="text-white/70">{form.reviewNotes}</span>}
          </p>
        )}

        {canReview && form.status !== 'voided' && (
          <div className="space-y-2 bg-black/20 rounded-lg p-3">
            <Label label="Review notes (optional)"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Doctor's note seen; okay to proceed" /></Label>
            <div className="flex gap-2">
              <Button variant="success" onClick={() => review('approved')}>Okay to proceed</Button>
              <Button variant="danger" onClick={() => review('declined')}>Not today</Button>
            </div>
            <p className="text-xs text-white/50">"Not today" releases any jewelry held for this client.</p>
          </div>
        )}

        {canReview && <ProcedureRecord form={form} onSaved={load} />}
      </div>
    </Drawer>
  );
}

/** After the session: needles and the pigment/ink lots used, so any reaction can be traced to a batch. */
function ProcedureRecord({ form, onSaved }) {
  const [products, setProducts] = useState([]);
  const [needles, setNeedles] = useState(form.procedure?.needles || '');
  const [notes, setNotes] = useState(form.procedure?.notes || '');
  const [lots, setLots] = useState([]);
  const [pick, setPick] = useState({ productId: '', lotId: '' });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/inventory/products?category=pmu_pigment'), api.get('/inventory/products?category=ink')])
      .then(([a, b]) => setProducts([...a, ...b].filter((p) => p.trackLots)))
      .catch(() => setProducts([]));
  }, []);
  const [lotOptions, setLotOptions] = useState([]);
  useEffect(() => {
    if (!pick.productId) { setLotOptions([]); return; }
    api.get(`/inventory/products/${pick.productId}`).then((p) => setLotOptions(p.lots)).catch(setError);
  }, [pick.productId]);

  const save = async () => {
    try {
      await api.post(`/consents/${form.id}/procedure`, {
        ...(needles ? { needles } : {}), ...(notes ? { notes } : {}),
        lots: [...(form.procedure?.lots || []).map((l) => ({ productId: l.productId, lotId: l.lotId })), ...lots],
      });
      setLots([]); setSaved(true); onSaved();
    } catch (e) { setError(e); }
  };

  return (
    <div className="space-y-3 bg-black/20 rounded-lg p-3">
      <h3 className="font-semibold">Procedure record</h3>
      <ErrorBox error={error} />
      {saved && <Notice>Saved. The signed PDF now includes it.</Notice>}
      {(form.procedure?.lots || []).length > 0 && (
        <ul className="text-sm list-disc pl-5">{form.procedure.lots.map((l) => <li key={l.lotId}>{l.name}: lot {l.lotNo}</li>)}</ul>
      )}
      <Label label="Needles or cartridges"><Input value={needles} onChange={(e) => setNeedles(e.target.value)} placeholder="e.g. 3RL 0.25 nano" /></Label>
      {products.length > 0 && (
        <div className="grid sm:grid-cols-3 gap-2 items-end">
          <Label label="Pigment / ink"><Select value={pick.productId} onChange={(e) => setPick({ productId: e.target.value, lotId: '' })}><option value="">Choose…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Label>
          <Label label="Lot"><Select value={pick.lotId} onChange={(e) => setPick({ ...pick, lotId: e.target.value })}><option value="">Choose…</option>{lotOptions.map((l) => <option key={l.id} value={l.id}>{l.lotNo}{l.expiry ? ` · exp ${day(l.expiry)}` : ''}</option>)}</Select></Label>
          <Button variant="secondary" disabled={!pick.lotId} onClick={() => { setLots([...lots, { productId: Number(pick.productId), lotId: Number(pick.lotId) }]); setPick({ productId: '', lotId: '' }); }}>Add lot</Button>
        </div>
      )}
      {lots.length > 0 && <p className="text-sm text-white/70">{lots.length} lot(s) to add.</p>}
      <Label label="Notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Label>
      <Button onClick={save}>Save procedure record</Button>
    </div>
  );
}

const TIME = (iso) => new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

/**
 * At the studio: the client has arrived, the desk taps "Send consent form" and it reaches their WhatsApp at once
 * ("welcome to Ink Atelier… please fill it in now, before we begin"). Nothing is sent when they book.
 */
function SendAtStudio({ onSigned }) {
  const [date, setDate] = useState(todayIndia());
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [walkIn, setWalkIn] = useState(null);
  const [type, setType] = useState('tattoo');
  const load = useCallback(() => { api.get(`/booking/consent-forms?date=${date}`).then(setRows).catch(setError); }, [date]);
  useEffect(() => { setRows(null); load(); }, [load]);
  // Signed forms show up here as clients finish them.
  const onTablet = rows?.some((r) => r.tablet && !r.signedAt);
  useEffect(() => { const t = setInterval(() => { load(); onSigned(); }, onTablet ? 5000 : 20000); return () => clearInterval(t); }, [load, onSigned, onTablet]);

  // Opens the client's own form in a new tab on this device, to hand over. The tab opens at once (so the
  // browser allows it) and the link fills in when ready.
  const openHere = async (key, path, body) => {
    const tab = window.open('', '_blank');
    setBusy(key); setError(null); setResult(null);
    try {
      const r = await api.post(path, body);
      if (tab) tab.location.href = r.url; else window.open(r.url, '_blank');
      setResult({ opened: true, name: r.name });
    } catch (e) { if (tab) tab.close(); setError(e); } finally { setBusy(null); }
  };

  const send = async (key, path, body, tablet = false) => {
    setBusy(key); setError(null); setResult(null);
    try { setResult({ ...(await api.post(path, body)), tablet }); load(); } catch (e) { setError(e); } finally { setBusy(null); }
  };

  const state = (r) => r.signedAt ? <Badge tone="ok">Signed {TIME(r.signedAt)}</Badge>
    : r.tablet?.status === 'opened' ? <Badge tone="info">Filling on tablet</Badge>
    : r.tablet?.status === 'waiting' ? <span className="inline-flex items-center gap-2"><Badge tone="info">Waiting on tablet</Badge><button type="button" className="text-xs underline text-white/50 hover:text-white" onClick={() => api.del(`/booking/tablet/${r.tablet.id}`).then(load).catch(setError)}>Cancel</button></span>
    : r.lastSent?.status === 'read' ? <Badge tone="info">Seen on WhatsApp {TIME(r.lastSent.at)}</Badge>
    : r.lastSent?.status === 'delivered' ? <Badge tone="info">Delivered {TIME(r.lastSent.at)}</Badge>
    : ['sent', 'sending'].includes(r.lastSent?.status) ? <Badge tone="info">Sent {TIME(r.lastSent.at)}</Badge>
    : r.lastSent ? <span title={r.lastSent.error || ''}><Badge tone="warn">{r.lastSent.status === 'skipped' ? 'Not sent (no WhatsApp)' : 'Not delivered'}</Badge></span>
    : <span className="text-xs text-white/40">Not sent</span>;

  return (
    <div className="space-y-4">
      <Panel
        title="Send the consent form"
        actions={<DatePicker className="!w-44" value={date} onChange={(v) => setDate(v)} aria-label="Day" />}
      >
        <div className="space-y-3">
          <p className="text-sm text-white/60">When the client arrives: <b>Fill on tablet</b> opens their form in a new tab to hand over, or <b>Send to WhatsApp</b> to fill on their phone. Nothing is sent when they book.</p>
          <ErrorBox error={error} />
          {result && (
            result.opened ? <Notice>{result.name}'s form is open in a new tab. Hand the device over; the form works once, for 2 hours.</Notice>
            : result.tablet ? <Notice>{result.name}'s form is on the studio tablet. Hand it over: they tap Start.</Notice>
            : result.status === 'sent'
              ? <Notice>Sent to {result.name} on {formatPhone(result.sentTo)}.</Notice>
              : (
                <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm space-y-2">
                  <div>Couldn't send it to {result.name} on WhatsApp{result.error ? ` (${result.error})` : ''}. Open this link on the studio tablet instead:</div>
                  <CopyField value={result.url} label="Copy link" />
                </div>
              )
          )}
          {!rows ? <p className="text-sm text-white/50">Loading…</p> : (
            <DataTable rows={rows} empty={`No tattoo, piercing or PMU appointments on ${day(date)}.`} columns={[
              { key: 'time', label: 'Time', render: (r) => <span className="tabular-nums">{TIME(r.startsAt)}</span> },
              { key: 'client', label: 'Client', render: (r) => <><div>{r.customer.name}</div><div className="text-xs text-white/50">{formatPhone(r.customer.phone)}</div></> },
              { key: 'service', label: 'Service', render: (r) => <><div>{r.service.name}</div><div className="text-xs text-white/50">{TYPE[r.service.category]} form · {r.employee.name}</div></> },
              { key: 'state', label: 'Form', render: state },
              { key: 'send', label: '', right: true, render: (r) => (r.signedAt ? null : (
                <div className="flex justify-end gap-2 whitespace-nowrap">
                  <Button size="sm" variant="secondary" busy={busy === `t${r.id}`} onClick={() => openHere(`t${r.id}`, `/booking/appointments/${r.id}/consent-link`)}>Fill on tablet</Button>
                  <Button size="sm" variant={['sent', 'sending', 'delivered', 'read'].includes(r.lastSent?.status) ? 'secondary' : 'primary'} busy={busy === r.id} onClick={() => send(r.id, `/booking/appointments/${r.id}/send-consent`)}>
                    {r.lastSent ? 'Send again' : 'Send to WhatsApp'}
                  </Button>
                </div>
              )) },
            ]} />
          )}
        </div>
      </Panel>

      <Panel title="Walk-in or no appointment">
        <div className="grid md:grid-cols-[1fr_12rem_auto] gap-3 items-end">
          <Label label="Client"><ClientSearch value={walkIn} onChange={setWalkIn} noneLabel={null} /></Label>
          <Label label="Form">
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="tattoo">Tattoo</option><option value="piercing">Piercing</option><option value="pmu">Permanent makeup</option>
            </Select>
          </Label>
          <div className="flex gap-2 whitespace-nowrap">
            <Button variant="secondary" disabled={!walkIn} busy={busy === 'walkin-t'} onClick={() => openHere('walkin-t', '/booking/consent-link', { customerId: walkIn.id, type })}>Fill on tablet</Button>
            <Button disabled={!walkIn} busy={busy === 'walkin'} onClick={() => send('walkin', '/booking/send-consent', { customerId: walkIn.id, type })}>Send to WhatsApp</Button>
          </div>
        </div>
        <p className="text-xs text-white/45 mt-2">New client? Add them in Clients first (name and mobile).</p>
      </Panel>
    </div>
  );
}
