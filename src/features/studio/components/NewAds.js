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

function ReviewResult({ review, onUse }) {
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
        <h4 className="text-sm font-semibold">Suggested text</h4>
        {[{ angle: 'Suggested', ...review.suggestedCopy }, ...review.alternatives].map((c, k) => (
          <div key={k} className="rounded-lg border border-white/10 p-3 text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-white/50">{c.angle}</span>
              <button type="button" className="text-xs underline text-white/70 hover:text-white" onClick={() => onUse(c)}>Use this text</button>
            </div>
            <p className="whitespace-pre-line">{c.primaryText}</p>
            <p className="font-medium">{c.headline}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Publish({ draft, onDone, setError }) {
  const [sets, setSets] = useState(null);
  const [mode, setMode] = useState('existing');
  const [adsetId, setAdsetId] = useState('');
  const [budget, setBudget] = useState('300');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/ads/drafts/adsets').then((s) => { setSets(s); setAdsetId(s.find((x) => x.status === 'ACTIVE')?.id || s[0]?.id || ''); }).catch(setError); }, [setError]);
  const mustLeft = (draft.review?.issues || []).filter((i) => i.severity === 'must').length;
  const publish = async () => {
    if (mustLeft && !window.confirm(`The last review found ${mustLeft} thing${mustLeft === 1 ? '' : 's'} that must be fixed. Publish anyway?`)) return;
    if (active && !window.confirm('The ad will start spending straight away. Continue?')) return;
    setBusy(true); setError(null);
    try { onDone(await api.post(`/ads/drafts/${draft.id}/publish`, { mode, adsetId, active, ...(mode === 'copy' ? { dailyBudget: Number(budget) } : {}) })); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  if (!sets) return <p className="text-sm text-white/50">Loading ad sets…</p>;
  const chosen = sets.find((s) => s.id === adsetId);
  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-lg border border-white/20 overflow-hidden text-sm">
        {[['existing', 'Add to an ad set'], ['copy', 'New ad set like…']].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`px-3 py-1.5 ${mode === k ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{l}</button>
        ))}
      </div>
      <Label label={mode === 'copy' ? 'Copy the audience and settings of' : 'Ad set'}>
        <Select value={adsetId} onChange={(e) => setAdsetId(e.target.value)}>
          {sets.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.campaignName} · {s.status === 'ACTIVE' ? 'running' : 'paused'}{s.dailyBudget ? ` · ${rupees(s.dailyBudget)}/day` : ''}</option>)}
        </Select>
      </Label>
      {mode === 'copy' && <Label label="Daily budget for the new ad set (₹)"><Input className="!w-40" type="number" min="100" value={budget} onChange={(e) => setBudget(e.target.value)} /></Label>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Start running straight away (otherwise it's created paused for you to check in Ads Manager)</label>
      {mode === 'existing' && chosen && chosen.status !== 'ACTIVE' && active && <p className="text-xs text-amber-200">This ad set is paused, so the ad won't run until you switch the ad set on in Ads Manager.</p>}
      {mustLeft > 0 && <p className="text-xs text-amber-200">The last review found {mustLeft} must-fix issue{mustLeft === 1 ? '' : 's'}. Fix and review again before publishing.</p>}
      <Button busy={busy} disabled={!adsetId} onClick={publish}>Publish to Meta</Button>
    </div>
  );
}

function Builder({ id, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => api.get(`/ads/drafts/${id}`).then((x) => { setD(x); setForm({ name: x.name, service: x.service, goal: x.goal || '', primaryText: x.primaryText, headline: x.headline }); }).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);
  if (!d || !form) return <Drawer title="Loading…" onClose={onClose}><ErrorBox error={error} /></Drawer>;

  const published = d.status === 'published';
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
          <div className="grid sm:grid-cols-2 gap-3">
            <Label label="Name (only you see it)"><Input value={form.name} disabled={published} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Label>
            <Label label="Service"><Select value={form.service} disabled={published} onChange={(e) => setForm({ ...form, service: e.target.value })}>{SERVICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Label>
          </div>
          <Label label="What should it do?" hint="e.g. weekday brow bookings, first-time ear piercings, the Diwali offer"><Input value={form.goal} disabled={published} maxLength={500} onChange={(e) => setForm({ ...form, goal: e.target.value })} /></Label>
          <div className="flex flex-wrap items-start gap-4">
            {d.mediaUrl && (d.mediaType === 'video'
              ? <video src={d.mediaUrl} controls playsInline className="w-48 rounded-lg border border-white/10 bg-black" />
              : <img src={d.mediaUrl} alt="The ad" className="w-48 rounded-lg border border-white/10" />)}
            <div className="text-sm space-y-2">
              {d.mediaType && <p className="text-white/60">{d.mediaType === 'video' ? `Video, ${Number(d.durationSec || 0).toFixed(1)} s` : 'Picture'}{d.mediaWidth ? `, ${d.mediaWidth}×${d.mediaHeight}` : ''}</p>}
              {!published && (
                <label className="inline-block px-4 py-2 rounded-lg text-sm font-semibold bg-white/10 border border-white/20 hover:bg-white/20 cursor-pointer">
                  {busy === 'upload' ? 'Uploading…' : d.mediaKey ? 'Replace picture or video' : 'Upload picture or video'}
                  <input type="file" accept="image/jpeg,image/png,video/mp4,video/quicktime" className="hidden" disabled={busy === 'upload'}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run('upload', () => uploadMedia(id, f), 'Uploaded.'); }} />
                </label>
              )}
              <p className="text-xs text-white/45">JPEG or PNG, or MP4/MOV video up to 250 MB. Vertical 9:16 suits Reels and Stories.</p>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="font-semibold">2. The text</h3>
          <Label label="Primary text" hint={`${form.primaryText.length} characters · the first 125 show before "more"`}>
            <Textarea rows={5} value={form.primaryText} disabled={published} maxLength={2200} onChange={(e) => setForm({ ...form, primaryText: e.target.value })} />
          </Label>
          <Label label="Headline" hint={`${form.headline.length}/40 recommended`}><Input value={form.headline} disabled={published} maxLength={100} onChange={(e) => setForm({ ...form, headline: e.target.value })} /></Label>
          {!published && <Button variant="secondary" disabled={!dirty} busy={busy === 'save'} onClick={() => run('save', save, 'Saved.')}>Save</Button>}
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">3. Review</h3>
            {!published && <Button busy={busy === 'review'} disabled={!d.mediaKey || !form.primaryText.trim()} onClick={review}>{d.review ? 'Review again' : 'Review with AI'}</Button>}
          </div>
          <p className="text-xs text-white/45">Checks Meta's rules, the first seconds, format and text against what has worked for your ads. Each review costs about ₹10{d.reviewCount ? ` · ${d.reviewCount} so far, about ₹${Math.round(d.reviewCostCents * 0.85)}` : ''}.</p>
          {busy === 'review' && <p className="text-sm text-white/60">Reviewing… this takes up to a minute.</p>}
          {d.review && <ReviewResult review={d.review} onUse={(c) => setForm({ ...form, primaryText: c.primaryText, headline: c.headline })} />}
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
    <Panel title="New ads" actions={<Button onClick={() => setAdding(!adding)}>+ New ad</Button>}>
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
              { key: 'name', label: 'Ad', render: (d) => <div><div className="font-medium">{d.name}</div><div className="text-xs text-white/50">{SERVICES.find(([k]) => k === d.service)?.[1]}{d.mediaType ? ` · ${d.mediaType}` : ''}</div></div> },
              { key: 'status', label: 'Status', render: status },
              { key: 'updatedAt', label: 'Changed', right: true, render: (d) => new Date(d.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) },
            ]} />
        )}
      </div>
      {open && <Builder id={open} onClose={() => { setOpen(null); load(); }} onChanged={load} />}
    </Panel>
  );
}
