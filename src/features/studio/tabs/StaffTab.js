import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api, day, openSignedLink, rupees, todayIndia } from '../api';
import { Badge, Button, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, SectionTabs, Select, Textarea } from '../components/ui';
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
  const [tab, setTab] = useState('leave');
  const [policies, setPolicies] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => api.get(`/staff/employees/${id}/leave`).then((x) => setP({ ...x, id })).catch(setError), [id]);
  useEffect(() => { load(); api.get('/staff/leave-policies').then(setPolicies).catch(() => {}); }, [load]);
  return (
    <Drawer title={p ? p.name : 'Loading…'} onClose={onClose}>
      <div className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <div className="flex flex-wrap gap-1 border-b border-white/10" role="tablist">
          {[['leave', 'Leave'], ['hours', 'Working hours']].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setNotice(null); }}
              className={`px-3 py-2 text-sm -mb-px border-b-2 ${tab === k ? 'border-white text-white font-semibold' : 'border-transparent text-white/60 hover:text-white'}`}>{label}</button>
          ))}
        </div>
        {p && tab === 'leave' && <Leave p={p} policies={policies} onSaved={(w) => { setNotice(w || 'Leave recorded.'); setError(null); load(); }} onError={setError} />}
        {p && tab === 'hours' && <WorkingHours p={p} onSaved={() => { setNotice('Working hours saved.'); setError(null); }} onError={setError} />}
      </div>
    </Drawer>
  );
}

const WEEK = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];

