import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, todayIndia } from '../api';
import { Badge, Button, DataTable, Drawer, ErrorBox, Input, Notice, Panel, Select, Stat, Textarea } from '../components/ui';
import PhoneInput from '../components/PhoneInput';
import { Card, HOURS, Row, Toggle } from './StudioSettingsTab';

const SERVICES = [['tattoo', 'Tattoo'], ['piercing', 'Piercing'], ['pmu', 'PMU']];
const DEFAULT_TIERS = [['ink', 'Ink'], ['gold', 'Gold'], ['black', 'Black']];
const VISITED = [['', 'Any time'], [3, 'Last 3 months'], [6, 'Last 6 months'], [12, 'Last 12 months'], [24, 'Last 2 years']];
const FOOTER = 'Reply STOP to stop offers';
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const hourLabel = (h) => HOURS.find(([v]) => v === Number(h))?.[1] ?? '';
const dayLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const FOLLOW_DAYS = [1, 2, 3, 4, 5, 7, 10, 14, 21, 30];

/** Approval of a follow-up's wording, only when it needs attention. */
function stepStatus(st) {
  if (st.templateStatus === 'pending' || (st.id && st.templateStatus === 'draft')) return <p className="text-xs text-amber-200">Waiting for WhatsApp to approve this wording.</p>;
  if (st.templateStatus === 'rejected') return <p className="text-xs text-rose-200">WhatsApp didn't approve this wording{st.templateNote ? `: ${st.templateNote}` : ''}. Change it and save.</p>;
  return null;
}

