import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api, day, openSignedLink, rupees, todayIndia } from '../api';
import { Badge, Button, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, Select, Textarea } from '../components/ui';
import PhoneInput from '../components/PhoneInput';

const ROLES = { owner: 'Studio owner', artist: 'Tattoo artist', piercer: 'Piercer', pmu_artist: 'PMU artist', front_desk: 'Front desk', manager: 'Manager', other: 'Other' };
const rolesOf = (p) => (p.roles?.length ? p.roles : [p.role]);
const roleNames = (p) => rolesOf(p).map((r) => ROLES[r] || r).join(', ');

/** Tick every role the person does (e.g. tattoo artist and piercer); the first ticked is their main role. */
function RolePicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2" role="group" aria-label="Roles">
      {Object.entries(ROLES).map(([k, v]) => (
        <label key={k} className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} /> {v}
        </label>
      ))}
    </div>
  );
}
const RUN_TONE = { draft: 'warn', approved: 'info', paid: 'ok' };

/** Owner-only: people, pay, leave, advances, documents and monthly payroll. */
/** Managers record leave only: the team's names and roles, and each person's Leave tab. Pay stays owner-only. */
function ManagerLeave() {
  const [team, setTeam] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/staff/team').then(setTeam).catch(setError); }, []);
  return (
    <div className="space-y-6">
      <Panel title="Team leave">
        <ErrorBox error={error} />
        <DataTable rows={team} empty="No one added yet." onRowClick={(r) => setSelected(r.id)} columns={[
          { key: 'name', label: 'Name', render: (r) => <>{r.name}{r.status === 'notice' && <span className="ml-2"><Badge tone="warn">notice</Badge></span>}</> },
          { key: 'role', label: 'Roles', render: (r) => roleNames(r) },
        ]} />
        <p className="text-xs text-white/50 mt-2">Click a person to record or cancel their leave.</p>
      </Panel>
      {selected && <LeaveOnly id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function LeaveOnly({ id, onClose }) {
  const [p, setP] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => api.get(`/staff/employees/${id}/leave`).then((x) => setP({ ...x, id })).catch(setError), [id]);
  useEffect(() => { load(); api.get('/staff/leave-policies').then(setPolicies).catch(() => {}); }, [load]);
  return (
    <Drawer title={p ? `${p.name} · Leave` : 'Loading…'} onClose={onClose}>
      <div className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {p && <Leave p={p} policies={policies} onSaved={(w) => { setNotice(w || 'Leave recorded.'); setError(null); load(); }} onError={setError} />}
      </div>
    </Drawer>
  );
}

export default function StaffTab({ role }) {
  if (role === 'manager') return <ManagerLeave />;
  return <OwnerStaff />;
}

function OwnerStaff() {
  const [people, setPeople] = useState([]);
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/staff/employees?includeLeft=true').then(setPeople).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <Reminders />
      <Panel title="Team" actions={<Button onClick={() => setAdding(true)}>Add person</Button>}>
        <ErrorBox error={error} />
        {adding && <NewPerson onDone={(id) => { setAdding(false); load(); if (id) setSelected(id); }} />}
        <DataTable
          rows={people}
          onRowClick={(r) => setSelected(r.id)}
          empty="No one added yet."
          columns={[
            { key: 'name', label: 'Name', render: (r) => <>{r.name}{r.status !== 'active' && <span className="ml-2"><Badge tone={r.status === 'left' ? 'neutral' : 'warn'}>{r.status}</Badge></span>}</> },
            { key: 'role', label: 'Roles', render: (r) => roleNames(r) },
            { key: 'joined', label: 'Joined', render: (r) => day(r.joinedOn) },
            { key: 'pay', label: 'Fixed pay', right: true, render: (r) => (rolesOf(r).includes('owner') ? <span className="text-white/50 text-sm">Not on payroll</span> : r.compensations?.[0] ? rupees(r.compensations[0].fixedMonthly) : '') },
            { key: 'bank', label: 'Bank', render: (r) => r.bankSummary || (rolesOf(r).includes('owner') ? '' : <Badge tone="warn">Missing</Badge>) },
          ]}
        />
      </Panel>
      {selected && <Person id={selected} onClose={() => setSelected(null)} onChanged={load} />}
      <Payroll />
      <PayrollSettings />
    </div>
  );
}

function Reminders() {
  const [r, setR] = useState(null);
  useEffect(() => { api.get('/staff/reminders').then(setR).catch(() => setR(null)); }, []);
  if (!r || (!r.expiringDocuments.length && !r.workAnniversaries.length)) return null;
  return (
    <Panel title="Coming up in the next 30 days">
      <ul className="text-sm space-y-1">
        {r.expiringDocuments.map((d) => <li key={`d${d.id}`}>{d.employee.name}: {d.name} expires {day(d.expiresOn)}</li>)}
        {r.workAnniversaries.map((a) => <li key={`a${a.employee.id}`}>{a.employee.name}: {a.years} year{a.years > 1 ? 's' : ''} with the studio on {day(a.date)}</li>)}
      </ul>
    </Panel>
  );
}

function NewPerson({ onDone }) {
  const [f, setF] = useState({ name: '', roles: ['artist'], phone: '', joinedOn: todayIndia(), fixedMonthly: '' });
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    try {
      const created = await api.post('/staff/employees', {
        name: f.name, roles: f.roles, phone: f.phone, joinedOn: f.joinedOn,
        ...(f.fixedMonthly !== '' ? { fixedMonthly: Number(f.fixedMonthly) } : {}),
      });
      onDone(created.id);
    } catch (err) { setError(err); }
  };
  return (
    <form onSubmit={save} className="space-y-3 bg-black/20 rounded-lg p-3 mb-4">
      <ErrorBox error={error} />
      <div className="grid md:grid-cols-3 gap-3">
        <Label label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Label>
        <Label label="Mobile"><PhoneInput value={f.phone} onChange={(v) => setF({ ...f, phone: v })} required /></Label>
        <Label label="Joined on"><Input type="date" value={f.joinedOn} onChange={(e) => setF({ ...f, joinedOn: e.target.value })} required /></Label>
        <Label label="Fixed monthly pay ₹"><Input type="number" min="0" value={f.fixedMonthly} onChange={(e) => setF({ ...f, fixedMonthly: e.target.value })} /></Label>
      </div>
      <div className="space-y-1"><p className="text-sm text-white/70">Roles (tick all they do)</p><RolePicker value={f.roles} onChange={(roles) => setF({ ...f, roles })} /></div>
      <div className="flex gap-2"><Button type="submit" disabled={!f.roles.length}>Add</Button><Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button></div>
    </form>
  );
}

