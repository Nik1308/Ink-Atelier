import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Drawer, ErrorBox, Stat } from './ui';
import { Interactions, VideoInsights } from './VideoAds';
import { chartColors, useAdminTheme } from '../theme';

/** Meta's ad status in plain words. */
export const statusLabel = (s) => (s === 'ACTIVE' ? 'Running' : s === 'ARCHIVED' ? 'Archived' : ['PAUSED', 'ADSET_PAUSED', 'CAMPAIGN_PAUSED'].includes(s) ? 'Paused' : s === 'UNKNOWN' || s === 'DELETED' ? 'Removed' : 'Not running');

const n = (v) => Math.round(v || 0).toLocaleString('en-IN');
const rupees = (v) => `₹${n(v)}`;
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const range = (from, to) => `${new Date(`${from}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} – ${new Date(`${to}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;

/** e.g. "18 Dec 2026 (3 months ago)". */
function started(at) {
  const d = new Date(at);
  const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  const ago = days === 0 ? 'today' : days < 31 ? `${days} day${days === 1 ? '' : 's'} ago` : days < 365 ? `${Math.round(days / 30.4)} month${Math.round(days / 30.4) === 1 ? '' : 's'} ago` : `${(days / 365).toFixed(1)} years ago`;
  return `${d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })} (${ago})`;
}

/** Spend per day (per week for long ranges) as bars; hover a bar for the day's spend and chats. */
function SpendChart({ daily }) {
  const { bar, ink } = chartColors(useAdminTheme().effective);
  if (!daily?.length) return null;
  const weekly = daily.length > 92;
  const points = [];
  for (const d of daily) {
    const key = weekly ? d.date.slice(0, 8) + String(Math.floor((Number(d.date.slice(8)) - 1) / 7)) : d.date;
    const last = points[points.length - 1];
    if (last && last.key === key) { last.spend += d.spend; last.conversations += d.conversations; last.to = d.date; } else points.push({ key, from: d.date, to: d.date, spend: d.spend, conversations: d.conversations });
  }
  const max = Math.max(...points.map((p) => p.spend), 1);
  return (
    <div>
      <h4 className="text-sm font-semibold mb-2">Spend {weekly ? 'per week' : 'per day'}</h4>
      <div className="flex items-end gap-[2px] h-28" role="img" aria-label={`Spend ${weekly ? 'per week' : 'per day'}, highest ${rupees(max)}`}>
        {points.map((p) => (
          <div key={p.key} className="flex-1 min-w-[2px] h-full flex items-end" title={`${p.from === p.to ? day(p.from) : `${day(p.from)} – ${day(p.to)}`}: ${rupees(p.spend)}, ${p.conversations} chats`}>
            <div className="w-full rounded-t-[3px]" style={{ height: `${Math.max(2, (p.spend / max) * 100)}%`, background: bar, opacity: p.spend ? 1 : 0.25 }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs mt-1" style={{ color: ink }}><span>{day(points[0].from)}</span><span>Highest {rupees(max)}</span><span>{day(points[points.length - 1].to)}</span></div>
    </div>
  );
}

const FORMATS = [['INSTAGRAM_STANDARD', 'Instagram feed'], ['INSTAGRAM_REELS', 'Reels'], ['INSTAGRAM_STORY', 'Story'], ['MOBILE_FEED_STANDARD', 'Facebook feed']];

/** The ad exactly as people see it, from Meta's preview, in the chosen placement. */
function AdPreview({ adId }) {
  const [format, setFormat] = useState('INSTAGRAM_STANDARD');
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setP(null); setError(null);
    api.get(`/ads/ad/${encodeURIComponent(adId)}/preview?format=${format}`).then(setP).catch(setError);
  }, [adId, format]);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">The ad</h4>
        <div className="inline-flex rounded-lg border border-white/20 overflow-hidden text-xs" role="group" aria-label="Placement">
          {FORMATS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={format === k} onClick={() => setFormat(k)}
              className={`px-2.5 py-1.5 ${format === k ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="flex justify-center rounded-xl bg-white/5 p-3 min-h-[200px]">
        {!p && !error && <p className="self-center text-sm text-white/50">Loading the ad…</p>}
        {error && <ErrorBox error={error} />}
        {p && !p.src && <p className="self-center text-sm text-white/60 text-center max-w-sm">{p.error || 'No preview in test mode. Connect the ad account to see the real ad.'}</p>}
        {p?.src && (
          <iframe title="Ad preview" src={p.src} width={p.width} height={p.height} className="rounded-lg bg-white max-w-full" style={{ border: 0 }}
            sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="no-referrer" />
        )}
      </div>
      {(p?.instagramUrl || p?.adsManagerUrl) && (
        <p className="flex flex-wrap gap-4 text-sm">
          {p.instagramUrl && <a className="underline text-white/70 hover:text-white" href={p.instagramUrl} target="_blank" rel="noopener noreferrer">Open the post on Instagram</a>}
          {p.adsManagerUrl && <a className="underline text-white/70 hover:text-white" href={p.adsManagerUrl} target="_blank" rel="noopener noreferrer">Open in Ads Manager</a>}
        </p>
      )}
    </section>
  );
}

