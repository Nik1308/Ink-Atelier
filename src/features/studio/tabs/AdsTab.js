import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Label, Notice, Panel, Stat } from '../components/ui';
import VideoAds from '../components/VideoAds';
import AdIdeas from '../components/AdIdeas';

const whole = (v) => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;
const KIND = {
  pause_ad: 'Pause ad',
  raise_budget: 'Raise budget',
  lower_budget: 'Lower budget',
  refresh_creative: 'New creative',
  fix_tracking: 'Fix tracking',
};
const AUTOMATIC = ['pause_ad', 'raise_budget', 'lower_budget'];

/** Meta ads judged by what they bring to the studio: bookings and takings, not clicks. Owner only. */
export default function AdsTab() {
  const [perf, setPerf] = useState(null);
  const [recs, setRecs] = useState([]);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, r, s] = await Promise.all([api.get('/ads/performance'), api.get('/ads/recommendations'), api.get('/ads/settings')]);
      setPerf(p); setRecs(r); setSettings(s); setReloadKey((k) => k + 1);
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);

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
      <Panel title={`Ads: last ${settings?.lookbackDays ?? 14} days`} actions={<Button variant="secondary" busy={busy === 'run'} onClick={() => act('run', () => api.post('/ads/run'), 'Reviewed.')}>Review now</Button>}>
        <div className="space-y-4">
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
            <DataTable
              rows={perf.ads.map((a) => ({ ...a, id: a.adId }))}
              empty="No ad spend in this period."
              columns={[
                { key: 'adName', label: 'Ad', render: (a) => <div><div className="font-medium">{a.adName}</div><div className="text-xs text-white/50">{a.adsetName}</div></div> },
                { key: 'status', label: 'Status', render: (a) => <Badge tone={a.status === 'ACTIVE' ? 'ok' : 'neutral'}>{a.status === 'ACTIVE' ? 'Running' : 'Paused'}</Badge> },
                { key: 'spend', label: 'Spent', right: true, render: (a) => whole(a.spend) },
                { key: 'conversations', label: 'Chats', right: true },
                { key: 'bookings', label: 'Bookings', right: true },
                { key: 'cpb', label: 'Per booking', right: true, render: (a) => (a.bookings ? whole(a.spend / a.bookings) : '–') },
                { key: 'revenue', label: 'Billed', right: true, render: (a) => whole(a.revenue) },
                { key: 'ret', label: 'Return', right: true, render: (a) => (a.spend ? `${(a.revenue / a.spend).toFixed(1)}x` : '–') },
              ]}
            />
          )}
          <p className="text-xs text-white/50">
            A booking or bill counts for an ad if the client came from that ad (tapped a WhatsApp ad, or opened the website from an ad link) in the 30 days before.
          </p>
        </div>
      </Panel>

      <VideoAds reloadKey={reloadKey} />

      <AdIdeas />

      <Panel title="Suggested changes">
        {recs.length === 0 ? <p className="text-sm text-white/60">Nothing to change right now.</p> : (
          <ul className="divide-y divide-white/10">
            {recs.map((r) => (
              <li key={r.id} className="py-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                <div className="text-sm space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={r.kind === 'pause_ad' || r.kind === 'lower_budget' ? 'warn' : 'info'}>{KIND[r.kind]}</Badge><span className="font-medium">{r.targetName}</span></div>
                  <p className="text-white/80">{r.reason}</p>
                  {r.proposal && <p className="text-white/60">Daily budget {whole(r.proposal.from)} → {whole(r.proposal.to)}</p>}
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