const PERSON_TABS = [['details', 'Details'], ['bank', 'Bank and PAN'], ['pay', 'Pay'], ['leave', 'Leave'], ['advances', 'Salary advances'], ['documents', 'Documents']];

function Person({ id, onClose, onChanged }) {
  const [p, setP] = useState(null);
  const [tab, setTab] = useState('details');
  const [policies, setPolicies] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => api.get(`/staff/employees/${id}`).then(setP).catch(setError), [id]);
  useEffect(() => { load(); api.get('/staff/leave-policies').then(setPolicies).catch(() => {}); }, [load]);
  const done = (msg) => { setNotice(msg); setError(null); load(); onChanged(); };
  if (!p) return <Drawer title="Loading…" onClose={onClose}><ErrorBox error={error} /></Drawer>;

  return (
    <Drawer title={p.name} onClose={onClose}>
      <div className="space-y-6">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <div className="flex flex-wrap gap-1 border-b border-white/10 -mt-2" role="tablist">
          {PERSON_TABS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setNotice(null); }}
              className={`px-3 py-2 text-sm -mb-px border-b-2 ${tab === k ? 'border-white text-white font-semibold' : 'border-transparent text-white/60 hover:text-white'}`}>
              {label}{k === 'bank' && !p.bankSummary && !rolesOf(p).includes('owner') ? <span className="ml-1 text-amber-300">•</span> : null}
            </button>
          ))}
        </div>
        {tab === 'details' && <Basics p={p} onSaved={() => done('Details saved.')} onError={setError} />}
        {tab === 'bank' && <Bank p={p} onSaved={() => done('Bank details saved.')} onError={setError} />}
        {tab === 'pay' && <Pay p={p} onSaved={() => done('New pay recorded.')} onError={setError} />}
        {tab === 'leave' && <Leave p={p} policies={policies} onSaved={(w) => done(w || 'Leave recorded.')} onError={setError} />}
        {tab === 'advances' && <Advances p={p} onSaved={() => done('Advance recorded.')} onError={setError} />}
        {tab === 'documents' && <Documents p={p} onSaved={() => done('Document uploaded.')} onError={setError} />}
      </div>
    </Drawer>
  );
}