/** When the person works each day (appointments are only offered inside these hours). */
function WorkingHours({ p, onSaved, onError }) {
  const [days, setDays] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`/booking/hours/${p.id}`).then((rows) => {
      setDays(Object.fromEntries(WEEK.map(([d]) => {
        const r = rows.find((x) => x.weekday === d);
        return [d, r ? { on: true, start: r.start, end: r.end } : { on: false, start: '11:00', end: '20:00' }];
      })));
    }).catch(onError);
  }, [p.id, onError]);
  if (!days) return <p className="text-sm text-white/50">Loading…</p>;
  const set = (d, patch) => setDays({ ...days, [d]: { ...days[d], ...patch } });
  const firstOn = WEEK.map(([d]) => days[d]).find((x) => x.on);
  const sameForAll = () => firstOn && setDays(Object.fromEntries(WEEK.map(([d]) => [d, days[d].on ? { ...days[d], start: firstOn.start, end: firstOn.end } : days[d]])));
  const bad = WEEK.filter(([d]) => days[d].on && !(days[d].start < days[d].end)).map(([, n]) => n);
  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/booking/hours/${p.id}`, { hours: WEEK.filter(([d]) => days[d].on).map(([d]) => ({ weekday: d, start: days[d].start, end: days[d].end })) });
      onSaved();
    } catch (e) { onError(e); } finally { setBusy(false); }
  };
  const working = WEEK.filter(([d]) => days[d].on).length;
  return (
    <div className="space-y-4">
      <Summary items={[{ label: 'Works', value: working ? `${working} day${working === 1 ? '' : 's'} a week` : 'Not set', sub: working ? 'Appointments are offered only inside these hours' : 'No appointment times can be offered for them yet', tone: working ? undefined : 'warn' }]} />
      <div className="rounded-xl border border-white/10 divide-y divide-white/10">
        {WEEK.map(([d, name]) => (
          <div key={d} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <label className="flex items-center gap-2 w-36 text-sm">
              <input type="checkbox" checked={days[d].on} onChange={(e) => set(d, { on: e.target.checked })} /> {name}
            </label>
            {days[d].on ? (
              <span className="flex items-center gap-2 text-sm">
                <Input className="!w-32" type="time" value={days[d].start} onChange={(e) => set(d, { start: e.target.value })} aria-label={`${name} start`} />
                <span className="text-white/50">to</span>
                <Input className="!w-32" type="time" value={days[d].end} onChange={(e) => set(d, { end: e.target.value })} aria-label={`${name} end`} />
              </span>
            ) : <span className="text-sm text-white/40">Day off</span>}
          </div>
        ))}
      </div>
      {bad.length > 0 && <p className="text-sm text-amber-200">The finish must be after the start: {bad.join(', ')}.</p>}
      <div className="flex flex-wrap gap-2">
        <Button busy={busy} disabled={bad.length > 0} onClick={save}>Save working hours</Button>
        {working > 1 && <Button variant="secondary" onClick={sameForAll}>Copy {WEEK.find(([d]) => days[d].on)[1]}'s hours to every working day</Button>}
      </div>
      <p className="text-xs text-white/45">Leave and studio closures are taken out automatically.</p>
    </div>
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
  const [section, setSection] = useState('team');
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/staff/employees?includeLeft=true').then(setPeople).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <SectionTabs label="Staff sections" value={section} onChange={setSection} items={[['team', 'Team'], ['payroll', 'Payroll'], ['settings', 'Payroll settings']]} />
      {section === 'team' && <Reminders />}
      {section === 'team' && <Panel title="Team" actions={<Button onClick={() => setAdding(true)}>Add person</Button>}>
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
      </Panel>}
      {selected && <Person id={selected} onClose={() => setSelected(null)} onChanged={load} />}
      {section === 'payroll' && <Payroll />}
      {section === 'settings' && <PayrollSettings />}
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

const PERSON_TABS = [['details', 'Details'], ['bank', 'Bank and PAN'], ['pay', 'Pay'], ['leave', 'Leave'], ['hours', 'Working hours'], ['advances', 'Salary advances'], ['documents', 'Documents']];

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
        {tab === 'hours' && <WorkingHours p={p} onSaved={() => done('Working hours saved.')} onError={setError} />}
        {tab === 'advances' && <Advances p={p} onSaved={() => done('Advance recorded.')} onError={setError} />}
        {tab === 'documents' && <Documents p={p} onSaved={() => done('Document uploaded.')} onError={setError} />}
      </div>
    </Drawer>
  );
}

// ── Shared pieces for the person tabs: a summary card, a form card, a simple list (same look as Leave) ──

function Summary({ items }) {
  return (
    <div className={`grid gap-3 ${items.length > 1 ? 'sm:grid-cols-2' : ''}`}>
      {items.map((x) => (
        <div key={x.label} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <div className="text-sm text-white/60">{x.label}</div>
          <div className={`mt-0.5 text-2xl font-semibold ${x.tone === 'warn' ? 'text-amber-300' : ''}`}>{x.value}</div>
          {x.sub && <div className="text-xs text-white/40 mt-1">{x.sub}</div>}
        </div>
      ))}
    </div>
  );
}

function FormCard({ title, onSubmit, submit, disabled, extra, children }) {
  return (
    <form onSubmit={onSubmit} className="rounded-xl border border-white/10 p-4 space-y-3">
      {title && <h3 className="font-semibold">{title}</h3>}
      {children}
      <div className="flex flex-wrap justify-end gap-2">{extra}<Button type="submit" disabled={disabled}>{submit}</Button></div>
    </form>
  );
}

function List({ title, rows, empty, render }) {
  return (
    <div>
      <h3 className="font-semibold mb-2">{title}</h3>
      {rows.length === 0
        ? <p className="text-sm text-white/50">{empty}</p>
        : <ul className="divide-y divide-white/10 rounded-xl border border-white/10">{rows.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">{render(r)}</li>)}</ul>}
    </div>
  );
}

const STATUS_NAME = { active: 'Working', notice: 'On notice', left: 'Left' };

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
  const current = p.compensations?.[0];
  return (
    <div className="space-y-5">
      <Summary items={[
        { label: 'Status', value: STATUS_NAME[p.status] || p.status, sub: p.leftOn ? `Last day ${day(p.leftOn)}` : `Joined ${day(p.joinedOn)}`, tone: p.status === 'active' ? undefined : 'warn' },
        { label: 'Roles', value: <span className="text-base font-medium">{roleNames(p)}</span> },
      ]} />
      <FormCard title="Contact and role" onSubmit={save} submit="Save details" disabled={!f.roles.length}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Label>
          <Label label="Mobile"><PhoneInput value={f.phone || ''} onChange={(v) => setF({ ...f, phone: v })} /></Label>
          <Label label="Email (optional)" className="sm:col-span-2"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Label>
          <div className="sm:col-span-2 space-y-1"><p className="text-sm text-white/70">Roles</p><RolePicker value={f.roles} onChange={(roles) => setF({ ...f, roles })} /></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          <Label label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="active">Working</option><option value="notice">On notice</option><option value="left">Left</option></Select></Label>
          {f.status !== 'active'
            ? <Label label="Last day"><Input type="date" value={f.leftOn} onChange={(e) => setF({ ...f, leftOn: e.target.value })} /></Label>
            : <Label label="Payslip on WhatsApp">
                <Select value={f.sendPayslip === null || f.sendPayslip === undefined ? '' : String(f.sendPayslip)} onChange={(e) => setF({ ...f, sendPayslip: e.target.value === '' ? null : e.target.value === 'true' })}>
                  <option value="">Studio default</option><option value="true">Send</option><option value="false">Don't send</option>
                </Select>
              </Label>}
          <Label label="Notes (optional)" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Label>
        </div>
      </FormCard>
      {current && !rolesOf(p).includes('owner') && <p className="text-xs text-white/40">Fixed pay {rupees(current.fixedMonthly)} a month (see Pay).</p>}
    </div>
  );
}

function Bank({ p, onSaved, onError }) {
  const empty = { accountName: '', accountNumber: '', ifsc: '', bank: '', pan: '' };
  const [f, setF] = useState(empty);
  const [revealed, setRevealed] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const bank = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim()).map(([k, v]) => [k, k === 'ifsc' || k === 'pan' ? v.trim().toUpperCase() : v.trim()]));
    if (!Object.keys(bank).length) return;
    try { await api.patch(`/staff/employees/${p.id}`, { bank }); setF(empty); onSaved(); } catch (err) { onError(err); }
  };
  return (
    <div className="space-y-5">
      <Summary items={[{
        label: 'On file', value: p.bankSummary || 'Not added yet', tone: p.bankSummary ? undefined : 'warn',
        sub: revealed ? `${revealed.accountName || ''} · ${revealed.accountNumber || ''} · ${revealed.ifsc || ''}${revealed.pan ? ` · PAN ${revealed.pan}` : ''}` : 'Stored encrypted. Full details are shown only when you ask, and each view is logged.',
      }]} />
      <FormCard
        title={p.bankSummary ? 'Update bank details' : 'Add bank details'} onSubmit={save} submit="Save bank details"
        extra={p.bankOnFile && !revealed && <Button variant="secondary" onClick={() => api.get(`/staff/employees/${p.id}/bank`).then(setRevealed).catch(onError)}>Show full details</Button>}
      >
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="Account holder name"><Input value={f.accountName} onChange={(e) => setF({ ...f, accountName: e.target.value })} /></Label>
          <Label label="Account number"><Input value={f.accountNumber} onChange={(e) => setF({ ...f, accountNumber: e.target.value })} inputMode="numeric" autoComplete="off" /></Label>
          <Label label="IFSC"><Input value={f.ifsc} onChange={(e) => setF({ ...f, ifsc: e.target.value })} placeholder="e.g. HDFC0001234" /></Label>
          <Label label="Bank"><Input value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} /></Label>
          <Label label="PAN (optional)"><Input value={f.pan} onChange={(e) => setF({ ...f, pan: e.target.value })} placeholder="e.g. ABCDE1234F" /></Label>
        </div>
        {p.bankSummary && <p className="text-xs text-white/40">Only fill in what's changed; empty boxes keep what's on file.</p>}
      </FormCard>
    </div>
  );
}

function Pay({ p, onSaved, onError }) {
  const current = p.compensations[0];
  const [f, setF] = useState({ effectiveFrom: todayIndia(), fixedMonthly: current ? String(Number(current.fixedMonthly)) : '', notes: '' });
  const save = async (e) => {
    e.preventDefault();
    try { await api.post(`/staff/employees/${p.id}/pay`, { effectiveFrom: f.effectiveFrom, fixedMonthly: Number(f.fixedMonthly), ...(f.notes ? { notes: f.notes } : {}) }); onSaved(); } catch (err) { onError(err); }
  };
  if (rolesOf(p).includes('owner')) return <Summary items={[{ label: 'Pay', value: 'Not on payroll', sub: 'The studio owner is never included in payroll.' }]} />;
  return (
    <div className="space-y-5">
      <Summary items={[{ label: 'Fixed monthly pay', value: current ? rupees(current.fixedMonthly) : 'Not set', sub: current ? `Since ${day(current.effectiveFrom)}` : 'Set it below', tone: current ? undefined : 'warn' }]} />
      <FormCard title={current ? 'Change pay' : 'Set pay'} onSubmit={save} submit={current ? 'Record pay change' : 'Save pay'}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="New monthly pay ₹"><Input type="number" min="0" value={f.fixedMonthly} onChange={(e) => setF({ ...f, fixedMonthly: e.target.value })} required /></Label>
          <Label label="From"><Input type="date" value={f.effectiveFrom} onChange={(e) => setF({ ...f, effectiveFrom: e.target.value })} required /></Label>
          <Label label="Reason (optional)" className="sm:col-span-2"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. Annual raise" /></Label>
        </div>
      </FormCard>
      <List title="Pay history" rows={p.compensations} empty="No pay recorded yet." render={(r) => (
        <>
          <span className="min-w-[9rem]">From {day(r.effectiveFrom)}</span>
          <span className="font-medium tabular-nums">{rupees(r.fixedMonthly)} a month</span>
          {r.notes && <span className="text-white/50">· {r.notes}</span>}
        </>
      )} />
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
  const owed = p.advances.reduce((t, a) => t + Number(a.amount) - Number(a.recovered), 0);
  const perMonth = p.advances.filter((a) => Number(a.amount) > Number(a.recovered)).reduce((t, a) => t + Number(a.monthlyRecovery), 0);
  const months = Number(f.amount) > 0 && Number(f.monthlyRecovery) > 0 ? Math.ceil(Number(f.amount) / Number(f.monthlyRecovery)) : null;
  return (
    <div className="space-y-5">
      <Summary items={[{ label: 'Still owed', value: rupees(owed), sub: owed > 0 ? `${rupees(perMonth)} taken from each salary until repaid` : 'Nothing owed', tone: owed > 0 ? 'warn' : undefined }]} />
      <FormCard title="Give an advance" onSubmit={save} submit="Record advance">
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="Amount ₹"><Input type="number" min="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></Label>
          <Label label="Take back each month ₹" hint={months ? `Repaid in about ${months} month${months === 1 ? '' : 's'}` : undefined}><Input type="number" min="1" value={f.monthlyRecovery} onChange={(e) => setF({ ...f, monthlyRecovery: e.target.value })} required /></Label>
          <Label label="Note (optional)" className="sm:col-span-2"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Rent deposit" /></Label>
        </div>
      </FormCard>
      <List title="Advances" rows={p.advances} empty="No advances given." render={(r) => {
        const left = Number(r.amount) - Number(r.recovered);
        return (
          <>
            <span className="min-w-[9rem]">{day(r.givenOn)}</span>
            <span className="font-medium tabular-nums">{rupees(r.amount)}</span>
            <span className="text-white/50">{rupees(r.monthlyRecovery)}/month</span>
            {r.note && <span className="text-white/40">· {r.note}</span>}
            <span className="ml-auto">{left > 0 ? <Badge tone="warn">{rupees(left)} owed</Badge> : <Badge tone="ok">Repaid</Badge>}</span>
          </>
        );
      }} />
    </div>
  );
}

const DOC_KIND = { id_proof: 'ID proof', contract: 'Contract', offer_letter: 'Offer letter', other: 'Other' };

function Documents({ p, onSaved, onError }) {
  const [kind, setKind] = useState('id_proof');
  const [name, setName] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState(null);
  const [key, setKey] = useState(0);
  const upload = async (e) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const q = new URLSearchParams({ kind, name: name || file.name, ...(expiresOn ? { expiresOn } : {}) });
    try {
      const res = await fetch(`${API_BASE_URL}/staff/employees/${p.id}/documents?${q}`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Upload failed');
      setFile(null); setName(''); setExpiresOn(''); setKey((k) => k + 1);
      onSaved();
    } catch (err) { onError(err); }
  };
  const soon = p.documents.filter((d) => d.expiresOn && new Date(d.expiresOn) < new Date(Date.now() + 30 * 86400000));
  return (
    <div className="space-y-5">
      <Summary items={[{ label: 'Documents', value: p.documents.length, sub: soon.length ? `${soon.length} expiring within 30 days` : 'ID proof, contract, offer letter…', tone: soon.length ? 'warn' : undefined }]} />
      <FormCard title="Upload a document" onSubmit={upload} submit="Upload" disabled={!file}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="Type"><Select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(DOC_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Label>
          <Label label="Name (optional)"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aadhaar" /></Label>
          <Label label="Expires (optional)"><Input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} /></Label>
          <Label label="File (PDF or photo)"><Input key={key} type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Label>
        </div>
      </FormCard>
      <List title="On file" rows={p.documents} empty="No documents yet." render={(r) => (
        <>
          <span className="font-medium">{r.name}</span>
          <span className="text-white/50">{DOC_KIND[r.kind] || r.kind}</span>
          {r.expiresOn && <span className={new Date(r.expiresOn) < new Date(Date.now() + 30 * 86400000) ? 'text-amber-300' : 'text-white/40'}>· expires {day(r.expiresOn)}</span>}
          <button type="button" className="ml-auto text-xs underline text-white/60 hover:text-white" onClick={() => openSignedLink(`/staff/documents/${r.id}/link`).catch(onError)}>open</button>
        </>
      )} />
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
        <p className="text-sm text-white/60">A draft is made automatically on the payroll day each month. Open it to check it, change anyone's net pay, then approve.</p>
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
        {open && <Run id={open} onChanged={load} onClose={() => setOpen(null)} />}
      </div>
    </Panel>
  );
}

const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** One month's payroll in a drawer: the breakdown per person, net pay editable while it's a draft. */
function Run({ id, onChanged, onClose }) {
  const [run, setRun] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => api.get(`/staff/payroll/runs/${id}`).then(setRun).catch(setError), [id]);
  useEffect(() => { setRun(null); load(); }, [load]);
  const isDraft = run?.status === 'draft';
  const update = (slipId, patch) => { setError(null); return api.patch(`/staff/payroll/payslips/${slipId}`, patch).then(() => { load(); onChanged(); }).catch(setError); };
  const act = async (path) => {
    if (path === 'approve' && !window.confirm(`Approve ${monthLabel(run.month)} payroll? It's locked after this: salary expenses are recorded and payslips sent to people with WhatsApp ticked.`)) return;
    setBusy(path); setError(null);
    try { await api.post(`/staff/payroll/runs/${id}/${path}`); await load(); onChanged(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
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
  const total = run ? run.payslips.reduce((s, p) => s + Number(p.netPay), 0) : 0;
  const adjustment = (r) => Number(r.bonus) - Number(r.otherDeduction);

  return (
    <Drawer title={run ? `Payroll · ${monthLabel(run.month)}` : 'Payroll'} onClose={onClose} width="max-w-6xl">
      {!run ? <ErrorBox error={error} /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Badge tone={RUN_TONE[run.status]}>{run.status}</Badge>
              <span className="text-lg font-semibold tabular-nums">{rupees(total)} to pay</span>
              <span className="text-sm text-white/50">{run.payslips.length} {run.payslips.length === 1 ? 'person' : 'people'}</span>
            </div>
            <div className="flex gap-2">
              {isDraft && <Button variant="success" busy={busy === 'approve'} onClick={() => act('approve')}>Approve payroll</Button>}
              {!isDraft && <Button variant="secondary" onClick={bankFile}>Bank transfer file</Button>}
              {run.status === 'approved' && <Button variant="secondary" busy={busy === 'paid'} onClick={() => act('paid')}>Mark as paid</Button>}
            </div>
          </div>
          <ErrorBox error={error} />
          <DataTable rows={run.payslips} columns={[
            { key: 'name', label: 'Name', render: (r) => r.employee.name },
            { key: 'days', label: 'Days', right: true, render: (r) => `${r.daysEmployed}/${r.daysInMonth}` },
            { key: 'fixed', label: 'Fixed', right: true, render: (r) => rupees(r.fixed) },
            ...(run.payslips.some((r) => Number(r.commission)) ? [{ key: 'comm', label: 'Commission', right: true, render: (r) => (Number(r.commission) ? rupees(r.commission) : '') }] : []),
            { key: 'leave', label: 'Unpaid leave', right: true, render: (r) => (Number(r.unpaidLeaveCut) ? `−${rupees(r.unpaidLeaveCut)}` : '') },
            { key: 'adv', label: 'Advance repaid', right: true, render: (r) => (Number(r.advanceRecovery) ? `−${rupees(r.advanceRecovery)}` : '') },
            { key: 'adj', label: 'Adjustment', right: true, render: (r) => { const a = adjustment(r); return a ? <span className={a > 0 ? 'text-emerald-300' : 'text-amber-200'}>{a > 0 ? '+' : '−'}{rupees(Math.abs(a))}</span> : ''; } },
            { key: 'net', label: 'Net pay', right: true, render: (r) => (isDraft
              ? <NetPayInput key={`${r.id}-${r.netPay}`} value={Number(r.netPay)} name={r.employee.name} onSave={(v) => update(r.id, { netPay: v })} />
              : <strong>{rupees(r.netPay)}</strong>) },
            { key: 'note', label: 'Note on payslip', render: (r) => (isDraft
              ? <Input key={`${r.id}-note-${r.note ?? ''}`} className="!w-36" maxLength={300} defaultValue={r.note || ''} placeholder="Optional" aria-label={`Note for ${r.employee.name}`}
                  onBlur={(e) => e.target.value.trim() !== (r.note || '') && update(r.id, { note: e.target.value.trim() })} />
              : <span className="text-sm text-white/70">{r.note}</span>) },
            { key: 'send', label: 'WhatsApp', render: (r) => (isDraft ? <input type="checkbox" aria-label={`Send payslip to ${r.employee.name}`} checked={r.sendPayslip} onChange={(e) => update(r.id, { sendPayslip: e.target.checked })} /> : r.sendPayslip ? (r.sentAt ? 'Sent' : 'Yes') : 'No') },
            { key: 'pdf', label: '', render: (r) => <button type="button" className="text-sm underline text-white/70 hover:text-white whitespace-nowrap" onClick={() => openSignedLink(`/staff/payroll/payslips/${r.id}/pdf-link`).catch(setError)}>Payslip</button> },
          ]} />
          {isDraft && (
            <p className="text-xs text-white/50">
              Change a net pay and press Enter (or click away): more than the calculated pay is added as a bonus, less as a deduction, and both show on the payslip.
              Recalculating the draft keeps them. Approving records advance repayments and salary expenses and sends payslips to people with WhatsApp ticked; approved payroll can't be changed.
            </p>
          )}
        </div>
      )}
    </Drawer>
  );
}

