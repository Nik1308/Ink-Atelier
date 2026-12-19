import React, { useCallback, useEffect, useState } from 'react';
import { api, todayIndia } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Notice, Panel, Select, Stat } from '../components/ui';
import AdIdeas from '../components/AdIdeas';
import NewAds from '../components/NewAds';
import AdBudget from '../components/AdBudget';
import { Card, Num, Row, Toggle } from './StudioSettingsTab';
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
const SECTION_KEY = 'ia.ads.section';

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
  const [section, setSectionState] = useState(() => { try { return localStorage.getItem(SECTION_KEY) || 'performance'; } catch { return 'performance'; } });
  const setSection = (k) => { setSectionState(k); try { localStorage.setItem(SECTION_KEY, k); } catch { /* private mode */ } };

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
    const { autoApply, targetCostPerBooking, minSpendToJudge, trendResearch } = settings;
    act('save', () => api.put('/ads/settings', { autoApply, trendResearch, targetCostPerBooking: Number(targetCostPerBooking), minSpendToJudge: Number(minSpendToJudge) }), 'Saved.');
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
  // Bookings can only be traced for some ads; until any are, those columns are just zeros.
  const traced = (perf?.ads || []).some((a) => a.bookings > 0 || a.revenue > 0);
  const sections = [
    ['performance', 'Performance'], ['new', 'New ads'], ['budget', 'Budget'],
    ['suggestions', `Suggestions${recs.length ? ` (${recs.length})` : ''}`], ['ideas', 'Ideas'], ['rules', 'Rules'],
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1 rounded-xl border border-white/15 bg-black/40 p-1" aria-label="Ads sections">
          {sections.map(([k, l]) => (
            <button key={k} type="button" aria-current={section === k ? 'page' : undefined} onClick={() => setSection(k)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium ${section === k ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>{l}</button>
          ))}
        </nav>
        {perf?.readOnly && <Badge tone="info">Read only on this copy</Badge>}
        {test && <Badge tone="warn">Test mode: sample ads</Badge>}
      </div>
      {test && <p className="text-sm text-amber-100/90">No ad account is connected, so these numbers are made up to show how it works, and nothing is sent to Meta.</p>}

      {section === 'performance' && <Panel title="Performance" actions={<>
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
            <div className={`grid grid-cols-2 ${traced ? 'md:grid-cols-5' : 'md:grid-cols-4'} gap-3`}>
              <Stat label="Spent" value={whole(t.spend)} />
              <Stat label="Chats started" value={t.conversations} />
              <Stat label="Cost per chat" value={t.conversations ? whole(t.spend / t.conversations) : '–'} />
              {traced ? <><Stat label="Bookings from ads" value={t.bookings} /><Stat label="Billed to them" value={whole(t.revenue)} /></>
                : <Stat label="Running now" value={counts.active} />}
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
                ...(traced ? [
                  { key: 'bookings', label: 'Bookings', right: true },
                  { key: 'revenue', label: 'Billed', right: true, render: (a) => whole(a.revenue) },
                  { key: 'ret', label: 'Return', right: true, render: (a) => (a.spend ? `${(a.revenue / a.spend).toFixed(1)}x` : '–') },
                ] : []),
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
            Click an ad to see it, day by day, and how people watched it.{traced ? ' A booking or bill counts for an ad if the client came from that ad in the 30 days before.' : ''}
          </p>
        </div>
      </Panel>}

      {open && <AdDetail adId={open.adId} name={open.adName} from={open.from90 ? shiftDay(perf.to, -89) : perf.from} to={perf.to} onClose={() => setOpen(null)} />}

      {section === 'budget' && <AdBudget onChanged={load} />}

      {section === 'new' && <NewAds />}

      {section === 'ideas' && <AdIdeas />}

      {section === 'suggestions' && <Panel title="Suggested changes" actions={<Button variant="secondary" busy={busy === 'run'} onClick={() => act('run', () => api.post('/ads/run'), 'Reviewed.')}>Review now</Button>}>
        {notice && <div className="mb-3"><Notice>{notice}</Notice></div>}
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
      </Panel>}

      {section === 'rules' && settings && (
        <Panel title="Ads rules">
          <form onSubmit={saveSettings} className="space-y-4">
            {notice && <Notice>{notice}</Notice>}
            <Card title="Judging ads" hint="How the daily review decides what to suggest">
              <Row label="A booking is worth up to" hint="Ads that cost more per booking get flagged">
                <Num before="₹" value={settings.targetCostPerBooking} min={50} onChange={(e) => setSettings({ ...settings, targetCostPerBooking: e.target.value })} />
              </Row>
              <Row label="Judge an ad after it has spent" hint="Before this, an ad is left alone">
                <Num before="₹" value={settings.minSpendToJudge} min={200} onChange={(e) => setSettings({ ...settings, minSpendToJudge: e.target.value })} />
              </Row>
            </Card>
            <Card title="Automatic">
              <Row label="Pause ads and change budgets without asking me" hint="Within the daily and monthly limits in Budget, 20% at a time">
                <Toggle label="Automatic changes" checked={!!settings.autoApply} onChange={(v) => setSettings({ ...settings, autoApply: v })} />
              </Row>
              <Row label="Research industry trends every week" hint="New ad ideas in Ideas · about $0.40 a run">
                <Toggle label="Trend research" checked={!!settings.trendResearch} onChange={(v) => setSettings({ ...settings, trendResearch: v })} />
              </Row>
            </Card>
            <div className="flex justify-end"><Button type="submit" busy={busy === 'save'}>Save rules</Button></div>
          </form>
        </Panel>
      )}
    </div>
  );
}