function Basics({ p, onSaved, onError }) {
  const [f, setF] = useState({ name: p.name, roles: rolesOf(p), phone: p.phone, email: p.email || '', status: p.status, leftOn: p.leftOn?.slice(0, 10) || '', sendPayslip: p.sendPayslip, notes: p.notes || '' });
  const save = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/staff/employees/${p.id}`, {
        name: f.name, roles: f.roles, phone: f.phone, status: f.status, notes: f.notes,
        ...(f.email ? { email: f.email } : {}), ...(f.leftOn ? { leftOn: f.leftOn } : {}),
        ...(f.sendPayslip !== null && f.sendPayslip !== undefined ? { sendPayslip: f.sendPayslip } : {}),
      });
      onSaved();
    } catch (err) { onError(err); }
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        <Label label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Label>
        <Label label="Mobile"><PhoneInput value={f.phone || ''} onChange={(v) => setF({ ...f, phone: v })} /></Label>
        <div className="md:col-span-2 space-y-1"><p className="text-sm text-white/70">Roles</p><RolePicker value={f.roles} onChange={(roles) => setF({ ...f, roles })} /></div>
        <Label label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Label>
        <Label label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="active">Working</option><option value="notice">On notice</option><option value="left">Left</option></Select></Label>
        <Label label="Last day (if leaving)"><Input type="date" value={f.leftOn} onChange={(e) => setF({ ...f, leftOn: e.target.value })} /></Label>
        <Label label="Send payslip on WhatsApp">
          <Select value={f.sendPayslip === null || f.sendPayslip === undefined ? '' : String(f.sendPayslip)} onChange={(e) => setF({ ...f, sendPayslip: e.target.value === '' ? null : e.target.value === 'true' })}>
            <option value="">Studio default</option><option value="true">Yes</option><option value="false">No, keep with owner</option>
          </Select>
        </Label>
      </div>
      <Label label="Notes"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Label>
      <Button type="submit">Save details</Button>
    </form>
  );
}

function Bank({ p, onSaved, onError }) {
  const [f, setF] = useState({ accountName: '', accountNumber: '', ifsc: '', bank: '', pan: '' });
  const [revealed, setRevealed] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const bank = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim()).map(([k, v]) => [k, k === 'ifsc' || k === 'pan' ? v.trim().toUpperCase() : v.trim()]));
    if (!Object.keys(bank).length) return;
    try { await api.patch(`/staff/employees/${p.id}`, { bank }); setF({ accountName: '', accountNumber: '', ifsc: '', bank: '', pan: '' }); onSaved(); } catch (err) { onError(err); }
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <p className="text-sm text-white/60">Stored encrypted{p.bankSummary ? `. On file: ${p.bankSummary}` : ''}.</p>
      {revealed && <div className="text-sm bg-black/30 rounded-lg p-3 font-mono">{revealed.accountName} · {revealed.accountNumber} · {revealed.ifsc} · {revealed.bank} · PAN {revealed.pan}</div>}
      <div className="grid md:grid-cols-5 gap-3">
        <Label label="Account name"><Input value={f.accountName} onChange={(e) => setF({ ...f, accountName: e.target.value })} /></Label>
        <Label label="Account number"><Input value={f.accountNumber} onChange={(e) => setF({ ...f, accountNumber: e.target.value })} inputMode="numeric" autoComplete="off" /></Label>
        <Label label="IFSC"><Input value={f.ifsc} onChange={(e) => setF({ ...f, ifsc: e.target.value })} /></Label>
        <Label label="Bank"><Input value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} /></Label>
        <Label label="PAN"><Input value={f.pan} onChange={(e) => setF({ ...f, pan: e.target.value })} /></Label>
      </div>
      <div className="flex gap-2">
        <Button type="submit">Save bank details</Button>
        {p.bankOnFile && <Button variant="secondary" onClick={() => api.get(`/staff/employees/${p.id}/bank`).then(setRevealed).catch(onError)}>Show full details</Button>}
      </div>
    </form>
  );
}

function Pay({ p, onSaved, onError }) {
  const current = p.compensations[0];
  const [f, setF] = useState({ effectiveFrom: todayIndia(), fixedMonthly: current ? String(Number(current.fixedMonthly)) : '', notes: '' });
  const save = async (e) => {
    e.preventDefault();
    try { await api.post(`/staff/employees/${p.id}/pay`, { effectiveFrom: f.effectiveFrom, fixedMonthly: Number(f.fixedMonthly), ...(f.notes ? { notes: f.notes } : {}) }); onSaved(); } catch (err) { onError(err); }
  };
  return (
    <div className="space-y-3">
      <DataTable rows={p.compensations} empty="No pay recorded." columns={[
        { key: 'from', label: 'From', render: (r) => day(r.effectiveFrom) },
        { key: 'fixed', label: 'Fixed monthly', right: true, render: (r) => rupees(r.fixedMonthly) },
        { key: 'notes', label: '', render: (r) => <span className="text-white/60">{r.notes}</span> },
      ]} />
      <form onSubmit={save} className="space-y-2 bg-black/20 rounded-lg p-3">
        <div className="grid md:grid-cols-3 gap-3">
          <Label label="Change takes effect from"><Input type="date" value={f.effectiveFrom} onChange={(e) => setF({ ...f, effectiveFrom: e.target.value })} required /></Label>
          <Label label="Fixed monthly pay ₹"><Input type="number" min="0" value={f.fixedMonthly} onChange={(e) => setF({ ...f, fixedMonthly: e.target.value })} required /></Label>
          <Label label="Reason (optional)"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. Annual raise" /></Label>
        </div>
        <Button type="submit">Record pay change</Button>
      </form>
    </div>
  );
}

function Leave({ p, policies, onSaved, onError }) {
  const [f, setF] = useState({ policyId: '', fromDate: todayIndia(), toDate: '', halfDay: false, note: '' });
  const save = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post(`/staff/employees/${p.id}/leave`, {
        policyId: Number(f.policyId), fromDate: f.fromDate, ...(f.toDate && !f.halfDay ? { toDate: f.toDate } : {}), halfDay: f.halfDay, ...(f.note ? { note: f.note } : {}),
      });
      setF({ ...f, toDate: '', note: '', halfDay: false });
      onSaved(r.warning);
    } catch (err) { onError(err); }
  };
  const active = policies.filter((x) => x.active);
  return (
    <div className="space-y-5">
      {/* What's left: monthly allowances show this month and when they reset. */}
      <div className="grid sm:grid-cols-2 gap-3">
        {[...p.leaveBalances].sort((a, b) => (a.period === 'month' ? 0 : 1) - (b.period === 'month' ? 0 : 1) || a.name.localeCompare(b.name)).map((b) => (
          <div key={b.policyId} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <div className="text-sm text-white/60">{b.name}</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className={`text-2xl font-semibold ${b.available < 0 ? 'text-rose-300' : ''}`}>{b.available}</span>
              <span className="text-sm text-white/60">{b.period === 'month' ? `of ${b.accrued} left this month` : 'left this year'}</span>
            </div>
            {b.period === 'month' && b.resetsOn && <div className="text-xs text-white/40 mt-1">Fresh {b.accrued} on {day(b.resetsOn)}</div>}
          </div>
        ))}
      </div>

      <form onSubmit={save} className="rounded-xl border border-white/10 p-4 space-y-3">
        <h3 className="font-semibold">Record leave</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="Type"><Select value={f.policyId} onChange={(e) => setF({ ...f, policyId: e.target.value })} required><option value="">Choose…</option>{active.map((x) => <option key={x.id} value={x.id}>{x.name}{x.usesPolicyId ? ` (from ${policies.find((y) => y.id === x.usesPolicyId)?.name || 'paid leave'})` : ''}</option>)}</Select></Label>
          <div className="flex items-end gap-2">
            <div className="flex rounded-lg border border-white/15 overflow-hidden text-sm" role="group" aria-label="Length">
              {[[false, 'Full day(s)'], [true, 'Half day']].map(([v, t]) => (
                <button key={t} type="button" aria-pressed={f.halfDay === v} onClick={() => setF({ ...f, halfDay: v, toDate: v ? '' : f.toDate })}
                  className={`px-3 py-2 ${f.halfDay === v ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{t}</button>
              ))}
            </div>
          </div>
          <Label label={f.halfDay ? 'Date' : 'From'}><Input type="date" value={f.fromDate} onChange={(e) => setF({ ...f, fromDate: e.target.value })} required /></Label>
          {!f.halfDay && <Label label="To (leave empty for one day)"><Input type="date" value={f.toDate} min={f.fromDate} onChange={(e) => setF({ ...f, toDate: e.target.value })} /></Label>}
          <Label label="Note (optional)" className={f.halfDay ? '' : 'sm:col-span-2'}><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Family function" /></Label>
        </div>
        <div className="flex justify-end"><Button type="submit">Record leave</Button></div>
      </form>

      <div>
        <h3 className="font-semibold mb-2">Recent leave</h3>
        {p.leaves.length === 0
          ? <p className="text-sm text-white/50">No leave recorded yet.</p>
          : (
            <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
              {p.leaves.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                  <span className="min-w-[9rem]">{r.fromDate === r.toDate ? day(r.fromDate) : `${day(r.fromDate)} – ${day(r.toDate)}`}</span>
                  <span className="text-white/70">{r.policy.name}{!r.policy.paid && <span className="ml-1"><Badge tone="warn">unpaid</Badge></span>}</span>
                  <span className="text-white/50">{Number(r.days) === 0.5 ? 'half day' : `${Number(r.days)} day${Number(r.days) === 1 ? '' : 's'}`}</span>
                  {r.note && <span className="text-white/40 truncate max-w-[14rem]">· {r.note}</span>}
                  <button type="button" className="ml-auto text-xs underline text-white/50 hover:text-white" onClick={() => api.post(`/staff/leave/${r.id}/cancel`).then(() => onSaved('Leave cancelled.')).catch(onError)}>cancel</button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </div>
  );
}

function Advances({ p, onSaved, onError }) {
  const [f, setF] = useState({ amount: '', monthlyRecovery: '', note: '' });
  const save = async (e) => {
    e.preventDefault();
    try { await api.post(`/staff/employees/${p.id}/advances`, { amount: Number(f.amount), monthlyRecovery: Number(f.monthlyRecovery), ...(f.note ? { note: f.note } : {}) }); setF({ amount: '', monthlyRecovery: '', note: '' }); onSaved(); } catch (err) { onError(err); }
  };
  return (
    <div className="space-y-3">
      <DataTable rows={p.advances} empty="No advances." columns={[
        { key: 'given', label: 'Given', render: (r) => day(r.givenOn) },
        { key: 'amount', label: 'Amount', right: true, render: (r) => rupees(r.amount) },
        { key: 'per', label: 'Per month', right: true, render: (r) => rupees(r.monthlyRecovery) },
        { key: 'left', label: 'Still owed', right: true, render: (r) => rupees(Number(r.amount) - Number(r.recovered)) },
        { key: 'note', label: '', render: (r) => <span className="text-white/60">{r.note}</span> },
      ]} />
      <form onSubmit={save} className="flex flex-wrap gap-2 items-end">
        <Label label="Amount ₹"><Input type="number" min="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></Label>
        <Label label="Repay per month ₹"><Input type="number" min="1" value={f.monthlyRecovery} onChange={(e) => setF({ ...f, monthlyRecovery: e.target.value })} required /></Label>
        <Label label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Label>
        <Button type="submit">Record advance</Button>
      </form>
    </div>
  );
}

function Documents({ p, onSaved, onError }) {
  const [kind, setKind] = useState('id_proof');
  const [name, setName] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState(null);
  const upload = async (e) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const q = new URLSearchParams({ kind, name: name || file.name, ...(expiresOn ? { expiresOn } : {}) });
    try {
      const res = await fetch(`${API_BASE_URL}/staff/employees/${p.id}/documents?${q}`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Upload failed');
      setFile(null); setName(''); setExpiresOn('');
      onSaved();
    } catch (err) { onError(err); }
  };
  return (
    <div className="space-y-3">
      <DataTable rows={p.documents} empty="No documents." columns={[
        { key: 'name', label: 'Document' },
        { key: 'kind', label: 'Type', render: (r) => r.kind.replace('_', ' ') },
        { key: 'exp', label: 'Expires', render: (r) => day(r.expiresOn) },
        { key: 'a', label: '', render: (r) => <Button variant="secondary" onClick={() => openSignedLink(`/staff/documents/${r.id}/link`).catch(onError)}>Open</Button> },
      ]} />
      <form onSubmit={upload} className="flex flex-wrap gap-2 items-end">
        <Label label="Type"><Select value={kind} onChange={(e) => setKind(e.target.value)}><option value="id_proof">ID proof</option><option value="contract">Contract</option><option value="offer_letter">Offer letter</option><option value="other">Other</option></Select></Label>
        <Label label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Label>
        <Label label="Expires (optional)"><Input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} /></Label>
        <Label label="File (PDF or image)"><Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Label>
        <Button type="submit" disabled={!file}>Upload</Button>
      </form>
    </div>
  );
}

