import React, { useCallback, useEffect, useState } from 'react';
import { api, todayIndia } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Label, Notice, Panel, Select, Stat } from '../components/ui';
import AdIdeas from '../components/AdIdeas';
import NewAds from '../components/NewAds';
import AdDetail, { statusLabel } from '../components/AdDetail';

const whole = (v) => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;
const KIND = {
  pause_ad: 'Pause ad',
  raise_budget: 'Raise budget',
  lower_budget: 'Lower budget',
  refresh_creative: 'New creative',
  fix_tracking: 'Fix tracking',
  restart_ad: 'Turn back on',
};
const AUTOMATIC = ['pause_ad', 'raise_budget', 'lower_budget'];
const PAGE = 10;

const shiftDay = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
/** Date ranges to pick from; each ends yesterday (Meta's numbers are complete up to the last full day). */
const PRESETS = [
  ['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days'], ['90', 'Last 3 months'], ['month', 'This month'],
  ['last-month', 'Last month'], ['365', 'Last 12 months'], ['custom', 'Choose dates…'],
];
function presetRange(key) {
  const y = shiftDay(todayIndia(), -1);
  if (key === 'month') { const first = `${todayIndia().slice(0, 8)}01`; return { from: first > y ? y : first, to: y }; }
  if (key === 'last-month') {
    const first = `${todayIndia().slice(0, 8)}01`;
    const end = shiftDay(first, -1);
    return { from: `${end.slice(0, 8)}01`, to: end };
  }
  return { from: shiftDay(y, -(Number(key) - 1)), to: y };
}
const shortDay = (at) => new Date(at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: '2-digit' });
const longDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Meta ads judged by what they bring to the studio: bookings and takings, not clicks. Owner only. */
export default function AdsTab() {
  const [perf, setPerf] = useState(null);
  const [recs, setRecs] = useState([]);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [preset, setPreset] = useState('7');
  const [dates, setDates] = useState(() => presetRange('7'));
  const [show, setShow] = useState('all'); // all | active | paused
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null); // the ad shown in the drawer
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setError(null); setLoading(true);
    try {
      const [p, r, s] = await Promise.all([api.get(`/ads/performance?from=${dates.from}&to=${dates.to}`), api.get('/ads/recommendations'), api.get('/ads/settings')]);
      setPerf(p); setRecs(r); setSettings(s);
    } catch (e) { setError(e); } finally { setLoading(false); }
  }, [dates]);
  useEffect(() => { load(); }, [load]);
  const choosePreset = (key) => { setPreset(key); setPage(1); if (key !== 'custom') setDates(presetRange(key)); };

  const act = async (key, fn, message) => {
    setBusy(key);
    try { await fn(); setNotice(message); await load(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const saveSettings = (e) => {
    e.preventDefault();
    const { autoApply, maxDailyBudget, targetCostPerBooking, minSpendToJudge, trendResearch } = settings;
    act('save', () => api.put('/ads/settings', { autoApply, trendResearch, maxDailyBudget: Number(maxDailyBudget), targetCostPerBooking: Number(targetCostPerBooking), minSpendToJudge: Number(minSpendToJudge) }), 'Saved.');
  };

  const t = perf?.total;
  const test = perf?.mode === 'test';
  // Running ads first, then by spend; filtered and in pages of 10.
  const all = (perf?.ads || []).map((a) => ({ ...a, id: a.adId })).sort((x, y) => (y.status === 'ACTIVE') - (x.status === 'ACTIVE') || y.spend - x.spend);
  const counts = { all: all.length, active: all.filter((a) => a.status === 'ACTIVE').length };
  counts.paused = counts.all - counts.active;
  const shown = all.filter((a) => show === 'all' || (show === 'active' ? a.status === 'ACTIVE' : a.status !== 'ACTIVE'));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const rows = shown.slice((Math.min(page, pages) - 1) * PAGE, Math.min(page, pages) * PAGE);
  return (
    <div className="space-y-6">
      {perf?.readOnly && (
        <div className="rounded-xl border border-sky-300/40 bg-sky-400/10 text-sky-100 p-4 text-sm">
          <strong>Your real ads, read only.</strong> This copy shows your live ad account but never changes it: "Apply" won't pause ads or change budgets here.
        </div>
      )}
      {test && (
        <div className="rounded-xl border border-amber-300/40 bg-amber-400/10 text-amber-100 p-4 text-sm">
          <strong>Test mode, sample ads.</strong> No ad account is connected, so these numbers are made up to show how the agent works,
          and "Apply" changes nothing in Meta. Connect the account (go-live checklist) to see your real ads.
        </div>
      )}
      <Panel title="Ads" actions={<>
        <Select className="!w-44 !py-1.5" value={preset} onChange={(e) => choosePreset(e.target.value)} aria-label="Dates">
          {PRESETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        {preset === 'custom' && (
          <span className="flex items-center gap-1.5 text-sm">
            <Input type="date" className="!w-40 !py-1.5" max={dates.to} value={dates.from} onChange={(e) => { if (e.target.value) { setDates({ ...dates, from: e.target.value }); setPage(1); } }} aria-label="From" />
            <span className="text-white/50">to</span>
            <Input type="date" className="!w-40 !py-1.5" min={dates.from} max={shiftDay(todayIndia(), -1)} value={dates.to} onChange={(e) => { if (e.target.value) { setDates({ ...dates, to: e.target.value }); setPage(1); } }} aria-label="To" />
          </span>
        )}
        <Button variant="secondary" busy={busy === 'run'} onClick={() => act('run', () => api.post('/ads/run'), 'Reviewed.')}>Review now</Button>
      </>}>
        <div className="space-y-4">
          <p className="text-sm text-white/55">
            {longDay(dates.from)} – {longDay(dates.to)}
            {loading && ' · getting these dates from Meta… (the first time for older dates can take up to a minute)'}
          </p>
          <ErrorBox error={error} />
          {notice && <Notice>{notice}</Notice>}
          {t && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Stat label="Spent" value={whole(t.spend)} />
              <Stat label="Chats started" value={t.conversations} />
              <Stat label="Bookings from ads" value={t.bookings} />
              <Stat label="Billed to those clients" value={whole(t.revenue)} />
              <Stat label="Return per ₹1 spent" value={t.spend ? `₹${(t.revenue / t.spend).toFixed(1)}` : '–'} />
            </div>
          )}
          {perf && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
              {[['all', 'All'], ['active', 'Running'], ['paused', 'Not running']].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={show === k} onClick={() => { setShow(k); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-sm border ${show === k ? 'bg-white text-black border-white' : 'border-white/20 text-white/70 hover:bg-white/10'}`}>{l} ({counts[k]})</button>
              ))}
            </div>
          )}
          {perf && (
            <DataTable
              rows={rows}
              onRowClick={(a) => setOpen(a)}
              empty={show === 'all' ? 'No ad spend in these dates.' : `No ${show === 'active' ? 'running' : 'stopped'} ads with spend in these dates.`}
              columns={[
                { key: 'adName', label: 'Ad', render: (a) => <div><div className="font-medium">{a.adName}</div><div className="text-xs text-white/50">{a.adsetName}</div></div> },
                { key: 'started', label: 'Started', render: (a) => (a.startedAt ? <span className="whitespace-nowrap">{shortDay(a.startedAt)}</span> : '–') },
                { key: 'status', label: 'Status', render: (a) => <Badge tone={a.status === 'ACTIVE' ? 'ok' : 'neutral'}>{statusLabel(a.status)}</Badge> },
                { key: 'spend', label: 'Spent', right: true, render: (a) => whole(a.spend) },
                { key: 'conversations', label: 'Chats', right: true },
                { key: 'cpc', label: 'Per chat', right: true, render: (a) => (a.conversations ? whole(a.spend / a.conversations) : '–') },
                { key: 'bookings', label: 'Bookings', right: true },
                { key: 'cpb', label: 'Per booking', right: true, render: (a) => (a.bookings ? whole(a.spend / a.bookings) : '–') },
                { key: 'revenue', label: 'Billed', right: true, render: (a) => whole(a.revenue) },
                { key: 'ret', label: 'Return', right: true, render: (a) => (a.spend ? `${(a.revenue / a.spend).toFixed(1)}x` : '–') },
              ]}
            />
          )}
          {shown.length > PAGE && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</Button>
              <span className="text-white/60">Page {Math.min(page, pages)} of {pages}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</Button>
            </div>
          )}
          <p className="text-xs text-white/50">
            A booking or bill counts for an ad if the client came from that ad (tapped a WhatsApp ad, or opened the website from an ad link) in the 30 days before.
          </p>
        </div>
      </Panel>

      {open && <AdDetail adId={open.adId} name={open.adName} from={open.from90 ? shiftDay(perf.to, -89) : perf.from} to={perf.to} onClose={() => setOpen(null)} />}

      <NewAds />

      <AdIdeas />

      <Panel title="Suggested changes">
        {recs.length === 0 ? <p className="text-sm text-white/60">Nothing to change right now.</p> : (
          <ul className="divide-y divide-white/10">
            {recs.map((r) => (
              <li key={r.id} className="py-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                <div className="text-sm space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={r.kind === 'pause_ad' || r.kind === 'lower_budget' ? 'warn' : r.kind === 'restart_ad' ? 'ok' : 'info'}>{KIND[r.kind]}</Badge><span className="font-medium">{r.targetName}</span></div>
                  <p className="text-white/80">{r.reason}</p>
                  {r.proposal && <p className="text-white/60">Daily budget {whole(r.proposal.from)} → {whole(r.proposal.to)}</p>}
                  {r.kind === 'restart_ad' && <p className="text-white/50 text-xs">Turn it on in Meta Ads Manager, then mark it done here. <button type="button" className="underline hover:text-white" onClick={() => setOpen({ adId: r.targetId, adName: r.targetName, from90: true })}>See the ad</button></p>}
                </div>
                <div className="flex gap-2">
                  {AUTOMATIC.includes(r.kind)
                    ? <Button busy={busy === r.id} onClick={() => act(r.id, () => api.post(`/ads/recommendations/${r.id}/apply`), test ? 'Recorded (test mode: nothing sent to Meta).' : 'Done in Meta.')}>Apply</Button>
                    : <Button variant="secondary" disabled={busy === r.id} onClick={() => act(r.id, () => api.post(`/ads/recommendations/${r.id}/done`), 'Marked done.')}>Done</Button>}
                  <Button variant="secondary" disabled={busy === r.id} onClick={() => act(r.id, () => api.post(`/ads/recommendations/${r.id}/dismiss`), 'Dismissed.')}>Dismiss</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {settings && (
        <Panel title="Ads rules">
          <form onSubmit={saveSettings} className="space-y-3">
            <div className="flex flex-wrap gap-4">
              <Label label="Most I'll spend per day (all ads)"><Input className="!w-32" type="number" min="100" value={settings.maxDailyBudget} onChange={(e) => setSettings({ ...settings, maxDailyBudget: e.target.value })} /></Label>
              <Label label="A booking is worth up to"><Input className="!w-32" type="number" min="50" value={settings.targetCostPerBooking} onChange={(e) => setSettings({ ...settings, targetCostPerBooking: e.target.value })} /></Label>
              <Label label="Judge an ad after spending"><Input className="!w-32" type="number" min="200" value={settings.minSpendToJudge} onChange={(e) => setSettings({ ...settings, minSpendToJudge: e.target.value })} /></Label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.autoApply} onChange={(e) => setSettings({ ...settings, autoApply: e.target.checked })} /> Pause ads and change budgets without asking me (still within the daily limit, 20% at a time)</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.trendResearch} onChange={(e) => setSettings({ ...settings, trendResearch: e.target.checked })} /> Research industry trends every week for new ad ideas (about $0.40 a run)</label>
            <Button type="submit" busy={busy === 'save'}>Save</Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
