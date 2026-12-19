import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, Select, Textarea } from './ui';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';

const SERVICES = [['general', 'Studio / several'], ['tattoo', 'Tattoo'], ['piercing', 'Piercing'], ['pmu', 'PMU']];
const VERDICT = { ready: ['ok', 'Ready'], small_fixes: ['warn', 'Small fixes'], needs_work: ['danger', 'Needs work'] };
const SEVERITY = { must: ['danger', 'Must fix'], should: ['warn', 'Should fix'], could: ['neutral', 'Could improve'] };
const AREA = { policy: 'Meta rules', opening: 'Opening', visual: 'Visual', text_on_screen: 'Text on screen', format: 'Format', offer: 'Offer', copy: 'Ad text', brand: 'Brand' };
const rupees = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

/** Draws a frame onto a canvas (longest side at most `max` px) and returns it as a JPEG blob. */
function snapshot(source, w, h, max) {
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
}

/**
 * Still frames for the reviewer, taken in the browser: the picture itself, or frames across a video (dense in the
 * first seconds, where most viewers decide). Also the size and length.
 */
async function framesOf(file) {
  const url = URL.createObjectURL(file);
  try {
    if (file.type.startsWith('image/')) {
      const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
      return { width: img.naturalWidth, height: img.naturalHeight, frames: [{ at: 0, blob: await snapshot(img, img.naturalWidth, img.naturalHeight, 1280) }] };
    }
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error('This video can\'t be read here. Try an MP4 (H.264).')); });
    const d = video.duration || 0;
    const early = [0, 0.5, 1, 1.5, 2, 3].filter((t) => t < d);
    const later = [0.35, 0.55, 0.75, 0.95].map((x) => Math.round(d * x * 10) / 10).filter((t) => t > 3.5);
    const frames = [];
    for (const at of [...early, ...later]) {
      video.currentTime = Math.min(at, Math.max(0, d - 0.05));
      await new Promise((resolve) => { video.onseeked = resolve; });
      frames.push({ at, blob: await snapshot(video, video.videoWidth, video.videoHeight, 768) });
    }
    return { width: video.videoWidth, height: video.videoHeight, duration: d, frames };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadMedia(id, file) {
  const info = await framesOf(file);
  const form = new FormData();
  form.append('width', String(info.width)); form.append('height', String(info.height));
  if (info.duration) form.append('duration', String(info.duration));
  for (const f of info.frames) form.append('frame', f.blob, `frame-${f.at}.jpg`);
  form.append('media', file, file.name);
  const res = await fetch(`${API_BASE_URL}/ads/drafts/${id}/media`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.message || 'Upload failed');
  return out;
}

