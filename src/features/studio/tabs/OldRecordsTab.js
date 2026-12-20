import React, { useCallback, useEffect, useState } from 'react';
import { api, day, openSignedLink, rupees } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Notice, Panel } from '../components/ui';
import { formatPhone } from '../components/PhoneInput';
import OldConsentView from '../components/OldConsentView';

const when = (d) => (d ? day(new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) : '–');
const SECTIONS = [['consents', 'Consent forms'], ['payments', 'Payments'], ['zoho', 'Other Zoho invoices'], ['advances', 'Advances']];

/** Records from before the switch, read-only. Consent forms are legal records and include health answers. */
export default function OldRecordsTab({ role }) {
  const [section, setSection] = useState('consents');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null); // { type, id }
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const path = { consents: 'old-consents', payments: 'old-payments', zoho: 'zoho-invoices', advances: 'old-advances' }[section];
  const load = useCallback(() => api.get(`/records/${path}?q=${encodeURIComponent(q)}&page=${page}`).then(setData).catch(setError), [path, q, page]);
  useEffect(() => { setData(null); const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const open = (r) => setForm({ type: r.type, id: r.recordId });
  const carry = async () => {
    try { const r = await api.post('/advances/carry-over-old'); setNotice(`${r.carried} unused advance(s) brought into the new system; they now show as "Use advance" when billing.`); load(); } catch (e) { setError(e); }
  };

  if (form) return <OldConsentView type={form.type} id={form.id} onBack={() => setForm(null)} backLabel="Old records" />;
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
            { key: 'client', label: 'Client', render: (r) => <div><div>{r.customer.name}</div><div className="text-xs text-white/50">{formatPhone(r.customer.phone)}</div></div> },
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
            { key: 'invoice', label: 'Invoice', render: (r) => (r.invoice?.pdfKey
              ? <button type="button" className="underline" onClick={() => openSignedLink(`/records/old-invoices/${r.invoice.id}/pdf-link`).catch(setError)}>{r.invoice.invoiceNumber || 'PDF'}</button>
              : (r.invoice?.invoiceNumber ? <span className="text-white/50" title="The PDF hasn't been saved from Zoho yet">{r.invoice.invoiceNumber} <span className="text-xs">(PDF not saved yet)</span></span> : '–')) },
            { key: 'amount', label: 'Amount (incl. GST)', right: true, render: (r) => rupees(Number(r.amount) + Number(r.gst || 0)) },
          ]} />
        )}
        {data && section === 'zoho' && (
          <>
            <p className="text-xs text-white/50">Invoices made in Zoho Books that have no matching payment here (for example drafts or bills entered only in Zoho). Kept with their PDF.</p>
            <DataTable rows={data.rows} empty="None." columns={[
              { key: 'invoiceDate', label: 'Date', render: (r) => day(String(r.invoiceDate).slice(0, 10)) },
              { key: 'invoiceNumber', label: 'Invoice', render: (r) => <button type="button" className="underline" onClick={() => openSignedLink(`/records/zoho-invoices/${r.id}/pdf-link`).catch(setError)}>{r.invoiceNumber || 'PDF'}</button> },
              { key: 'customerName', label: 'Client' },
              { key: 'status', label: 'Zoho status', render: (r) => <span className="capitalize">{String(r.status).replace('_', ' ')}</span> },
              { key: 'total', label: 'Total', right: true, render: (r) => rupees(r.total) },
            ]} />
          </>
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