function Payroll() {
  const [runs, setRuns] = useState([]);
  const [month, setMonth] = useState(todayIndia().slice(0, 7));
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/staff/payroll/runs').then(setRuns).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  const draft = async () => {
    try { const r = await api.post('/staff/payroll/runs', { month }); setOpen(r.id); load(); } catch (e) { setError(e); }
  };
  return (
    <Panel title="Payroll">
      <div className="space-y-4">
        <p className="text-sm text-white/60">A draft is made automatically on the payroll day each month. Check it, add bonuses, then approve.</p>
        <ErrorBox error={error} />
        <div className="flex flex-wrap gap-2 items-end">
          <Label label="Month"><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Label>
          <Button onClick={draft}>Prepare or recalculate draft</Button>
        </div>
        <DataTable rows={runs} onRowClick={(r) => setOpen(r.id)} empty="No payroll yet." columns={[
          { key: 'month', label: 'Month' },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={RUN_TONE[r.status]}>{r.status}</Badge> },
          { key: 'people', label: 'People', right: true },
          { key: 'gross', label: 'Gross', right: true, render: (r) => rupees(r.totalGross) },
          { key: 'net', label: 'Net to pay', right: true, render: (r) => rupees(r.totalNet) },
        ]} />
        {open && <Run id={open} onChanged={load} />}
      </div>
    </Panel>
  );
}

