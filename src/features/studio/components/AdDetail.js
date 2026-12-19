import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Drawer, ErrorBox, Stat } from './ui';
import { Interactions, VideoInsights } from './VideoAds';
import { chartColors, useAdminTheme } from '../theme';

const n = (v) => Math.round(v || 0).toLocaleString('en-IN');
const rupees = (v) => `₹${n(v)}`;
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const range = (from, to) => `${new Date(`${from}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} – ${new Date(`${to}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;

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
                <Badge tone={ad.status === 'ACTIVE' ? 'ok' : 'neutral'}>{ad.status === 'ACTIVE' ? 'Running' : 'Paused'}</Badge>
                <span className="text-white/60">{ad.isVideo ? `Video${ad.lengthSec ? `, ${ad.lengthSec} s` : ''}` : 'Image or carousel'}</span>
              </div>
              <p className="text-white/70">{ad.campaignName} › {ad.adsetName}{ad.adsetBudget ? ` · ${rupees(ad.adsetBudget)} a day` : ''}</p>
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

          <SpendChart daily={ad.daily} />

          {ad.isVideo && ad.analysis ? <VideoInsights v={ad} /> : <Interactions v={ad} />}
        </div>
      )}
    </Drawer>
  );
}
