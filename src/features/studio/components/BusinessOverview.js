import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, rupees, todayIndia } from '../api';
import { ErrorBox, Panel, Stat } from './ui';
import { chartColors, useAdminTheme } from '../theme';


const shiftDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const monthStart = (iso) => `${iso.slice(0, 7)}-01`;
const fyStart = (iso) => {
  const [y, m] = iso.split('-').map(Number);
  return `${m >= 4 ? y : y - 1}-04-01`;
};

const PRESETS = [
  { key: 'today', label: 'Today', range: (t) => [t, t] },
  { key: 'yesterday', label: 'Yesterday', range: (t) => [shiftDays(t, -1), shiftDays(t, -1)] },
  { key: 'month', label: 'This month', range: (t) => [monthStart(t), t] },
  { key: 'fy', label: 'This financial year', range: (t) => [fyStart(t), t] },
];
const MAX_DAYS = 400; // the server's limit for one range (a little over a year)
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

const LABELS = { tattoo: 'Tattoo', piercing: 'Piercing', pmu: 'Permanent makeup', jewelry: 'Jewellery', aftercare: 'Aftercare', other: 'Other', wages: 'Wages (not on payroll)', salary: 'Salaries (payroll)', professional_fees: 'Accountant and other fees', utilities: 'Electricity, water, internet', upi: 'UPI', card: 'Card', cash: 'Cash' };
const nice = (k) => LABELS[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
const shortRupees = (v) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`);
const dayLabelLong = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const whole = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;

function ChartTooltip({ active, payload, label, labelFor }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg bg-neutral-900 border border-white/15 px-3 py-2 text-sm text-white shadow-lg">
      <div className="text-white/60 text-xs">{labelFor ? labelFor(label) : label}</div>
      <div className="font-semibold tabular-nums">{whole(payload[0].value)}</div>
    </div>
  );
}

/** Horizontal bars for a breakdown; values labelled at the bar end so nothing depends on colour. */
function Breakdown({ title, data, empty = 'No sales in this period.' }) {
  // One series per chart, so one hue: the reference blue, stepped for light or dark (both checked >= 3:1).
  const { bar } = chartColors(useAdminTheme().effective);
  const rows = Object.entries(data || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: nice(k), value: v }));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <Panel title={title}>
      {rows.length === 0 ? <p className="text-sm text-white/60">{empty}</p> : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.name} className="text-sm" title={`${r.name}: ${whole(r.value)}`}>
              <div className="flex justify-between gap-3 mb-1">
                <span className="truncate">{r.name}</span>
                <span className="tabular-nums text-white/80">{whole(r.value)} <span className="text-white/50">· {Math.round((100 * r.value) / total)}%</span></span>
              </div>
              <div className="h-2 rounded bg-white/5">
                <div className="h-2 rounded" style={{ width: `${Math.max(2, (100 * r.value) / rows[0].value)}%`, background: bar }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The owner's business numbers for a chosen period: new GST bills plus bills from the old system. */
export default function BusinessOverview() {
  const C = chartColors(useAdminTheme().effective);
  // Opens on Today; a custom range is remembered for this browser.
  const [preset, setPreset] = useState(() => {
    try { const p = localStorage.getItem('ia.overview.preset2'); return p === 'custom' || PRESETS.some((x) => x.key === p) ? p : 'today'; } catch { return 'today'; }
  });
  const [custom, setCustom] = useState(() => {
    try { const c = JSON.parse(localStorage.getItem('ia.overview.custom') || 'null'); if (c?.from && c?.to) return c; } catch { /* ignore */ }
    const t = todayIndia();
    return { from: shiftDays(t, -6), to: t };
  });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const [from, to] = useMemo(
    () => (preset === 'custom' ? [custom.from, custom.to] : (PRESETS.find((p) => p.key === preset) || PRESETS[0]).range(todayIndia())),
    [preset, custom],
  );
  const rangeProblem = !from || !to ? 'Choose both dates.' : from > to ? 'The start date is after the end date.'
    : to > todayIndia() ? 'The end date is in the future.' : daysBetween(from, to) > MAX_DAYS ? 'Choose a range of up to about a year.' : null;

  useEffect(() => {
    try {
      localStorage.setItem('ia.overview.preset2', preset);
      if (preset === 'custom') localStorage.setItem('ia.overview.custom', JSON.stringify(custom));
    } catch { /* private mode */ }
    if (rangeProblem) return;
    setError(null);
    api.get(`/reports/overview?from=${from}&to=${to}`).then(setData).catch(setError);
  }, [preset, custom, from, to, rangeProblem]);

  const daily = data?.daily ?? [];
  const dayLabel = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-white">Business</h2>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Period">
          {[...PRESETS, { key: 'custom', label: 'Custom' }].map((p) => (
            <button key={p.key} type="button" onClick={() => setPreset(p.key)} aria-pressed={preset === p.key}
              className={`px-3 py-1.5 rounded-lg text-sm border ${preset === p.key ? 'bg-white text-black border-white' : 'bg-white/5 text-white border-white/15 hover:bg-white/15'}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 text-white">
          <label className="text-sm">
            <span className="block text-white/60 mb-1">From</span>
            <input type="date" value={custom.from} max={custom.to || todayIndia()} onChange={(e) => setCustom({ ...custom, from: e.target.value })}
              className="rounded-lg bg-black/40 border border-white/20 px-3 py-2 text-white" />
          </label>
          <label className="text-sm">
            <span className="block text-white/60 mb-1">To</span>
            <input type="date" value={custom.to} min={custom.from} max={todayIndia()} onChange={(e) => setCustom({ ...custom, to: e.target.value })}
              className="rounded-lg bg-black/40 border border-white/20 px-3 py-2 text-white" />
          </label>
          {rangeProblem && <p className="text-sm text-amber-200 pb-2">{rangeProblem}</p>}
        </div>
      )}
      {!rangeProblem && <p className="text-sm text-white/60 -mt-3">{from === to ? dayLabelLong(from) : `${dayLabelLong(from)} to ${dayLabelLong(to)}`}</p>}
      <ErrorBox error={error} />
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Takings (after refunds)" value={whole(data.takings)} />
            <Stat label="Bills · average" value={`${data.bills} · ${whole(data.averageBill)}`} />
            <Stat label="GST collected" value={rupees(data.gstCollected)} />
            <Stat label="Profit before tax (rough)" value={whole(data.profitBeforeTax)} tone={data.profitBeforeTax < 0 ? 'danger' : undefined} />
            <Stat label="Clients billed · new" value={`${data.clientsBilled} · ${data.newClients}`} />
            <Stat label="Expenses recorded" value={whole(data.expenses)} />
            <Stat label="Appointments · completed" value={`${data.appointments.total} · ${data.appointments.completed}`} />
            <Stat label="No-shows" value={`${data.appointments.noShows} (${data.appointments.noShowRate}%)`} tone={data.appointments.noShowRate >= 15 ? 'warn' : undefined} />
          </div>
          {(data.refunds > 0 || data.fromOldSystem > 0) && (
            <p className="text-xs text-white/50">
              {data.refunds > 0 && <>Refunds of {whole(data.refunds)} are taken off the takings total; the breakdowns below are before refunds. </>}
              {data.fromOldSystem > 0 && <>Includes {whole(data.fromOldSystem)} recorded in the old payments list.</>}
            </p>
          )}

          {daily.length > 1 && (
            <Panel title="Takings by day" actions={
              <button type="button" className="text-sm text-white/70 underline" onClick={() => setShowTable((v) => !v)}>{showTable ? 'Show chart' : 'Show as table'}</button>
            }>
              {showTable ? (
                <div className="max-h-80 overflow-auto text-sm">
                  <table className="w-full"><thead><tr className="text-white/60 text-left"><th className="py-1">Date</th><th className="py-1 text-right">Takings</th></tr></thead>
                    <tbody>{daily.map((d) => <tr key={d.date} className="border-t border-white/10"><td className="py-1">{dayLabel(d.date)}</td><td className="py-1 text-right tabular-nums">{whole(d.amount)}</td></tr>)}</tbody>
                  </table>
                </div>
              ) : (
                <div className="h-64" aria-label={`Takings by day from ${from} to ${to}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={daily.length > 40 ? 1 : 2}>
                      <CartesianGrid vertical={false} stroke={C.grid} />
                      <XAxis dataKey="date" tickFormatter={dayLabel} tick={{ fill: C.ink, fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis tickFormatter={shortRupees} tick={{ fill: C.ink, fontSize: 12 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip cursor={{ fill: C.cursor }} content={<ChartTooltip labelFor={dayLabel} />} />
                      <Bar dataKey="amount" fill={C.bar} radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>
          )}

          <div className="grid md:grid-cols-2 gap-6">
            <Breakdown title="By service type" data={data.byCategory} />
            <Breakdown title="By payment method" data={data.byMethod} />
            <Breakdown title="Services by artist" data={data.byArtist} empty="No services billed in this period." />
            <Breakdown title="Top services" data={Object.fromEntries((data.topServices || []).map((s) => [s.name, s.amount]))} empty="No services billed in this period." />
          </div>
          {Object.keys(data.expenseByCategory || {}).length > 0 && <Breakdown title="Expenses by type" data={data.expenseByCategory} />}
        </>
      )}
    </div>
  );
}
