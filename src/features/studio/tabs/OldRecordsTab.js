import React, { useCallback, useEffect, useState } from 'react';
import { api, day, rupees } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Notice, Panel } from '../components/ui';

const when = (d) => (d ? day(new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) : '–');
const SECTIONS = [['consents', 'Consent forms'], ['payments', 'Payments'], ['advances', 'Advances']];
const yes = (v) => (v ? 'Yes' : 'No');

/** Records from before the switch, read-only. Consent forms are legal records and include health answers. */
export default function OldRecordsTab({ role }) {
  const [section, setSection] = useState('consents');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const path = { consents: 'old-consents', payments: 'old-payments', advances: 'old-advances' }[section];
  const load = useCallback(() => api.get(`/records/${path}?q=${encodeURIComponent(q)}&page=${page}`).then(setData).catch(setError), [path, q, page]);
  useEffect(() => { setData(null); const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const open = async (r) => { try { setForm(await api.get(`/records/old-consents/${r.type}/${r.recordId}`)); } catch (e) { setError(e); } };
  const carry = async () => {
    try { const r = await api.post('/advances/carry-over-old'); setNotice(`${r.carried} unused advance(s) brought into the new system; they now show as "Use advance" when billing.`); load(); } catch (e) { setError(e); }
  };

  if (form) return <OldConsent form={form} onBack={() => setForm(null)} />;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Panel title="Old records (before the new system)" actions={
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Records">
        {SECTIONS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={section === k} onClick={() => { setSection(k); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-sm border ${section === k ? 'bg-white text-black border-white' : 'bg-white/5 border-white/15 hover:bg-white/15'}`}>{label}</button>
        ))}
      </div>
    }>
      <div className="space-y-4">
        <p className="text-sm text-white/60">Kept for reference and legal records; they can't be changed here. New forms, bills and advances are in Forms, Billing and Clients.</p>
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by client name or phone…" aria-label="Search" />
        {section === 'advances' && role === 'admin' && (
          <div className="text-sm flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={carry}>Bring unused advances into the new system</Button>
            <span className="text-white/60">Do this once at the switch, so clients' old advances can be used on new bills.</span>
          </div>
        )}
        {data && section === 'consents' && (
          <DataTable rows={data.rows.map((r) => ({ ...r, id: `${r.type}-${r.id}`, recordId: r.id }))} empty="No old consent forms." onRowClick={open} columns={[
            { key: 'date', label: 'Date', render: (r) => when(r.date) },
            { key: 'client', label: 'Client', render: (r) => <div><div>{r.customer.name}</div><div className="text-xs text-white/50">{r.customer.phone}</div></div> },
            { key: 'type', label: 'Form', render: (r) => <span className="capitalize">{r.type}</span> },
            { key: 'detail', label: 'Details', render: (r) => `${r.detail || ''}${r.artist ? ` · ${r.artist}` : ''}` },
            { key: 'health', label: '', render: (r) => (r.health ? <Badge tone="warn">Health notes</Badge> : null) },
          ]} />
        )}
        {data && section === 'payments' && (
          <DataTable rows={data.rows} empty="No old payments." columns={[
            { key: 'paymentDate', label: 'Date', render: (r) => when(r.paymentDate) },
            { key: 'client', label: 'Client', render: (r) => r.customer?.name },
            { key: 'service', label: 'Service' },
            { key: 'paymentType', label: 'Paid by' },
            { key: 'invoice', label: 'Zoho invoice', render: (r) => r.invoice?.invoiceNumber || '–' },
            { key: 'amount', label: 'Amount (incl. GST)', right: true, render: (r) => rupees(Number(r.amount) + Number(r.gst || 0)) },
          ]} />
        )}
        {data && section === 'advances' && (
          <DataTable rows={data.rows} empty="No old advances." columns={[
            { key: 'appointmentDate', label: 'Appointment', render: (r) => when(r.appointmentDate) },
            { key: 'client', label: 'Client', render: (r) => r.customer?.name },
            { key: 'service', label: 'Service' },
            { key: 'advanceAmount', label: 'Advance', right: true, render: (r) => rupees(r.advanceAmount) },
            { key: 'dueAmount', label: 'Due', right: true, render: (r) => rupees(r.dueAmount) },
            { key: 'state', label: '', render: (r) => (r.fulfillment ? <Badge>Done</Badge> : r.carriedOver ? <Badge tone="ok">In new system</Badge> : <Badge tone="warn">Unused</Badge>) },
          ]} />
        )}
        {data && (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <span>{data.total} records</span>
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</Button>
            <span>Page {page} of {pages}</span>
            <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

function OldConsent({ form: f, onBack }) {
  const tattoo = f.type === 'tattoo';
  const rows = [
    ['Client', `${f.customer.name} · ${f.customer.phone}`],
    ['Date', when(tattoo ? f.tattooDate : f.piercingDate)],
    ['Artist', tattoo ? f.tattooArtist : f.piercingArtist],
    tattoo ? ['Placement', f.tattooLocation] : ['Piercing', [f.piercingType, f.piercingSubtype].filter(Boolean).join(' · ')],
    ...(tattoo && f.tattooDesign ? [['Design', f.tattooDesign]] : []),
    ['Medications', f.hasMedications ? f.medicationsList || 'Yes' : 'No'],
    ['Allergies', f.hasAllergies ? f.allergiesList || 'Yes' : 'No'],
    ['Medical conditions', f.hasMedicalConditions ? f.medicalConditionsList || 'Yes' : 'No'],
    ['Alcohol or drugs in last 24 hours', yes(f.alcoholDrugs)],
    ['Pregnant or nursing', yes(f.pregnantNursing)],
    ['Agreed to the terms', yes(f.agree)],
    ['Submitted', when(f.createdAt)],
  ];
  return (
    <div className="space-y-4">
      <Button variant="secondary" onClick={onBack}>‹ Old records</Button>
      <Panel title={`Old ${f.type} consent form`}>
        <dl className="grid md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          {rows.map(([k, v]) => <div key={k}><dt className="text-white/50 text-xs">{k}</dt><dd>{v || '–'}</dd></div>)}
        </dl>
      </Panel>
    </div>
  );
}
