import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Notice, Panel } from './ui';
import { Card, Num, Row } from '../tabs/StudioSettingsTab';

const rupees = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const PAGE = 10;
const monthName = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** The month's ad money and every ad set's daily budget, changeable here within the daily and monthly limits. */
export default function AdBudget({ onChanged }) {
  const [b, setB] = useState(null);
  const [limits, setLimits] = useState(null);
  const [edit, setEdit] = useState({}); // ad set id -> new daily budget (text)
  const [show, setShow] = useState('running');
  const [page, setPage] = useState(1);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => api.get('/ads/budget').then((x) => { setB(x); setLimits({ monthlyBudget: x.monthlyBudget ?? '', maxDailyBudget: x.maxDailyBudget }); }).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  if (!b || !limits) return <Panel title="Budget"><ErrorBox error={error} />{!error && <p className="text-sm text-white/50">Loading…</p>}</Panel>;

  const run = async (key, fn, message) => {
    setBusy(key); setError(null); setNotice(null);
    try { const r = await fn(); if (r?.adsets) { setB(r); setLimits({ monthlyBudget: r.monthlyBudget ?? '', maxDailyBudget: r.maxDailyBudget }); } else await load(); setNotice(message); onChanged?.(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const saveLimits = (e) => {
    e.preventDefault();
    run('limits', async () => {
      await api.put('/ads/settings', { monthlyBudget: limits.monthlyBudget === '' ? null : Number(limits.monthlyBudget), maxDailyBudget: Number(limits.maxDailyBudget) });
      return api.get('/ads/budget');
    }, 'Saved.');
  };
  const saveRow = (r) => run(r.id, () => api.put(`/ads/budget/adsets/${r.id}`, { dailyBudget: Number(edit[r.id]) }), `${r.name}: daily budget is now ${rupees(edit[r.id])}.`).then(() => setEdit((x) => { const y = { ...x }; delete y[r.id]; return y; }));

  const pct = b.monthlyBudget ? Math.min(100, (b.spent / b.monthlyBudget) * 100) : 0;
  const over = b.monthlyBudget != null && b.projected > b.monthlyBudget;
  const rows = b.adsets.filter((r) => show === 'all' || r.status === 'ACTIVE').map((r) => ({ ...r, id: r.id }));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice((Math.min(page, pages) - 1) * PAGE, Math.min(page, pages) * PAGE);
  const locked = b.readOnly;

  return (
    <Panel title="Budget">
      <div className="space-y-5">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span><span className="font-semibold text-lg">{rupees(b.spent)}</span> spent in {monthName(b.month)}{b.monthlyBudget ? <> of {rupees(b.monthlyBudget)} · <span className={b.left < 0 ? 'text-rose-200' : ''}>{rupees(b.left)} left</span></> : ''}</span>
            <span className="text-white/60">{b.daysLeft} day{b.daysLeft === 1 ? '' : 's'} left in the month</span>
          </div>
          {b.monthlyBudget ? (
            <div className="h-2.5 rounded bg-white/5" role="img" aria-label={`${Math.round(pct)}% of the monthly budget spent`}>
              <div className={`h-2.5 rounded ${pct >= 100 ? 'bg-rose-400' : 'bg-sky-500'}`} style={{ width: `${Math.max(1, pct)}%` }} />
            </div>
          ) : null}
          <p className={`text-sm ${over ? 'text-amber-200' : 'text-white/60'}`}>
            Running ad sets spend {rupees(b.runRate)} a day. At that rate the month ends at about {rupees(b.projected)}
            {b.monthlyBudget != null ? (over ? `, ${rupees(b.projected - b.monthlyBudget)} over the monthly budget. Lower some budgets below.` : ', within the monthly budget.') : '.'}
          </p>
        </div>

        <form onSubmit={saveLimits}>
          <Card title="Limits" hint="Budget changes here, new ads and the review's suggestions all stay within both" right={<Button type="submit" variant="secondary" busy={busy === 'limits'}>Save limits</Button>}>
            <Row label="Monthly budget" hint="Empty: no monthly limit">
              <Num before="₹" min={1000} value={limits.monthlyBudget} placeholder="No limit" onChange={(e) => setLimits({ ...limits, monthlyBudget: e.target.value })} />
            </Row>
            <Row label="Most per day, all ads together">
              <Num before="₹" min={100} value={limits.maxDailyBudget} onChange={(e) => setLimits({ ...limits, maxDailyBudget: e.target.value })} />
            </Row>
          </Card>
        </form>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Ad set budgets</h3>
            <div className="flex gap-2" role="group" aria-label="Show">
              {[['running', `Running (${b.adsets.filter((r) => r.status === 'ACTIVE').length})`], ['all', `All (${b.adsets.length})`]].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={show === k} onClick={() => { setShow(k); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-sm border ${show === k ? 'bg-white text-black border-white' : 'border-white/20 text-white/70 hover:bg-white/10'}`}>{l}</button>
              ))}
            </div>
          </div>
          {locked && <p className="text-sm text-sky-200">This copy shows your real budgets but can't change them.</p>}
          <DataTable rows={shown} empty={show === 'running' ? 'No ad sets running.' : 'No ad sets.'}
            columns={[
              { key: 'name', label: 'Ad set', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-white/50">{r.campaignName}</div></div> },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'ACTIVE' ? 'ok' : 'neutral'}>{r.status === 'ACTIVE' ? 'Running' : 'Paused'}</Badge> },
              { key: 'spend', label: 'Last 7 days', right: true, render: (r) => rupees(r.last7.spend) },
              { key: 'chats', label: 'Chats', right: true, render: (r) => r.last7.chats },
              { key: 'pc', label: 'Per chat', right: true, render: (r) => (r.last7.chats ? rupees(r.last7.spend / r.last7.chats) : '–') },
              {
                key: 'budget', label: 'Daily budget', right: true, render: (r) => {
                  if (r.budgetOn === 'lifetime') return <span className="text-white/60 text-xs">{rupees(r.lifetimeBudget)} in total</span>;
                  if (r.budgetOn === 'none') return '–';
                  const current = r.budgetOn === 'adset' ? r.dailyBudget : r.campaignDailyBudget;
                  const value = edit[r.id] ?? String(current ?? '');
                  const changed = edit[r.id] !== undefined && Number(edit[r.id]) !== current;
                  return (
                    <span className="inline-flex items-center gap-2 justify-end">
                      <Input className="!w-28 !py-1 text-right" type="number" min="100" step="10" value={value} disabled={locked} aria-label={`${r.name} daily budget`}
                        onChange={(e) => setEdit({ ...edit, [r.id]: e.target.value })} />
                      {changed && <Button busy={busy === r.id} disabled={Number(value) < 100} onClick={() => saveRow(r)}>Save</Button>}
                    </span>
                  );
                },
              },
            ]} />
          {rows.some((r) => r.budgetOn === 'campaign') && <p className="text-xs text-white/45">Some campaigns share one budget across their ad sets; changing it there changes the campaign's budget.</p>}
          {rows.length > PAGE && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</Button>
              <span className="text-white/60">Page {Math.min(page, pages)} of {pages}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</Button>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