function ReviewResult({ review, onUse, fromIg }) {
  const [tone, label] = VERDICT[review.verdict] || ['neutral', review.verdict];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={tone}>{label}</Badge>
        <span className="text-2xl font-semibold tabular-nums">{review.score}<span className="text-sm text-white/50">/100</span></span>
        <Badge tone={review.policyRisk === 'high' ? 'danger' : review.policyRisk === 'medium' ? 'warn' : 'ok'}>Meta rules risk: {review.policyRisk}</Badge>
      </div>
      <p className="text-sm text-white/85">{review.summary}</p>
      {review.issues.length > 0 && (
        <ul className="space-y-2">
          {review.issues.map((i, k) => (
            <li key={k} className="rounded-lg bg-white/5 p-3 text-sm space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={SEVERITY[i.severity]?.[0]}>{SEVERITY[i.severity]?.[1]}</Badge>
                <span className="text-white/60">{AREA[i.area] || i.area}{i.atSecond != null ? ` · at ${Number(i.atSecond).toFixed(1)} s` : ''}</span>
              </div>
              <p>{i.problem}</p>
              <p className="text-white/70"><span className="text-white/50">Change: </span>{i.fix}</p>
            </li>
          ))}
        </ul>
      )}
      {review.strengths.length > 0 && (
        <div><h4 className="text-sm font-semibold mb-1">Working well</h4><ul className="list-disc pl-5 text-sm space-y-1 text-white/85">{review.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
      )}
      {review.formatNotes && <p className="text-sm text-white/70"><span className="font-semibold text-white">Format: </span>{review.formatNotes}</p>}
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">{fromIg ? 'Caption ideas (for your next post, or to upload it as a new ad)' : 'Suggested text'}</h4>
        {[{ angle: 'Suggested', ...review.suggestedCopy }, ...review.alternatives].map((c, k) => (
          <div key={k} className="rounded-lg border border-white/10 p-3 text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-white/50">{c.angle}</span>
              {!fromIg && <button type="button" className="text-xs underline text-white/70 hover:text-white" onClick={() => onUse(c)}>Use this text</button>}
            </div>
            <p className="whitespace-pre-line">{c.primaryText}</p>
            <p className="font-medium">{c.headline}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const PLACEMENTS = [['all', 'Everywhere (Meta chooses, usually best)'], ['reels_stories', 'Reels and Stories only'], ['feeds', 'Feeds only']];

/** Publishing: the recommended setup (its own campaign and ad set), editable, or an existing ad set. */
function Publish({ draft, onDone, setError }) {
  const [rec, setRec] = useState(null);
  const [setup, setSetup] = useState(null);
  const [mode, setMode] = useState('new');
  const [sets, setSets] = useState(null);
  const [adsetId, setAdsetId] = useState('');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get(`/ads/drafts/${draft.id}/setup`).then((r) => { setRec(r); setSetup(r.setup); }).catch(setError); }, [draft.id, draft.reviewedAt, setError]);
  useEffect(() => {
    if (mode === 'existing' && !sets) api.get('/ads/drafts/adsets').then((s) => { setSets(s); setAdsetId(s.find((x) => x.status === 'ACTIVE')?.id || s[0]?.id || ''); }).catch(setError);
  }, [mode, sets, setError]);
  const mustLeft = (draft.review?.issues || []).filter((i) => i.severity === 'must').length;
  const num = (k) => (e) => setSetup({ ...setup, [k]: Number(e.target.value) });
  const publish = async () => {
    if (mustLeft && !window.confirm(`The last review found ${mustLeft} thing${mustLeft === 1 ? '' : 's'} that must be fixed. Publish anyway?`)) return;
    if (active && !window.confirm('The ad will start spending straight away. Continue?')) return;
    setBusy(true); setError(null);
    try { onDone(await api.post(`/ads/drafts/${draft.id}/publish`, mode === 'new' ? { mode, setup, active } : { mode, adsetId, active })); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  if (!rec || !setup) return <p className="text-sm text-white/50">Loading the setup…</p>;
  const total = setup.dailyBudget * setup.days;
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border border-white/20 overflow-hidden text-sm">
        {[['new', 'Recommended setup'], ['existing', 'Into an existing ad set']].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`px-3 py-1.5 ${mode === k ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{l}</button>
        ))}
      </div>
      {mode === 'new' ? (
        <div className="space-y-3">
          {rec.why && <p className="text-sm text-white/80"><span className="text-white/50">Why: </span>{rec.why}</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            <Label label="Age">
              <span className="flex items-center gap-2"><Input className="!w-20" type="number" min="18" max="64" value={setup.ageMin} onChange={num('ageMin')} /> to <Input className="!w-20" type="number" min="19" max="65" value={setup.ageMax} onChange={num('ageMax')} /></span>
            </Label>
            <Label label="Who">
              <Select value={setup.gender} onChange={(e) => setSetup({ ...setup, gender: e.target.value })}><option value="all">Everyone</option><option value="women">Women</option><option value="men">Men</option></Select>
            </Label>
            <Label label="Within (km of the studio)" hint={rec.studioLocation ? undefined : 'The studio\'s map location isn\'t set (Settings → Studio details), so it will show across Bengaluru.'}>
              <Input className="!w-24" type="number" min="1" max="50" value={setup.radiusKm} disabled={!rec.studioLocation} onChange={num('radiusKm')} />
            </Label>
            <Label label="Where it shows"><Select value={setup.placements} onChange={(e) => setSetup({ ...setup, placements: e.target.value })}>{PLACEMENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Label>
            <Label label="Daily budget (₹)" hint={`Your limit is ${rupees(rec.maxDailyBudget)} a day`}><Input className="!w-32" type="number" min="100" max={rec.maxDailyBudget} value={setup.dailyBudget} onChange={num('dailyBudget')} /></Label>
            <Label label="Run for (days)" hint={`About ${rupees(total)} in all, then it stops`}><Input className="!w-24" type="number" min="3" max="30" value={setup.days} onChange={num('days')} /></Label>
          </div>
          <p className="text-xs text-white/50">{rec.fixed}.</p>
        </div>
      ) : !sets ? <p className="text-sm text-white/50">Loading ad sets…</p> : (
        <Label label="Ad set" hint="The ad takes that ad set's audience and budget as they are.">
          <Select value={adsetId} onChange={(e) => setAdsetId(e.target.value)}>
            {sets.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.campaignName} · {s.status === 'ACTIVE' ? 'running' : 'paused'}{s.dailyBudget ? ` · ${rupees(s.dailyBudget)}/day` : ''}</option>)}
          </Select>
        </Label>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Start running straight away (otherwise it's created paused for you to check in Ads Manager)</label>
      {mustLeft > 0 && <p className="text-xs text-amber-200">The last review found {mustLeft} must-fix issue{mustLeft === 1 ? '' : 's'}. Fix and review again before publishing.</p>}
      <Button busy={busy} disabled={mode === 'existing' && !adsetId} onClick={publish}>Publish to Meta</Button>
    </div>
  );
}

/** Picks one of the studio's Instagram posts or reels to run as an ad. */
function InstagramPicker({ onPicked, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [account, setAccount] = useState(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all'); // all | reels | posts | carousels
  const [limit, setLimit] = useState(24);
  const [reload, setReload] = useState(0);
  useEffect(() => { api.get('/ads/drafts/instagram-accounts').then((a) => { setAccounts(a); setAccount(a[0]?.id ?? ''); }).catch(setError); }, []);
  useEffect(() => {
    if (account === null) return;
    setData(null); setError(null); setLimit(24);
    const q = new URLSearchParams({ ...(account ? { account } : {}), ...(reload ? { fresh: '1' } : {}) });
    api.get(`/ads/drafts/instagram-posts?${q}`).then(setData).catch(setError);
  }, [account, reload]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = (data?.posts || []).filter((p) => {
    if (kind === 'reels' && !p.isReel) return false;
    if (kind === 'posts' && (p.isReel || p.mediaType !== 'IMAGE')) return false;
    if (kind === 'carousels' && p.mediaType !== 'CAROUSEL_ALBUM') return false;
    const text = (p.caption || '').toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const pick = async (p) => {
    if (p.draftId) { onPicked(p.draftId); return; }
    setBusy(p.id); setError(null);
    try { onPicked((await api.post('/ads/drafts/from-instagram', { mediaId: p.id, ...(account ? { accountId: account } : {}) })).id); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  return (
    <Drawer title="Run an Instagram post as an ad" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-white/60">The post runs as it is (its likes and comments stay with it), with a WhatsApp "Send message" button.</p>
        {accounts?.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Instagram account">
            {accounts.map((a) => (
              <button key={a.id} type="button" aria-pressed={account === a.id} onClick={() => setAccount(a.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm border ${account === a.id ? 'bg-white text-black border-white' : 'border-white/20 text-white/70 hover:bg-white/10'}`}>
                {a.picture && <img src={a.picture} alt="" className="w-5 h-5 rounded-full" />}@{a.username}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Input className="!w-64 !py-1.5" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(24); }} placeholder="Search captions, e.g. shiva, helix, lips" aria-label="Search posts" />
          <div className="inline-flex rounded-lg border border-white/20 overflow-hidden text-sm" role="group" aria-label="Kind">
            {[['all', 'All'], ['reels', 'Reels'], ['posts', 'Photos'], ['carousels', 'Carousels']].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setLimit(24); }} className={`px-3 py-1.5 ${kind === k ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{l}</button>
            ))}
          </div>
          <button type="button" className="text-sm underline text-white/60 hover:text-white" onClick={() => setReload((r) => r + 1)}>Refresh</button>
        </div>
        <ErrorBox error={error} />
        {!data && !error && <p className="text-sm text-white/50">Loading all your posts…</p>}
        {data && <p className="text-xs text-white/50">{matching.length === data.posts.length ? `${data.posts.length} posts` : `${matching.length} of ${data.posts.length} posts`}</p>}
        {data && matching.length === 0 && <p className="text-sm text-white/60">No posts match.</p>}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {matching.slice(0, limit).map((p) => (
              <button key={p.id} type="button" disabled={!!busy} onClick={() => pick(p)} className="text-left rounded-xl border border-white/10 hover:border-white/40 bg-white/5 overflow-hidden disabled:opacity-50">
                <div className="aspect-[4/5] bg-black/40 flex items-center justify-center">
                  {p.thumbnail ? <img src={p.thumbnail} alt="" className="w-full h-full object-cover" /> : <span className="text-xs text-white/40">{p.isReel ? 'Reel' : 'Post'}</span>}
                </div>
                <div className="p-2 space-y-1">
                  <div className="flex items-center justify-between text-xs text-white/50">
                    <span>{p.isReel ? 'Reel' : p.mediaType === 'CAROUSEL_ALBUM' ? 'Carousel' : 'Post'}{p.postedAt ? ` · ${new Date(p.postedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}</span>
                    <span>{p.likes ?? 0} ♥ · {p.comments ?? 0} 💬</span>
                  </div>
                  <p className="text-xs line-clamp-2">{p.caption || <span className="text-white/40">No caption</span>}</p>
                  {busy === p.id && <p className="text-xs text-white/60">Saving the post…</p>}
                  {p.draftId && <p className="text-xs text-emerald-200">Already in New ads</p>}
                </div>
              </button>
            ))}
          </div>
        )}
        {data && matching.length > limit && <div className="flex justify-center"><Button variant="secondary" onClick={() => setLimit(limit + 24)}>Show more ({matching.length - limit} left)</Button></div>}
      </div>
    </Drawer>
  );
}

