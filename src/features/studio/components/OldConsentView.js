import React, { useEffect, useState } from 'react';
import { api, day } from '../api';
import { Button, ErrorBox, Panel } from './ui';
import { formatPhone } from './PhoneInput';

const when = (d) => (d ? day(new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) : '–');
const yes = (v) => (v ? 'Yes' : 'No');

/** A consent form from the old system, read-only. Health answers show only for the owner and artists. */
export default function OldConsentView({ type, id, onBack, backLabel = 'Back' }) {
  const [f, setF] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.get(`/records/old-consents/${type}/${id}`).then(setF).catch(setError); }, [type, id]);
  if (!f) return <ErrorBox error={error} />;
  const tattoo = f.type === 'tattoo';
  const rows = [
    ['Client', `${f.customer.name} · ${formatPhone(f.customer.phone)}`],
    ['Date', when(tattoo ? f.tattooDate : f.piercingDate)],
    ['Artist', tattoo ? f.tattooArtist : f.piercingArtist],
    tattoo ? ['Placement', f.tattooLocation] : ['Piercing', [f.piercingType, f.piercingSubtype].filter(Boolean).join(' · ')],
    ...(tattoo && f.tattooDesign ? [['Design', f.tattooDesign]] : []),
    ...(f.healthHidden ? [] : [
      ['Medications', f.hasMedications ? f.medicationsList || 'Yes' : 'No'],
      ['Allergies', f.hasAllergies ? f.allergiesList || 'Yes' : 'No'],
      ['Medical conditions', f.hasMedicalConditions ? f.medicalConditionsList || 'Yes' : 'No'],
      ['Alcohol or drugs in last 24 hours', yes(f.alcoholDrugs)],
      ['Pregnant or nursing', yes(f.pregnantNursing)],
    ]),
    ['Agreed to the terms', yes(f.agree)],
    ['Submitted', when(f.createdAt)],
  ];
  return (
    <div className="space-y-4">
      <Button variant="secondary" onClick={onBack}>‹ {backLabel}</Button>
      <Panel title={`${tattoo ? 'Tattoo' : 'Piercing'} consent form (old system)`}>
        <dl className="grid md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          {rows.map(([k, v]) => <div key={k}><dt className="text-white/50 text-xs">{k}</dt><dd>{v || '–'}</dd></div>)}
        </dl>
        {f.healthHidden && <p className="text-sm text-white/60 mt-4">Health answers are visible to the owner and artists only.</p>}
      </Panel>
    </div>
  );
}

/** Old-system forms with search and pages; for the Forms tab. */
export function OldConsentList({ customerId }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => api.get(`/records/old-consents?q=${encodeURIComponent(q)}&page=${page}${customerId ? `&customerId=${customerId}` : ''}`).then(setData).catch(setError), 200);
    return () => clearTimeout(t);
  }, [q, page, customerId]);
  if (open) return <OldConsentView type={open.type} id={open.id} onBack={() => setOpen(null)} backLabel="Old forms" />;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by client name or phone…" aria-label="Search old forms"
        className="w-full rounded-lg bg-black/40 border border-white/20 px-3 py-2 text-white placeholder-white/40" />
      <table className="w-full text-sm">
        <thead><tr className="text-white/60 text-left border-b border-white/15"><th className="py-2 px-2">Date</th><th className="px-2">Client</th><th className="px-2">Form</th><th className="px-2">Details</th></tr></thead>
        <tbody>
          {(data?.rows ?? []).map((r) => (
            <tr key={`${r.type}-${r.id}`} className="border-b border-white/10 cursor-pointer hover:bg-white/5" onClick={() => setOpen({ type: r.type, id: r.id })}>
              <td className="py-2 px-2">{when(r.date)}</td>
              <td className="px-2"><div>{r.customer.name}</div><div className="text-xs text-white/50">{formatPhone(r.customer.phone)}</div></td>
              <td className="px-2 capitalize">{r.type}</td>
              <td className="px-2 text-white/75">{r.detail}{r.artist ? ` · ${r.artist}` : ''}</td>
            </tr>
          ))}
          {data && data.rows.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-white/50">No old forms found.</td></tr>}
        </tbody>
      </table>
      {data && (
        <div className="flex items-center gap-2 text-sm text-white/70">
          <span>{data.total} old forms</span>
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</Button>
          <span>Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</Button>
        </div>
      )}
    </div>
  );
}
