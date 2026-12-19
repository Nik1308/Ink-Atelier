import React, { useCallback, useEffect, useState } from 'react';
import { api, day, openSignedLink, todayIndia } from '../api';
import ClientSearch from '../components/ClientSearch';
import { Badge, Button, CopyField, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, Select, Textarea } from '../components/ui';
import { formatPhone, waDigits } from '../components/PhoneInput';
import { OldConsentList } from '../components/OldConsentView';

const TYPE = { tattoo: 'Tattoo', piercing: 'Piercing', pmu: 'PMU' };
const CHANNEL = { kiosk: 'Studio tablet', remote: 'Home link', staff: 'Staff' };
const MEDICAL_ROLES = ['admin', 'artist'];

const fmt = (v) => (v === true ? 'Yes' : v === false ? 'No' : Array.isArray(v) ? (v.length ? v.join(', ') : 'None') : v ?? '');

export default function ConsentReviewTab({ role }) {
  const [filter, setFilter] = useState('today');
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);

  // Health checks happen on the tablet before signing; only forms filled at home can still need an artist.
  const [toCheck, setToCheck] = useState([]);
  const load = useCallback(() => {
    api.get('/consents?needsReview=true').then(setToCheck).catch(() => setToCheck([]));
    if (filter === 'old') return;
    const q = filter === 'today' ? `?from=${todayIndia()}&to=${todayIndia()}` : '';
    api.get(`/consents${q}`).then(setRows).catch(setError);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <Panel
        title="Consent forms"
        actions={
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-auto">
            <option value="today">Today's appointments</option>
            <option value="all">All recent</option>
            <option value="old">Old system (before the switch)</option>
          </Select>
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
      </Panel>

      {selected && <ConsentDetail id={selected} role={role} onClose={() => setSelected(null)} onChanged={load} />}

      <SendLink />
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

function SendLink() {
  const [customer, setCustomer] = useState(null);
  const [form, setForm] = useState({ type: 'tattoo', serviceDate: '', artistName: '' });
  const [link, setLink] = useState(null);
  const [error, setError] = useState(null);

  const create = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setLink(await api.post('/consents/invites', {
        type: form.type,
        ...(customer ? { customerId: customer.id } : {}),
        ...(form.serviceDate ? { serviceDate: form.serviceDate } : {}),
        ...(form.artistName ? { artistName: form.artistName } : {}),
      }));
    } catch (err) { setError(err); }
  };

  const phone = customer ? waDigits(customer.phone) : '';
  const message = link ? `Hi${customer ? ' ' + customer.name.split(' ')[0] : ''}, please fill in your consent form before your appointment at Ink Atelier: ${link.url}` : '';

  return (
    <Panel title="Send a form to fill at home">
      <form onSubmit={create} className="space-y-3">
        <ErrorBox error={error} />
        <div className="grid md:grid-cols-4 gap-3">
          <Label label="Form"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="tattoo">Tattoo</option><option value="piercing">Piercing</option><option value="pmu">Permanent makeup</option></Select></Label>
          <Label label="Client (optional)">
            <ClientSearch value={customer} onChange={(c) => { setCustomer(c); setLink(null); }} noneLabel="Leave empty for a new client" />
          </Label>
          <Label label="Appointment date"><Input type="date" min={todayIndia()} value={form.serviceDate} onChange={(e) => setForm({ ...form, serviceDate: e.target.value })} /></Label>
          <Label label="Artist (optional)"><Input value={form.artistName} onChange={(e) => setForm({ ...form, artistName: e.target.value })} /></Label>
        </div>
        <Button type="submit">Create link</Button>
        {link && (
          <div className="space-y-2">
            <CopyField value={link.url} label="Copy link" />
            <p className="text-xs text-white/60">Works once, until {new Date(link.expiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.</p>
            {phone && (
              <a className="inline-block underline text-sm" href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                Open in WhatsApp
              </a>
            )}
          </div>
        )}
      </form>
    </Panel>
  );
}