function Run({ id, onChanged }) {
  const [run, setRun] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get(`/staff/payroll/runs/${id}`).then(setRun).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);
  if (!run) return <ErrorBox error={error} />;
  const isDraft = run.status === 'draft';
  const update = (slipId, patch) => api.patch(`/staff/payroll/payslips/${slipId}`, patch).then(load).catch(setError);
  const act = (path) => api.post(`/staff/payroll/runs/${id}/${path}`).then(() => { load(); onChanged(); }).catch(setError);
  const bankFile = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/staff/payroll/runs/${id}/bank-file`, { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Could not download');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url; a.download = `salary-transfers-${run.month}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e); }
  };
  const total = run.payslips.reduce((s, p) => s + Number(p.netPay), 0);

  return (
    <div className="space-y-3 border-t border-white/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{run.month} · <Badge tone={RUN_TONE[run.status]}>{run.status}</Badge> · {rupees(total)} to pay</h3>
        <div className="flex gap-2">
          {isDraft && <Button variant="success" onClick={() => act('approve')}>Approve payroll</Button>}
          {!isDraft && <Button variant="secondary" onClick={bankFile}>Bank transfer file</Button>}
          {run.status === 'approved' && <Button variant="secondary" onClick={() => act('paid')}>Mark as paid</Button>}
        </div>
      </div>
      <ErrorBox error={error} />
      <DataTable rows={run.payslips} columns={[
        { key: 'name', label: 'Name', render: (r) => r.employee.name },
        { key: 'days', label: 'Days', right: true, render: (r) => `${r.daysEmployed}/${r.daysInMonth}` },
        { key: 'fixed', label: 'Fixed', right: true, render: (r) => rupees(r.fixed) },
        { key: 'leave', label: 'Unpaid leave', right: true, render: (r) => (Number(r.unpaidLeaveCut) ? `−${rupees(r.unpaidLeaveCut)}` : '') },
        { key: 'bonus', label: 'Bonus', right: true, render: (r) => (isDraft ? <Input className="w-28 text-right" type="number" min="0" defaultValue={Number(r.bonus) || ''} onBlur={(e) => Number(e.target.value || 0) !== Number(r.bonus) && update(r.id, { bonus: Number(e.target.value || 0) })} /> : rupees(r.bonus)) },
        { key: 'ded', label: 'Deductions', right: true, render: (r) => <span title={(r.deductions || []).map((d) => `${d.name}: ${d.amount}`).join('\n')}>{rupees((r.deductions || []).reduce((s, d) => s + d.amount, 0) + Number(r.otherDeduction))}</span> },
        { key: 'net', label: 'Net pay', right: true, render: (r) => <strong>{rupees(r.netPay)}</strong> },
        { key: 'send', label: 'WhatsApp', render: (r) => (isDraft ? <input type="checkbox" aria-label={`Send payslip to ${r.employee.name}`} checked={r.sendPayslip} onChange={(e) => update(r.id, { sendPayslip: e.target.checked })} /> : r.sendPayslip ? (r.sentAt ? 'Sent' : 'Yes') : 'No') },
        { key: 'pdf', label: '', render: (r) => <Button variant="secondary" onClick={() => openSignedLink(`/staff/payroll/payslips/${r.id}/pdf-link`).catch(setError)}>Payslip</Button> },
      ]} />
      {isDraft && <p className="text-xs text-white/50">Approving records advance repayments and salary expenses and sends payslips to people with WhatsApp ticked. Approved payroll can't be changed.</p>}
    </div>
  );
}