/** Frames from the saved video, taken in the browser (for reels started from Instagram). */
async function framesFromUrl(id, url) {
  const res = await fetch(url);
  const blob = await res.blob();
  const info = await framesOf(new File([blob], 'video.mp4', { type: blob.type || 'video/mp4' }));
  const form = new FormData();
  form.append('width', String(info.width)); form.append('height', String(info.height));
  if (info.duration) form.append('duration', String(info.duration));
  for (const f of info.frames) form.append('frame', f.blob, `frame-${f.at}.jpg`);
  const up = await fetch(`${API_BASE_URL}/ads/drafts/${id}/frames`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
  const out = await up.json().catch(() => ({}));
  if (!up.ok) throw new Error(out.message || 'Could not save the frames');
  return out;
}

function Builder({ id, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => api.get(`/ads/drafts/${id}`).then((x) => { setD(x); setForm({ name: x.name, service: x.service, goal: x.goal || '', primaryText: x.primaryText, headline: x.headline }); return x; }).catch(setError), [id]);
  useEffect(() => {
    // A reel from Instagram arrives with its cover only; take frames across the video for the review.
    load().then(async (x) => {
      // An older Instagram draft with nothing saved: fetch the post's picture, video or cover now.
      if (x && x.source === 'instagram' && !x.mediaKey && x.status !== 'published') {
        setBusy('frames');
        try { x = await api.post(`/ads/drafts/${x.id}/instagram-media`); setD(x); } catch (e) { setError(e); } finally { setBusy(null); }
      }
      if (x && x.source === 'instagram' && x.mediaType === 'video' && !x.coverOnly && x.mediaUrl && (x.frames || []).length <= 1 && x.status !== 'published') {
        setBusy('frames');
        framesFromUrl(x.id, x.mediaUrl).then((r) => setD(r)).catch(() => setNotice('Couldn\'t take frames from the reel here, so the review will look at its cover only.')).finally(() => setBusy(null));
      }
    });
  }, [load]);
  if (!d || !form) return <Drawer title="Loading…" onClose={onClose}><ErrorBox error={error} /></Drawer>;

  const published = d.status === 'published';
  const fromIg = d.source === 'instagram';
  const dirty = form.name !== d.name || form.service !== d.service || form.goal !== (d.goal || '') || form.primaryText !== d.primaryText || form.headline !== d.headline;
  const run = async (key, fn, message) => {
    setBusy(key); setError(null); setNotice(null);
    try { const r = await fn(); if (r?.id) { setD(r); setForm({ name: r.name, service: r.service, goal: r.goal || '', primaryText: r.primaryText, headline: r.headline }); } if (message) setNotice(message); onChanged(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const save = () => api.put(`/ads/drafts/${id}`, form);
  const review = () => run('review', async () => { if (dirty) await save(); return api.post(`/ads/drafts/${id}/review`); });

  return (
    <Drawer title={d.name} onClose={onClose}>
      <div className="space-y-6">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {published && (
          <Notice>
            {d.testMode ? 'Recorded (test mode: nothing was sent to Meta).' : `On Meta${d.publishedActive ? ', running' : ', paused'}.`}{' '}
            {d.adsManagerUrl && <a className="underline" href={d.adsManagerUrl} target="_blank" rel="noopener noreferrer">Open in Ads Manager</a>}
          </Notice>
        )}
        {d.status === 'failed' && d.publishError && <p className="text-sm text-rose-200">Last publish failed: {d.publishError}</p>}

        <section className="space-y-3">
          <h3 className="font-semibold">1. The ad</h3>
          {fromIg && <p className="text-sm text-white/70">Runs your Instagram {d.mediaType === 'video' ? 'reel' : 'post'} as it is{d.igPermalink ? <> · <a className="underline" href={d.igPermalink} target="_blank" rel="noopener noreferrer">see it on Instagram</a></> : null}.</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            <Label label="Name (only you see it)"><Input value={form.name} disabled={published} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Label>
            <Label label="Service"><Select value={form.service} disabled={published} onChange={(e) => setForm({ ...form, service: e.target.value })}>{SERVICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Label>
          </div>
          <Label label="What should it do?" hint="e.g. weekday brow bookings, first-time ear piercings, the Diwali offer"><Input value={form.goal} disabled={published} maxLength={500} onChange={(e) => setForm({ ...form, goal: e.target.value })} /></Label>
          <div className="flex flex-wrap items-start gap-4">
            {d.mediaUrl && (d.mediaType === 'video' && !d.coverOnly
              ? <video src={d.mediaUrl} controls playsInline className="w-48 rounded-lg border border-white/10 bg-black" />
              : <img src={d.mediaUrl} alt="The ad" className="w-48 rounded-lg border border-white/10" />)}
            <div className="text-sm space-y-2">
              {d.mediaType && !d.coverOnly && <p className="text-white/60">{d.mediaType === 'video' ? `Video${d.durationSec ? `, ${Number(d.durationSec).toFixed(1)} s` : ''}` : 'Picture'}{d.mediaWidth ? `, ${d.mediaWidth}×${d.mediaHeight}` : ''}</p>}
              {d.coverOnly && <p className="text-white/60 max-w-xs">Reel. Instagram doesn't share the video of reels with licensed music, so only its cover is shown and reviewed here. The ad still runs the full reel.</p>}
              {busy === 'frames' && <p className="text-white/60">Taking frames from the reel…</p>}
              {!published && !fromIg && (
                <label className="inline-block px-4 py-2 rounded-lg text-sm font-semibold bg-white/10 border border-white/20 hover:bg-white/20 cursor-pointer">
                  {busy === 'upload' ? 'Uploading…' : d.mediaKey ? 'Replace picture or video' : 'Upload picture or video'}
                  <input type="file" accept="image/jpeg,image/png,video/mp4,video/quicktime" className="hidden" disabled={busy === 'upload'}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run('upload', () => uploadMedia(id, f), 'Uploaded.'); }} />
                </label>
              )}
              {!fromIg && <p className="text-xs text-white/45">JPEG or PNG, or MP4/MOV video up to 250 MB. Vertical 9:16 suits Reels and Stories.</p>}
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="font-semibold">2. The text</h3>
          {fromIg ? (
            <Label label="Caption (the ad text)" hint="The post runs as it is, so its caption can't be changed here.">
              <Textarea rows={5} value={form.primaryText} disabled />
            </Label>
          ) : (
            <>
              <Label label="Primary text" hint={`${form.primaryText.length} characters · the first 125 show before "more"`}>
                <Textarea rows={5} value={form.primaryText} disabled={published} maxLength={2200} onChange={(e) => setForm({ ...form, primaryText: e.target.value })} />
              </Label>
              <Label label="Headline" hint={`${form.headline.length}/40 recommended`}><Input value={form.headline} disabled={published} maxLength={100} onChange={(e) => setForm({ ...form, headline: e.target.value })} /></Label>
            </>
          )}
          {!published && <Button variant="secondary" disabled={!dirty} busy={busy === 'save'} onClick={() => run('save', save, 'Saved.')}>Save</Button>}
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">3. Review</h3>
            {!published && <Button busy={busy === 'review'} disabled={!d.mediaKey || busy === 'frames' || (!fromIg && !form.primaryText.trim())} onClick={review}>{d.review ? 'Review again' : 'Review with AI'}</Button>}
          </div>
          <p className="text-xs text-white/45">Checks Meta's rules, the first seconds, format and text against what has worked for your ads. Each review costs about ₹10{d.reviewCount ? ` · ${d.reviewCount} so far, about ₹${Math.round(d.reviewCostCents * 0.85)}` : ''}.</p>
          {busy === 'review' && <p className="text-sm text-white/60">Reviewing… this takes up to a minute.</p>}
          {d.review && <ReviewResult review={d.review} fromIg={fromIg} onUse={(c) => setForm({ ...form, primaryText: c.primaryText, headline: c.headline })} />}
        </section>

        {!published && d.review && (
          <section className="space-y-3">
            <h3 className="font-semibold">4. Publish to Meta</h3>
            {!d.canPublish ? <p className="text-sm text-white/60">This is a copy of your data: it never publishes ads.</p>
              : dirty ? <p className="text-sm text-amber-200">Save your changes (and review again) before publishing.</p>
              : <Publish draft={d} setError={setError} onDone={(r) => { setD(r); setNotice(r.testMode ? 'Published in test mode (nothing sent to Meta).' : 'Published to Meta.'); onChanged(); }} />}
          </section>
        )}

        {!published && (
          <div className="pt-2"><Button variant="danger" onClick={() => window.confirm(`Delete "${d.name}"?`) && run('del', () => api.del(`/ads/drafts/${id}`)).then(onClose)}>Delete this draft</Button></div>
        )}
      </div>
    </Drawer>
  );
}

/** New ads: upload, get them reviewed, publish to Meta. */
export default function NewAds() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState('');
  const load = useCallback(() => api.get('/ads/drafts').then(setRows).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  const create = async (e) => {
    e.preventDefault();
    try { const d = await api.post('/ads/drafts', { name }); setName(''); setAdding(false); await load(); setOpen(d.id); } catch (err) { setError(err); }
  };
  const status = (d) => (d.status === 'published' ? <Badge tone="ok">{d.publishedActive ? 'On Meta, running' : 'On Meta, paused'}</Badge>
    : d.status === 'failed' ? <Badge tone="danger">Publish failed</Badge>
    : d.review ? <Badge tone={VERDICT[d.review.verdict]?.[0]}>Reviewed {d.review.score}/100</Badge>
    : <Badge>Draft</Badge>);
  return (
    <Panel title="New ads" actions={<>
      <Button variant="secondary" onClick={() => setPicking(true)}>From an Instagram post</Button>
      <Button onClick={() => setAdding(!adding)}>+ Upload a new ad</Button>
    </>}>
      <div className="space-y-3">
        <p className="text-sm text-white/60">Upload a picture or video with its text, get it reviewed against Meta's rules and what works for your ads, then publish it to an ad set.</p>
        <ErrorBox error={error} />
        {adding && (
          <form onSubmit={create} className="flex flex-wrap items-end gap-2">
            <Label label="Name"><Input className="!w-72" value={name} autoFocus required onChange={(e) => setName(e.target.value)} placeholder="e.g. Brows reel, December" /></Label>
            <Button type="submit">Start</Button>
          </form>
        )}
        {rows && (
          <DataTable rows={rows} onRowClick={(d) => setOpen(d.id)} empty="No new ads yet."
            columns={[
              { key: 'name', label: 'Ad', render: (d) => <div><div className="font-medium">{d.name}</div><div className="text-xs text-white/50">{d.source === 'instagram' ? 'Instagram post · ' : ''}{SERVICES.find(([k]) => k === d.service)?.[1]}{d.mediaType ? ` · ${d.mediaType}` : ''}</div></div> },
              { key: 'status', label: 'Status', render: status },
              { key: 'updatedAt', label: 'Changed', right: true, render: (d) => new Date(d.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) },
            ]} />
        )}
      </div>
      {picking && <InstagramPicker onClose={() => setPicking(false)} onPicked={(draftId) => { setPicking(false); load(); setOpen(draftId); }} />}
      {open && <Builder id={open} onClose={() => { setOpen(null); load(); }} onChanged={load} />}
    </Panel>
  );
}