/** Net pay typed in; saved on Enter or when leaving the box. */
function NetPayInput({ value, name, onSave }) {
  const [v, setV] = useState(String(value));
  const commit = () => { const n = Number(v); if (v !== '' && Number.isFinite(n) && n >= 0 && Math.abs(n - value) > 0.009) onSave(n); else setV(String(value)); };
  return (
    <Input className="!w-28 text-right font-semibold tabular-nums" type="number" min="0" step="1" value={v} aria-label={`Net pay for ${name}`}
      onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setV(String(value)); } }} />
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
        draftDay: Number(s.draftDay),
        payDay: Number(s.payDay),
        // The studio makes no statutory deductions (PF, ESI, professional tax, TDS): keep them all off.
        deductions: s.deductions.map((d) => ({ ...d, enabled: false, value: Number(d.value), cap: d.cap === '' || d.cap == null ? null : Number(d.cap) })),
      });
      setSaved(true);
    } catch (e) { setError(e); }
  };
  return (
    <Panel title="Payroll settings">
      <div className="space-y-3">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. Recalculate any draft to apply.</Notice>}
        <div className="grid sm:grid-cols-2 gap-4 max-w-2xl items-start">
          <Label label="Prepare the draft on day" hint="Of the payroll month">
            <Input className="!w-28" type="number" min="1" max="28" value={s.draftDay} onChange={(e) => setS({ ...s, draftDay: e.target.value })} />
          </Label>
          <Label label="Salaries paid on day" hint="Of the next month; the salary expense is dated then (November's on 1 December)">
            <Input className="!w-28" type="number" min="1" max="28" value={s.payDay ?? 1} onChange={(e) => setS({ ...s, payDay: e.target.value })} />
          </Label>
        </div>
        <p className="text-sm text-white/50">Payslips on WhatsApp: Settings → WhatsApp messages.</p>
        <Button onClick={save}>Save payroll settings</Button>
      </div>
    </Panel>
  );
}
