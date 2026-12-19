import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { ErrorBox, Panel, Stat } from './ui';
import { chartColors, useAdminTheme } from '../theme';

const n = (v) => Math.round(v || 0).toLocaleString('en-IN');
const pct = (v) => `${Math.round((v || 0) * 100)}%`;
const secs = (v) => (v === null || v === undefined ? '' : `${Number(v) % 1 ? Number(v).toFixed(1) : v} s`);

/** The viewing journey as bars: each bar is the share of people who started the video still watching. */
function Journey({ funnel, drop }) {
  const { bar } = chartColors(useAdminTheme().effective);
  const started = funnel.find((s) => s.key === 'played')?.count || 1;
  const steps = funnel.filter((s) => s.key !== 'shown');
  return (
    <ol className="space-y-2" aria-label="How far people watched">
      {steps.map((s) => {
        const share = s.count / started;
        const isDrop = drop && s.label === drop.to;
        return (
          <li key={s.key} className="text-sm" title={`${s.label}: ${n(s.count)} (${pct(share)} of those who started)`}>
            <div className="flex justify-between gap-3 mb-1">
              <span>{s.label}{s.atSec !== null && s.key !== 'played' ? <span className="text-white/50"> · {secs(s.atSec)}</span> : null}</span>
              <span className="tabular-nums text-white/80">{n(s.count)} <span className="text-white/50">· {pct(share)}</span></span>
            </div>
            <div className="h-2.5 rounded bg-white/5"><div className="h-2.5 rounded" style={{ width: `${Math.max(1, share * 100)}%`, background: bar }} /></div>
            {isDrop && <div className="text-xs text-amber-200 mt-1">▲ Most people leave just before this point ({n(drop.lost)} viewers, {pct(drop.lostShare)}).</div>}
          </li>
        );
      })}
    </ol>
  );
}

/** Interaction counts for any ad. */
export function Interactions({ v }) {
  const i = v.interactions;
  return (
    <div>
      <h4 className="text-sm font-semibold mb-2">Interactions ({n(i.total)})</h4>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        {[['Link taps', i.linkClicks], ['Reactions', i.reactions], ['Comments', i.comments], ['Shares', i.shares], ['Saves', i.saves], ['Profile visits', v.profileVisits]].map(([k, val]) => (
          <div key={k} className="rounded-lg bg-white/5 px-3 py-2"><dt className="text-xs text-white/60">{k}</dt><dd className="font-semibold tabular-nums">{n(val)}</dd></div>
        ))}
      </dl>
    </div>
  );
}

/** A video ad's viewing journey, interactions and what to change (without a header). */
export function VideoInsights({ v }) {
  const a = v.analysis;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Stat label="Watched 3 s (of shown)" value={pct(a.rates.hook)} tone={a.rates.hook < 0.2 ? 'warn' : undefined} />
        <Stat label="ThruPlays (15 s or to the end)" value={n(a.thruplays)} />
        <Stat label="Average watch" value={`${secs(Number(a.rates.avgWatchSec.toFixed(1)))}${v.lengthSec ? ` of ${secs(v.lengthSec)}` : ''}`} />
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <h4 className="text-sm font-semibold mb-2">Where people stop watching</h4>
          <Journey funnel={a.funnel} drop={a.biggestDrop} />
          <p className="text-xs text-white/50 mt-2">Bars show the share of people who started the video. {n(a.funnel[0].count)} were shown it; {pct(a.funnel[1].ofShown)} started playing.</p>
        </div>
        <div className="space-y-4">
          <Interactions v={v} />
          {a.strengths.length > 0 && (
            <div><h4 className="text-sm font-semibold mb-1">Working well</h4><ul className="list-disc pl-5 text-sm space-y-1 text-white/85">{a.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
          )}
          <div><h4 className="text-sm font-semibold mb-1">What to improve</h4><ul className="list-disc pl-5 text-sm space-y-1 text-white/85">{a.suggestions.map((s) => <li key={s}>{s}</li>)}</ul></div>
        </div>
      </div>
    </div>
  );
}

function VideoCard({ v }) {
  return (
    <article className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-4">
      <header className="flex flex-wrap justify-between gap-2">
        <div>
          <h3 className="font-semibold">{v.adName}</h3>
          <p className="text-xs text-white/50">{v.adsetName}{v.lengthSec ? ` · ${secs(v.lengthSec)} video` : ' · video'}{v.status !== 'ACTIVE' ? ' · paused' : ''}</p>
        </div>
        <p className="text-sm text-white/70">Spent ₹{n(v.spend)} · {v.conversations} chats · {v.bookings} bookings</p>
      </header>
      <VideoInsights v={v} />
    </article>
  );
}

export default function VideoAds({ reloadKey }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/ads/videos').then(setRows).catch(setError); }, [reloadKey]);
  if (!rows) return <ErrorBox error={error} />;
  const videos = rows.filter((r) => r.isVideo && r.analysis);
  const images = rows.filter((r) => !r.isVideo);
  return (
    <Panel title="Video ads: who watched, where they stopped, what to change">
      <div className="space-y-4">
        {videos.length === 0 && <p className="text-sm text-white/60">No video ads in this period.</p>}
        {videos.map((v) => <VideoCard key={v.adId} v={v} />)}
        {images.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold mb-2">Image and carousel ads: interactions</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-white/60 text-left">{['Ad', 'Impressions', 'Link taps', 'Reactions', 'Comments', 'Shares', 'Saves'].map((h, k) => <th key={h} className={`py-1 ${k ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
                <tbody>
                  {images.map((r) => (
                    <tr key={r.adId} className="border-t border-white/10">
                      <td className="py-1.5">{r.adName}</td>
                      {[r.impressions, r.interactions.linkClicks, r.interactions.reactions, r.interactions.comments, r.interactions.shares, r.interactions.saves].map((x, k) => <td key={k} className="py-1.5 text-right tabular-nums">{n(x)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