function PayrollSettings() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { api.get('/staff/payroll/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const save = async () => {
    try {
      await api.put('/staff/payroll/settings', {
        draftDay: Number(s.draftDay), defaultSendPayslip: s.defaultSendPayslip,
        deductions: s.deductions.map((d) => ({ ...d, value: Number(d.value), cap: d.cap === '' || d.cap == null ? null : Number(d.cap) })),
      });
      setSaved(true);
    } catch (e) { setError(e); }
  };
  const setD = (i, patch) => { setSaved(false); setS({ ...s, deductions: s.deductions.map((d, j) => (j === i ? { ...d, ...patch } : d)) }); };
  return (
    <Panel title="Payroll settings">
      <div className="space-y-3">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. Recalculate any draft to apply.</Notice>}
        <div className="flex flex-wrap gap-4 items-end">
          <Label label="Prepare the draft on day"><Input className="w-24" type="number" min="1" max="28" value={s.draftDay} onChange={(e) => setS({ ...s, draftDay: e.target.value })} /></Label>
          <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={s.defaultSendPayslip} onChange={(e) => setS({ ...s, defaultSendPayslip: e.target.checked })} /> Send payslips on WhatsApp by default</label>
        </div>
        <p className="text-sm text-white/60">Switch on only the deductions your accountant confirms. Percentages apply to fixed pay after unpaid leave.</p>
        {s.deductions.map((d, i) => (
          <div key={d.code} className="flex flex-wrap gap-2 items-center">
            <label className="flex items-center gap-2 text-sm w-60"><input type="checkbox" checked={d.enabled} onChange={(e) => setD(i, { enabled: e.target.checked })} /> {d.name}</label>
            <Input className="w-24" type="number" min="0" step="0.01" value={d.value} onChange={(e) => setD(i, { value: e.target.value })} aria-label={`${d.name} value`} />
            <span className="text-sm text-white/60">{d.type === 'fixed' ? '₹ per month' : '% of fixed pay'}</span>
            {d.type !== 'fixed' && <><span className="text-sm text-white/60">capped at ₹</span><Input className="w-24" type="number" min="0" value={d.cap ?? ''} onChange={(e) => setD(i, { cap: e.target.value })} aria-label={`${d.name} cap`} /></>}
          </div>
        ))}
        <Button onClick={save}>Save payroll settings</Button>
      </div>
    </Panel>
  );
}