/** Follow-up messages: each its own wording, some days after the client's first message. */
function FollowUps({ steps, onChange }) {
  const set = (i, patch) => onChange(steps.map((st, j) => (j === i ? { ...st, ...patch } : st)));
  const add = () => {
    const last = steps.length ? Math.max(...steps.map((st) => Number(st.daysAfter))) : 0;
    const daysAfter = FOLLOW_DAYS.find((d) => d >= last + 3) ?? 30;
    onChange([...steps, { daysAfter, message: 'Hi {name}, just a reminder: ' }]);
  };
  return (
    <Card title="Follow-up messages" hint="Go only to clients who haven't booked or come in since the first message.">
      {steps.map((st, i) => (
        <div key={st.id ?? `new-${i}`} className="px-4 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm">
              Send
              <Select className="!w-24 !py-1.5" value={st.daysAfter} onChange={(e) => set(i, { daysAfter: Number(e.target.value) })} aria-label="Days after the first message">
                {FOLLOW_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
              day{Number(st.daysAfter) === 1 ? '' : 's'} after the first message
            </span>
            <button type="button" className="text-sm underline text-white/60 hover:text-white" onClick={() => onChange(steps.filter((_, j) => j !== i))}>Remove</button>
          </div>
          <Textarea rows={2} value={st.message} maxLength={900} onChange={(e) => set(i, { message: e.target.value })} aria-label={`Follow-up ${i + 1} message`} />
          {stepStatus(st)}
        </div>
      ))}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <span className="text-xs text-white/45">{steps.length ? 'The WhatsApp number line and STOP note are added like the first message.' : 'No follow-ups: clients get the first message only.'}</span>
        {steps.length < 3 && <Button variant="secondary" onClick={add}>+ Add a follow-up</Button>}
      </div>
    </Card>
  );
}

const NEW = {
  birthday: { kind: 'birthday', name: 'Birthday', message: 'Happy birthday {name} from all of us at Ink Atelier! Enjoy 15% off any visit in your birthday month.', daysBefore: 0, sendHour: 10, categories: [], tiers: [], visitedWithinMonths: null, skipBooked: false, steps: [] },
  date: { kind: 'date', name: '', message: 'Hi {name}, ', sendOn: '', sendHour: 11, categories: [], tiers: [], visitedWithinMonths: null, skipBooked: true, steps: [] },
};

/** When a promotion goes out, in words. */
function whenText(p) {
  if (p.kind === 'birthday') return `${Number(p.daysBefore) === 0 ? 'On each birthday' : `${p.daysBefore} day${Number(p.daysBefore) === 1 ? '' : 's'} before each birthday`}, ${hourLabel(p.sendHour)}`;
  return p.sendOn ? `${dayLabel(p.sendOn)}, ${hourLabel(p.sendHour)}` : 'No day chosen';
}

/** Where the promotion stands: WhatsApp approval first, then on / off / sent. */
function StatusBadge({ p }) {
  if (p.launchedAt) return <Badge tone="ok">Sent to {p.launchedCount ?? 0}</Badge>;
  if (p.templateStatus === 'rejected') return <Badge tone="danger">Not approved</Badge>;
  if (p.templateStatus === 'pending' || p.templateStatus === 'draft') return <Badge tone="warn">Waiting for WhatsApp</Badge>;
  return p.enabled ? <Badge tone="ok">On</Badge> : <Badge>Off</Badge>;
}

/** The message as the client will see it on WhatsApp. */
function Preview({ message }) {
  const text = (message || '').trim().replace('{name}', 'Asha');
  return (
    <div className="rounded-xl bg-[#0b141a] p-3">
      <div className="max-w-sm rounded-lg rounded-tl-none bg-[#202c33] px-3 py-2 text-sm text-white/90 whitespace-pre-wrap">
        {text || <span className="text-white/40">Your message</span>}
        {'\n\n'}To book, message us on WhatsApp at <span className="text-sky-300">wa.me/your-number</span>.
        <div className="mt-1 text-xs text-white/45">{FOOTER}</div>
      </div>
    </div>
  );
}

function Checks({ options, value, onChange, disabled }) {
  const toggle = (k) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([k, label]) => (
        <button key={k} type="button" disabled={disabled} onClick={() => toggle(k)} aria-pressed={value.includes(k)}
          className={`px-3 py-1.5 rounded-lg text-sm border ${value.includes(k) ? 'bg-white text-black border-white' : 'border-white/20 text-white/70 hover:bg-white/10'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Live count of clients the promotion would reach with the current choices. */
function useAudience(form) {
  const [count, setCount] = useState(null);
  const key = JSON.stringify([form.kind, form.daysBefore, form.categories, form.tiers, form.visitedWithinMonths, form.skipBooked]);
  useEffect(() => {
    const t = setTimeout(() => {
      api.post('/promotions/audience', {
        kind: form.kind, categories: form.categories, tiers: form.tiers, skipBooked: !!form.skipBooked,
        visitedWithinMonths: form.visitedWithinMonths ? Number(form.visitedWithinMonths) : null,
        ...(form.kind === 'birthday' ? { daysBefore: Number(form.daysBefore) } : {}),
      }).then(setCount).catch(() => setCount(null));
    }, 300);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return count;
}

function Editor({ id, kind, tiers, onClose, onSaved }) {
  const [form, setForm] = useState(id ? null : NEW[kind]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const box = useRef(null);
  const load = useCallback(() => { if (id) api.get(`/promotions/${id}`).then(setForm).catch(setError); }, [id]);
  useEffect(load, [load]);
  const count = useAudience(form || NEW.date);
  if (!form) return <Drawer title="Loading…" onClose={onClose}><ErrorBox error={error} /></Drawer>;

  const set = (patch) => { setNotice(null); setForm({ ...form, ...patch }); };
  const sent = !!form.launchedAt;
  const insertName = () => {
    const el = box.current;
    if (!el || form.message.includes('{name}')) return;
    const at = el.selectionStart ?? form.message.length;
    set({ message: `${form.message.slice(0, at)}{name}${form.message.slice(at)}` });
  };
  const steps = () => (form.steps || []).map((st) => ({ ...(st.id ? { id: st.id } : {}), daysAfter: Number(st.daysAfter), message: st.message }));
  const body = () => (sent ? { steps: steps() } : {
    steps: steps(),
    name: form.name, message: form.message, sendHour: Number(form.sendHour), categories: form.categories, tiers: form.tiers,
    visitedWithinMonths: form.visitedWithinMonths ? Number(form.visitedWithinMonths) : null, skipBooked: !!form.skipBooked,
    ...(form.kind === 'birthday' ? { daysBefore: Number(form.daysBefore) } : { sendOn: form.sendOn || null }),
  });
  const run = async (fn, done) => {
    setBusy(true); setError(null); setNotice(null);
    try { const r = await fn(); if (done) done(r); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const saved = id
        ? await api.put(`/promotions/${id}`, { ...body(), enabled: !!form.enabled })
        : await api.post('/promotions', { kind: form.kind, ...body() });
      onSaved(saved.id);
      return saved;
    }, (saved) => { setForm(saved); setNotice(saved.templateVersion > (form.templateVersion || 1) ? 'Saved. The new wording goes to WhatsApp for approval.' : 'Saved.'); });
  };

  const status = {
    approved: ['ok', 'Approved by WhatsApp'],
    test: ['info', 'Test mode: WhatsApp isn\'t connected yet, so messages are recorded but not sent.'],
    pending: ['warn', 'Waiting for WhatsApp to approve this wording (usually minutes, at most a day).'],
    draft: ['warn', 'Goes to WhatsApp for approval when saved.'],
    rejected: ['danger', `WhatsApp didn't approve this wording${form.templateNote ? `: ${form.templateNote}` : '.'} Change the message and save, or send it again.`],
  }[form.templateStatus || 'draft'];

  return (
    <Drawer title={id ? form.name : form.kind === 'birthday' ? 'New birthday promotion' : 'New promotion'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {sent && <Notice>Sent on {new Date(form.launchedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} to {form.launchedCount ?? 0} clients. You can still add follow-ups; to send it again, duplicate it.</Notice>}

        {id && form.results && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Sent" value={form.results.sent} />
            <Stat label="Waiting to send" value={form.results.waiting} />
            <Stat label="Came in within 30 days" value={form.results.cameIn} />
            <Stat label="They spent" value={rupees(form.results.revenue)} />
          </div>
        )}

        <Card title="Message">
          <Row label="Name" hint="Only you see this">
            <Input className="!w-48 !py-1.5" value={form.name} maxLength={80} disabled={sent} required onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Diwali 2026" />
          </Row>
          <div className="px-4 py-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">What clients get</span>
              {!sent && <button type="button" className="text-sm underline text-white/60 hover:text-white disabled:opacity-40" disabled={form.message.includes('{name}')} onClick={insertName}>Insert client's first name</button>}
            </div>
            <Textarea ref={box} rows={4} value={form.message} maxLength={900} disabled={sent} onChange={(e) => set({ message: e.target.value })} />
            <p className="text-xs text-white/45">{'{name}'} becomes the client's first name. The line with your WhatsApp number and "{FOOTER}" are added for you.</p>
            <Preview message={form.message} />
            {status && <p className={`text-sm ${status[0] === 'danger' ? 'text-rose-200' : status[0] === 'warn' ? 'text-amber-200' : status[0] === 'ok' ? 'text-emerald-200' : 'text-sky-200'}`}>{status[1]}</p>}
            {id && form.templateStatus === 'rejected' && <Button variant="secondary" busy={busy} onClick={() => run(() => api.post(`/promotions/${id}/resubmit`), setForm)}>Send to WhatsApp again</Button>}
          </div>
        </Card>

        <Card title="When">
          {form.kind === 'birthday' ? (
            <Row label="Send it" hint="Checked every day">
              <Select className="!w-48 !py-1.5" value={form.daysBefore} onChange={(e) => set({ daysBefore: e.target.value })}>
                <option value={0}>On the birthday</option>
                {[1, 2, 3, 5, 7, 10, 14, 21, 30].map((d) => <option key={d} value={d}>{d} day{d === 1 ? '' : 's'} before</option>)}
              </Select>
            </Row>
          ) : (
            <Row label="Day">
              <Input type="date" className="!w-48 !py-1.5" min={todayIndia()} value={form.sendOn || ''} disabled={sent} onChange={(e) => set({ sendOn: e.target.value })} />
            </Row>
          )}
          <Row label="Time" hint="Quiet hours from WhatsApp settings still apply">
            <Select className="!w-48 !py-1.5" value={form.sendHour} disabled={sent} onChange={(e) => set({ sendHour: e.target.value })}>
              {HOURS.map(([h, l]) => <option key={h} value={h}>{l}</option>)}
            </Select>
          </Row>
        </Card>

        <FollowUps steps={form.steps || []} onChange={(v) => set({ steps: v })} />

        <Card title="Who gets it" hint="Only clients who agreed to WhatsApp offers. Nothing selected means everyone.">
          <Row label="Had these services"><Checks options={SERVICES} value={form.categories} disabled={sent} onChange={(v) => set({ categories: v })} /></Row>
          <Row label="Loyalty tier"><Checks options={tiers} value={form.tiers} disabled={sent} onChange={(v) => set({ tiers: v })} /></Row>
          <Row label="Last visit">
            <Select className="!w-48 !py-1.5" value={form.visitedWithinMonths ?? ''} disabled={sent} onChange={(e) => set({ visitedWithinMonths: e.target.value || null })}>
              {VISITED.map(([v, l]) => <option key={l} value={v}>{l}</option>)}
            </Select>
          </Row>
          <Row label="Leave out clients with an appointment booked"><Toggle label="Leave out booked clients" checked={!!form.skipBooked} onChange={(v) => !sent && set({ skipBooked: v })} /></Row>
          <div className="px-4 py-3 text-sm text-white/70">
            {count == null ? 'Counting…' : form.kind === 'birthday'
              ? <><b className="text-white">{count.count}</b> clients match and have a birthday saved; <b className="text-white">{count.next30Days}</b> of them have one in the next 30 days.</>
              : <>Goes to <b className="text-white">{count.count}</b> clients{sent ? ' today' : ' as of now'}.</>}
          </div>
        </Card>

        {id && (
          <Card title="Switch on">
            <Row label={sent ? 'Send the follow-ups' : form.kind === 'birthday' ? 'Send birthday messages' : 'Send on the day'} hint={form.templateStatus === 'pending' ? 'It starts once WhatsApp approves the wording' : undefined}>
              <Toggle label="On" checked={!!form.enabled} onChange={(v) => set({ enabled: v })} />
            </Row>
          </Card>
        )}

        {id && ['approved', 'test'].includes(form.templateStatus) && (
          <Card title="Send a test" hint="Goes to this number only, to see how it looks">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="w-64"><PhoneInput value={testPhone} onChange={setTestPhone} /></div>
              <Button variant="secondary" disabled={!testPhone} busy={busy} onClick={() => run(() => api.post(`/promotions/${id}/test`, { phone: testPhone }), (r) => setNotice(r.testMode ? 'Test recorded (test mode: nothing was sent).' : 'Test sent. Check WhatsApp.'))}>Send test</Button>
            </div>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {id && <Button variant="secondary" busy={busy} onClick={() => run(() => api.post(`/promotions/${id}/duplicate`), (r) => onSaved(r.id, true))}>Duplicate</Button>}
            {id && !sent && <Button variant="danger" busy={busy} onClick={() => window.confirm(`Delete "${form.name}"?`) && run(() => api.del(`/promotions/${id}`), () => { onSaved(null); onClose(); })}>Delete</Button>}
          </div>
          <Button type="submit" busy={busy}>{id ? 'Save' : 'Create'}</Button>
        </div>
      </form>
    </Drawer>
  );
}

/** WhatsApp promotions: birthday messages and promotions sent on a date (festivals, events). */
export default function PromotionsTab() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null); // { id } or { kind } for a new one
  const [tiers, setTiers] = useState(DEFAULT_TIERS);
  const load = useCallback(() => api.get('/promotions').then(setRows).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.get('/loyalty/settings').then((s) => s?.tiers?.length && setTiers(s.tiers.map((t) => [t.key, t.name]))).catch(() => {});
  }, []);

  const toggle = async (p, enabled) => {
    setError(null);
    try { await api.put(`/promotions/${p.id}`, { enabled }); load(); } catch (e) { setError(e); }
  };
  const saved = (id, reopen) => { load(); if (id && (reopen || !open?.id)) setOpen({ id }); };

  const columns = [
    { key: 'name', label: 'Promotion', render: (p) => <div><div className="font-medium">{p.name}</div><div className="text-xs text-white/50">{p.kind === 'birthday' ? 'Birthday' : 'On a date'}</div></div> },
    { key: 'when', label: 'When', render: whenText },
    { key: 'status', label: 'Status', render: (p) => <StatusBadge p={p} /> },
    { key: 'sent', label: 'Sent', right: true, render: (p) => p.results.sent },
    { key: 'came', label: 'Came in', right: true, render: (p) => p.results.cameIn },
    { key: 'on', label: 'On', right: true, render: (p) => (p.launchedAt ? null : (
      <span className="inline-flex" onClick={(e) => e.stopPropagation()}><Toggle label={`${p.name} on`} checked={p.enabled} onChange={(v) => toggle(p, v)} /></span>
    )) },
  ];

  return (
    <Panel title="Promotions" actions={<>
      <Button variant="secondary" onClick={() => setOpen({ kind: 'birthday' })}>+ Birthday</Button>
      <Button onClick={() => setOpen({ kind: 'date' })}>+ Promotion on a date</Button>
    </>}>
      <div className="space-y-4">
        <p className="text-sm text-white/60">Sent on WhatsApp to clients who agreed to offers; they can reply STOP at any time. WhatsApp approves each wording before it goes out and charges for every message sent.</p>
        <ErrorBox error={error} />
        {rows?.[0]?.testMode && <p className="text-sm text-sky-200">Test mode: WhatsApp isn't connected yet, so promotions are recorded but not sent.</p>}
        {!rows ? <p className="text-sm text-white/50">Loading…</p> : (
          <DataTable columns={columns} rows={rows} onRowClick={(p) => setOpen({ id: p.id })} empty="No promotions yet. Add one for the next festival." />
        )}
      </div>
      {open && <Editor key={open.id ?? open.kind} id={open.id} kind={open.kind} tiers={tiers} onClose={() => setOpen(null)} onSaved={saved} />}
    </Panel>
  );
}