/** One ad in detail for the chosen dates: what it is, what it cost, what it brought, day by day, and how the video was watched. */
export default function AdDetail({ adId, name, from, to, onClose }) {
  const [ad, setAd] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setAd(null); setError(null);
    api.get(`/ads/ad/${encodeURIComponent(adId)}?from=${from}&to=${to}`).then(setAd).catch(setError);
  }, [adId, from, to]);

  return (
    <Drawer title={ad?.adName || name || 'Ad'} onClose={onClose}>
      {!ad ? (error ? <ErrorBox error={error} /> : <p className="text-sm text-white/50">Loading…</p>) : (
        <div className="space-y-6">
          <div className="flex gap-4">
            {ad.thumbnail && <img src={ad.thumbnail} alt="" className="w-24 h-24 rounded-lg object-cover border border-white/10 shrink-0" />}
            <div className="min-w-0 space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={ad.status === 'ACTIVE' ? 'ok' : 'neutral'}>{statusLabel(ad.status)}</Badge>
                <span className="text-white/60">{ad.isVideo ? `Video${ad.lengthSec ? `, ${ad.lengthSec} s` : ''}` : 'Image or carousel'}</span>
              </div>
              <p className="text-white/70">{ad.campaignName} › {ad.adsetName}{ad.adsetBudget ? ` · ${rupees(ad.adsetBudget)} a day` : ''}</p>
              {ad.startedAt && <p className="text-white/70">Started {started(ad.startedAt)}</p>}
              {ad.title && <p className="font-medium">{ad.title}</p>}
              {ad.body && <p className="text-white/70 whitespace-pre-line line-clamp-4">{ad.body}</p>}
              <p className="text-xs text-white/45">{range(ad.from, ad.to)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Spent" value={rupees(ad.spend)} />
            <Stat label="Chats started" value={n(ad.conversations)} />
            <Stat label="Cost per chat" value={ad.conversations ? rupees(ad.spend / ad.conversations) : '–'} />
            <Stat label="Link taps" value={n(ad.interactions.linkClicks)} />
            <Stat label="Impressions" value={n(ad.impressions)} />
            <Stat label="People reached" value={n(ad.reach)} />
            <Stat label="Bookings traced" value={n(ad.bookings)} />
            <Stat label="Billed to them" value={rupees(ad.revenue)} />
          </div>

          <AdPreview adId={ad.adId} />

          <SpendChart daily={ad.daily} />

          {ad.isVideo && ad.analysis ? <VideoInsights v={ad} /> : <Interactions v={ad} />}
        </div>
      )}
    </Drawer>
  );
}
