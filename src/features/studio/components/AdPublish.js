import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Button, ErrorBox, Input, Label, Select, Textarea } from './ui';
import { DatePicker } from './DatePicker';

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const PLACES = [['fb_feed', 'Facebook Feed'], ['fb_story', 'Facebook Stories'], ['fb_reels', 'Facebook Reels'], ['ig_feed', 'Instagram Feed'], ['ig_story', 'Instagram Stories'], ['ig_reels', 'Instagram Reels'], ['ig_explore', 'Instagram Explore']];
const BUTTONS = [['BOOK_NOW', 'Book now'], ['LEARN_MORE', 'Learn more'], ['CONTACT_US', 'Contact us'], ['SIGN_UP', 'Sign up'], ['GET_OFFER', 'Get offer']];
/** Buttons on an ad that opens a WhatsApp chat (all open the chat; only the wording differs). */
const WA_BUTTONS = [['WHATSAPP_MESSAGE', 'Send WhatsApp message'], ['BOOK_NOW', 'Book now'], ['LEARN_MORE', 'Learn more'], ['GET_QUOTE', 'Get quote'], ['CONTACT_US', 'Contact us'], ['GET_OFFER', 'Get offer'], ['SHOP_NOW', 'Shop now'], ['ORDER_NOW', 'Order now'], ['SIGN_UP', 'Sign up'], ['APPLY_NOW', 'Apply now'], ['SUBSCRIBE', 'Subscribe']];
const PREVIEW_FORMATS = [['INSTAGRAM_STANDARD', 'Instagram feed'], ['INSTAGRAM_STORY', 'Story'], ['INSTAGRAM_REELS', 'Reels'], ['MOBILE_FEED_STANDARD', 'Facebook feed']];

/** The greeting and replies used on the last published ad, to start the next one from (this browser only). */
const GREETING_KEY = 'ia.adGreeting';
function lastGreeting() {
  try {
    const g = JSON.parse(localStorage.getItem(GREETING_KEY) || 'null');
    if (!g || typeof g.text !== 'string' || !Array.isArray(g.questions)) return null;
    const four = (a) => [0, 1, 2, 3].map((i) => (typeof a?.[i] === 'string' ? a[i] : ''));
    return { on: true, text: g.text, questions: four(g.questions), answers: four(g.answers) };
  } catch { return null; }
}

const fmtSize = (n) => (n == null ? '' : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M people` : n >= 1e3 ? `${Math.round(n / 1e3)}K people` : `${n} people`);

/**
 * "Suggest targeting": AI researches who books this service and what targeting works (with sources), weighs it
 * against the studio's own ad sets, and offers ages, gender, distance and real Meta interests to apply in one click.
 */
function TargetingAdvisor({ draft, studioLocation, onApply }) {
  const [t, setT] = useState(draft.targetingSuggestion || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(false);
  const run = async () => {
    setBusy(true); setError(null); setApplied(false);
    try { setT(await api.post(`/ads/drafts/${draft.id}/suggest-targeting`)); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-medium">Suggest targeting</div>
          <div className="text-xs text-white/50">AI researches who books {draft.service === 'pmu' ? 'permanent makeup' : draft.service === 'general' ? 'this kind of service' : draft.service + 's'} and what targeting works, and checks it against your own past ads. About ₹10–20, takes up to a minute.</div>
        </div>
        <Button variant="secondary" busy={busy} onClick={run}>{t ? 'Suggest again' : 'Suggest targeting'}</Button>
      </div>
      {busy && <p className="text-sm text-white/60">Researching… this takes up to a minute.</p>}
      <ErrorBox error={error} />
      {t && !busy && (
        <div className="space-y-3 text-sm">
          <p className="text-white/85">{t.summary}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-white/80">
            <span><span className="text-white/50">Ages </span>{t.ageMin}–{t.ageMax}</span>
            <span><span className="text-white/50">Gender </span>{t.gender === 'all' ? 'All' : t.gender === 'women' ? 'Women' : 'Men'}</span>
            <span><span className="text-white/50">Distance </span>{t.radiusKm} km around the studio{!studioLocation && ' (set the map location to use it)'}</span>
            <span><span className="text-white/50">Advantage+ audience </span>{t.advantageAudience ? 'On' : 'Off'}</span>
          </div>
          {t.interests.length > 0 && (
            <ul className="space-y-1">
              {t.interests.map((i) => (
                <li key={i.id}><span className="inline-block rounded-full bg-white/10 px-2 py-0.5 mr-2">{i.name}</span><span className="text-xs text-white/50">{fmtSize(i.size)}{i.why ? ` · ${i.why}` : ''}</span></li>
              ))}
            </ul>
          )}
          {t.notFound?.length > 0 && <p className="text-xs text-white/50">Left out (not a Meta interest, or too few people): {t.notFound.join(', ')}</p>}
          {t.fromOwnAds && <p className="text-xs text-white/70"><span className="text-white/50">From your own ads: </span>{t.fromOwnAds}</p>}
          {t.notes?.length > 0 && <ul className="list-disc pl-5 text-xs text-white/70 space-y-0.5">{t.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {t.sources?.length > 0 && (
            <details className="text-xs text-white/50"><summary className="cursor-pointer">Sources ({t.sources.length})</summary>
              <ul className="mt-1 space-y-0.5">{t.sources.map((x) => <li key={x.url}><a className="underline hover:text-white" href={x.url} target="_blank" rel="noopener noreferrer">{x.title || x.url}</a></li>)}</ul>
            </details>
          )}
          <div className="flex items-center gap-3">
            <Button onClick={() => { onApply(t); setApplied(true); }}>Use these settings</Button>
            {applied && <span className="text-xs text-emerald-300">Applied below; adjust anything before publishing.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** The ad as Meta will show it, before publishing: the media, text and chosen button, in each placement. */
function PublishPreview({ draftId, body }) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState('INSTAGRAM_STANDARD');
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);
  const key = JSON.stringify(body);
  useEffect(() => {
    if (!open) return;
    setP(null); setError(null);
    api.post(`/ads/drafts/${draftId}/preview`, { ...JSON.parse(key), format }).then(setP).catch(setError);
  }, [open, format, draftId, key]);
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Preview the ad</Button>;
  return (
    <section className="space-y-3 rounded-xl border border-white/10 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Preview <span className="font-normal text-white/50">(as Meta will show it; nothing is published)</span></h4>
        <div className="inline-flex rounded-lg border border-white/20 overflow-hidden text-xs" role="group" aria-label="Placement">
          {PREVIEW_FORMATS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={format === k} onClick={() => setFormat(k)}
              className={`px-2.5 py-1.5 ${format === k ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="flex justify-center rounded-xl bg-white/5 p-3 min-h-[200px]">
        {!p && !error && <p className="self-center text-sm text-white/50">Asking Meta for the preview… (a video is sent to Meta the first time, which can take a minute)</p>}
        {error && <ErrorBox error={error} />}
        {p && !p.src && <p className="self-center text-sm text-white/60 text-center max-w-sm">No preview in test mode. Connect the ad account to see the real ad.</p>}
        {p?.src && (
          <iframe title="Ad preview" src={p.src} width={p.width} height={p.height} className="rounded-lg bg-white max-w-full" style={{ border: 0 }}
            sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="no-referrer" />
        )}
      </div>
      <div className="flex justify-between items-center">
        <p className="text-xs text-white/50">Change the button or text above and it updates here.</p>
        <button type="button" className="text-xs underline text-white/60 hover:text-white" onClick={() => setOpen(false)}>Hide preview</button>
      </div>
    </section>
  );
}
const GOAL_HELP = {
  whatsapp: 'People tap the ad and start a WhatsApp chat with the studio. Best for bookings.',
  reach: 'Shown to as many people nearby as possible. Good for a new offer or the studio name; fewer chats.',
  video_views: 'Shown to people likely to watch the video (15 s or to the end).',
  engagement: 'Shown to people likely to like, comment and share. Grows the post; few chats.',
  website: 'People tap through to a page on your website.',
};

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-white/10 p-4 space-y-3">
      <h4 className="text-sm font-semibold uppercase tracking-wide text-white/70">{title}</h4>
      {children}
    </section>
  );
}

function Seg({ value, onChange, options, disabled }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-white/20 overflow-hidden text-sm">
      {options.map(([k, l, off]) => (
        <button key={k} type="button" disabled={disabled || off} aria-pressed={value === k} onClick={() => onChange(k)}
          className={`px-3 py-1.5 disabled:opacity-40 ${value === k ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{l}</button>
      ))}
    </div>
  );
}

/** Interest search (Meta's detailed targeting) with chosen interests as chips. */
function Interests({ value, onChange }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return undefined; }
    const t = setTimeout(() => api.get(`/ads/drafts/interests?q=${encodeURIComponent(q.trim())}`).then(setFound).catch(() => setFound([])), 300);
    return () => clearTimeout(t);
  }, [q]);
  const add = (i) => { if (!value.some((x) => x.id === i.id)) onChange([...value, { id: i.id, name: i.name }]); setQ(''); setFound([]); };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {value.map((i) => (
          <span key={i.id} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-sm">
            {i.name}<button type="button" aria-label={`Remove ${i.name}`} className="text-white/60 hover:text-white" onClick={() => onChange(value.filter((x) => x.id !== i.id))}>✕</button>
          </span>
        ))}
      </div>
      <div className="relative">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search interests, e.g. tattoo, piercing, makeup" aria-label="Search interests" />
        {found.length > 0 && (
          <ul className="absolute z-30 mt-1 w-full rounded-lg border border-white/15 bg-neutral-900 shadow-xl max-h-64 overflow-auto">
            {found.map((i) => (
              <li key={i.id}><button type="button" onClick={() => add(i)} className="w-full text-left px-3 py-2 text-sm hover:bg-white/10">
                {i.name} <span className="text-white/45">{i.path ? `· ${i.path}` : ''}{i.size ? ` · about ${Number(i.size).toLocaleString('en-IN')} people` : ''}</span>
              </button></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * Publishing a new ad with the settings Meta Ads Manager has: campaign (goal, budget, bidding), ad set (WhatsApp
 * number, schedule, audience, placements) and ad (names, identity, button, WhatsApp greeting). Setups can be saved
 * and reused.
 */
export default function AdPublish({ draft, onDone, setError }) {
  const [data, setData] = useState(null);
  const [plan, setPlan] = useState(null);
  const [from, setFrom] = useState('review');
  const [mode, setMode] = useState('new');
  const [sets, setSets] = useState(null);
  const [adsetId, setAdsetId] = useState('');
  const [button, setButton] = useState('WHATSAPP_MESSAGE');
  const [names, setNames] = useState({ campaign: draft.name, adset: '', ad: draft.name });
  const [waChoice, setWaChoice] = useState('page');
  const [greeting, setGreeting] = useState(() => lastGreeting() ?? { on: false, text: 'Hi! Thanks for messaging Ink Atelier. How can we help?', questions: ['What are your prices?', 'Can I book a slot?', '', ''], answers: ['', '', '', ''] });
  const [presetName, setPresetName] = useState('');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(null);

  const load = () => api.get(`/ads/drafts/${draft.id}/setup`).then((r) => { setData(r); setPlan((p) => p ?? r.plan); }).catch(setError);
  useEffect(() => { load(); }, [draft.id, draft.reviewedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (mode === 'existing' && !sets) api.get('/ads/drafts/adsets').then((s) => { setSets(s); setAdsetId(s.find((x) => x.status === 'ACTIVE')?.id || s[0]?.id || ''); }).catch(setError);
  }, [mode, sets, setError]);
  if (!data || !plan) return <p className="text-sm text-white/50">Loading the setup…</p>;

  const ctx = data.context;
  const set = (patch) => setPlan({ ...plan, ...patch });
  const fromIg = ctx.source === 'instagram';
  const days = plan.endMode === 'days' ? Number(plan.days) || 0 : plan.endMode === 'date' && plan.endDate ? Math.max(1, Math.round((new Date(`${plan.endDate}T23:59:00`) - (plan.startAt ? new Date(plan.startAt) : new Date())) / 86400000)) : null;
  const perDay = plan.budgetType === 'daily' ? Number(plan.amount) || 0 : days ? (Number(plan.amount) || 0) / days : 0;
  const total = plan.budgetType === 'daily' ? (days ? perDay * days : null) : Number(plan.amount) || 0;
  const mustLeft = (draft.review?.issues || []).filter((i) => i.severity === 'must').length;

  const choose = (key) => {
    setFrom(key);
    if (key === 'review') setPlan({ ...data.plan });
    else { const p = data.presets.find((x) => String(x.id) === key); if (p) setPlan({ ...data.plan, ...p.plan, instagramUserId: data.plan.instagramUserId }); }
  };
  const savePreset = async () => {
    if (!presetName.trim()) return;
    setBusy('preset'); setError(null);
    try { const p = await api.post('/ads/drafts/presets', { name: presetName, plan }); await load(); setFrom(String(p.id)); setPresetName(''); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const deletePreset = async () => {
    const p = data.presets.find((x) => String(x.id) === from);
    if (!p || !window.confirm(`Delete the saved setup "${p.name}"?`)) return;
    try { await api.del(`/ads/drafts/presets/${p.id}`); await load(); setFrom('review'); } catch (e) { setError(e); }
  };
  const publish = async () => {
    if (mustLeft && !window.confirm(`The last review found ${mustLeft} thing${mustLeft === 1 ? '' : 's'} that must be fixed. Publish anyway?`)) return;
    if (active && !window.confirm('The ad will start spending straight away. Continue?')) return;
    setBusy('publish'); setError(null);
    const whatsappNumber = plan.goal !== 'whatsapp' || waChoice === 'page' ? null : waChoice === 'usual' ? ctx.usualWhatsApp : plan.whatsappNumber;
    const body = mode === 'new'
      ? { mode, active, plan: { ...plan, whatsappNumber }, names, greeting: greeting.on && plan.goal === 'whatsapp' ? { text: greeting.text, questions: greeting.questions, answers: greeting.answers } : null }
      : { mode, adsetId, active, button };
    try {
      const res = await api.post(`/ads/drafts/${draft.id}/publish`, body);
      if (body.greeting) { try { localStorage.setItem(GREETING_KEY, JSON.stringify(greeting)); } catch { /* not kept; fine */ } }
      onDone(res);
    } catch (e) { setError(e); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      <Seg value={mode} onChange={setMode} options={[['new', 'New campaign'], ['existing', 'Into an existing ad set']]} />

      {mode === 'existing' ? (
        !sets ? <p className="text-sm text-white/50">Loading ad sets…</p> : (
          <Label label="Ad set" hint="The ad takes that ad set's goal, audience and budget as they are.">
            <Select value={adsetId} onChange={(e) => setAdsetId(e.target.value)}>
              {sets.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.campaignName} · {s.status === 'ACTIVE' ? 'running' : 'paused'}{s.dailyBudget ? ` · ${rupees(s.dailyBudget)}/day` : ''}</option>)}
            </Select>
          </Label>
        )
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <Label label="Start from">
              <Select className="!w-72" value={from} onChange={(e) => choose(e.target.value)}>
                <option value="review">{draft.review ? 'Recommended by the review' : 'Recommended settings'}</option>
                {data.presets.map((p) => <option key={p.id} value={String(p.id)}>Saved: {p.name}</option>)}
              </Select>
            </Label>
            {from !== 'review' && <button type="button" className="text-sm underline text-white/60 hover:text-white mb-2" onClick={deletePreset}>Delete this saved setup</button>}
          </div>
          {from === 'review' && data.why && <p className="text-sm text-white/80"><span className="text-white/50">Why: </span>{data.why}</p>}

          <Section title="Campaign">
            <Label label="Campaign name"><Input value={names.campaign} onChange={(e) => setNames({ ...names, campaign: e.target.value })} /></Label>
            <div className="space-y-2">
              <span className="block text-sm text-white/80">Goal</span>
              <div className="grid sm:grid-cols-2 gap-2">
                {ctx.goals.map((g) => {
                  const off = g.videoOnly && ctx.mediaType !== 'video';
                  return (
                    <button key={g.key} type="button" disabled={off} onClick={() => set({ goal: g.key })} aria-pressed={plan.goal === g.key}
                      className={`text-left rounded-lg border p-3 disabled:opacity-40 ${plan.goal === g.key ? 'border-white bg-white/10' : 'border-white/15 hover:bg-white/5'}`}>
                      <span className="block text-sm font-medium">{g.label}</span>
                      <span className="block text-xs text-white/55 mt-0.5">{off ? 'Needs a video ad' : GOAL_HELP[g.key]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Label label="Budget on"><Seg value={plan.budgetLevel} onChange={(v) => set({ budgetLevel: v })} options={[['adset', 'Ad set'], ['campaign', 'Campaign (Advantage)']]} /></Label>
              <Label label="Budget type"><Seg value={plan.budgetType} onChange={(v) => set({ budgetType: v, ...(v === 'lifetime' && plan.endMode === 'none' ? { endMode: 'days' } : {}) })} options={[['daily', 'Daily'], ['lifetime', 'Total (lifetime)']]} /></Label>
              <Label label={plan.budgetType === 'daily' ? 'Daily budget (₹)' : 'Total budget (₹)'} hint={`Your limit is ${rupees(ctx.maxDailyBudget)} a day`}>
                <Input className="!w-40" type="number" min="100" value={plan.amount} onChange={(e) => set({ amount: e.target.value })} />
              </Label>
              <Label label="Bid strategy">
                <Select value={plan.bidStrategy} onChange={(e) => set({ bidStrategy: e.target.value })}>
                  <option value="lowest">Highest volume (lowest cost, recommended)</option>
                  <option value="cost_cap">Cost per result goal</option>
                  <option value="bid_cap">Bid cap</option>
                </Select>
              </Label>
              {plan.bidStrategy !== 'lowest' && (
                <Label label={plan.bidStrategy === 'cost_cap' ? 'Cost per result goal (₹)' : 'Bid cap (₹)'} hint={plan.bidStrategy === 'cost_cap' ? 'Meta aims to keep the average cost per chat (or result) around this' : 'The most Meta may bid in any auction'}>
                  <Input className="!w-40" type="number" min="1" value={plan.bidAmount ?? ''} onChange={(e) => set({ bidAmount: e.target.value })} />
                </Label>
              )}
            </div>
          </Section>

          <Section title="Ad set">
            <Label label="Ad set name" hint="Empty: named after the ad, ages and area"><Input value={names.adset} onChange={(e) => setNames({ ...names, adset: e.target.value })} /></Label>
            {plan.goal === 'whatsapp' && (
              <div className="space-y-2">
                <Label label="WhatsApp number for chats">
                  <Select value={waChoice} onChange={(e) => setWaChoice(e.target.value)}>
                    <option value="page">The number linked to the Ink Atelier Facebook Page (recommended)</option>
                    {ctx.usualWhatsApp && <option value="usual">Your usual WhatsApp number {ctx.usualWhatsApp}</option>}
                    <option value="other">Another number…</option>
                  </Select>
                </Label>
                {waChoice === 'other' && <Input className="!w-60" value={plan.whatsappNumber || ''} onChange={(e) => set({ whatsappNumber: e.target.value })} placeholder="+919876543210" />}
                <p className="text-xs text-white/50">Chats go to the WhatsApp Business number linked to your Facebook Page (Page settings → Linked accounts). A number chosen here must also be linked there, or Meta refuses the ad.</p>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <Label label="Start" hint="Empty: as soon as it's published (or switched on)">
                <Input type="datetime-local" value={plan.startAt ? plan.startAt.slice(0, 16) : ''} onChange={(e) => set({ startAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              </Label>
              <div className="space-y-2">
                <span className="block text-sm text-white/80">End</span>
                <Seg value={plan.endMode} onChange={(v) => set({ endMode: v })} options={[['days', 'After some days'], ['date', 'On a date'], ['none', 'No end', plan.budgetType === 'lifetime']]} />
                {plan.endMode === 'days' && <span className="flex items-center gap-2 text-sm"><Input className="!w-24" type="number" min="1" max="90" value={plan.days ?? ''} onChange={(e) => set({ days: e.target.value })} /> days</span>}
                {plan.endMode === 'date' && <DatePicker className="!w-48" value={plan.endDate || ''} onChange={(v) => set({ endDate: v })} clearable />}
              </div>
            </div>
            <TargetingAdvisor draft={draft} studioLocation={ctx.studioLocation} onApply={(t) => set({
              ageMin: t.ageMin, ageMax: t.ageMax, gender: t.gender, advantageAudience: t.advantageAudience,
              interests: t.interests.map((i) => ({ id: i.id, name: i.name })),
              ...(ctx.studioLocation ? { location: 'studio', radiusKm: t.radiusKm } : {}),
            })} />
            <div className="space-y-2">
              <span className="block text-sm text-white/80">Location</span>
              <div className="flex flex-wrap items-center gap-3">
                <Seg value={plan.location} onChange={(v) => set({ location: v })} options={[['studio', 'Around the studio', !ctx.studioLocation], ['city', 'All of Bengaluru']]} />
                {plan.location === 'studio' && <span className="flex items-center gap-2 text-sm"><Input className="!w-24" type="number" min="1" max="80" value={plan.radiusKm} onChange={(e) => set({ radiusKm: e.target.value })} /> km</span>}
              </div>
              {!ctx.studioLocation && <p className="text-xs text-amber-200">Set the studio's map location in Settings → Studio details to show ads around the studio.</p>}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Label label="Age"><span className="flex items-center gap-2"><Input className="!w-20" type="number" min="18" max="64" value={plan.ageMin} onChange={(e) => set({ ageMin: e.target.value })} /> to <Input className="!w-20" type="number" min="19" max="65" value={plan.ageMax} onChange={(e) => set({ ageMax: e.target.value })} /></span></Label>
              <Label label="Gender"><Seg value={plan.gender} onChange={(v) => set({ gender: v })} options={[['all', 'All'], ['women', 'Women'], ['men', 'Men']]} /></Label>
            </div>
            <Label label="Detailed targeting (interests)" hint="Empty: everyone in the area and ages above"><Interests value={plan.interests || []} onChange={(v) => set({ interests: v })} /></Label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!plan.advantageAudience} onChange={(e) => set({ advantageAudience: e.target.checked })} />
              <span>Advantage+ audience: let Meta also show it to people outside the ages and interests above when it expects better results <span className="text-white/50">(the area always stays)</span></span></label>
            <div className="space-y-2">
              <span className="block text-sm text-white/80">Placements</span>
              <Seg value={plan.placements === 'advantage' ? 'advantage' : 'manual'} onChange={(v) => set({ placements: v === 'advantage' ? 'advantage' : ['ig_feed', 'ig_story', 'ig_reels', 'fb_feed'] })} options={[['advantage', 'Advantage+ (Meta chooses, recommended)'], ['manual', 'Choose']]} />
              {plan.placements !== 'advantage' && (
                <div className="grid sm:grid-cols-2 gap-1">
                  {PLACES.map(([k, l]) => (
                    <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={plan.placements.includes(k)} onChange={(e) => set({ placements: e.target.checked ? [...plan.placements, k] : plan.placements.filter((x) => x !== k) })} /> {l}</label>
                  ))}
                </div>
              )}
            </div>
          </Section>

          <Section title="Ad">
            <Label label="Ad name"><Input value={names.ad} onChange={(e) => setNames({ ...names, ad: e.target.value })} /></Label>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div><span className="block text-white/80 mb-1">Facebook Page</span><span className="text-white/70">Ink Atelier</span></div>
              <Label label="Instagram account">
                {fromIg
                  ? <span className="text-white/70">@{ctx.instagramAccounts.find((a) => a.id === plan.instagramUserId)?.username ?? 'the post\'s account'} (the post's own account)</span>
                  : <Select value={plan.instagramUserId || ''} onChange={(e) => set({ instagramUserId: e.target.value || null })}>{ctx.instagramAccounts.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}</Select>}
              </Label>
            </div>
            {plan.goal === 'website' ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <Label label="Website address"><Input value={plan.websiteUrl || ''} onChange={(e) => set({ websiteUrl: e.target.value })} placeholder="https://inkatelier.in/book" /></Label>
                <Label label="Button"><Select value={plan.websiteButton || 'BOOK_NOW'} onChange={(e) => set({ websiteButton: e.target.value })}>{BUTTONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Label>
              </div>
            ) : (
              <Label label="Button on the ad" hint="Whichever you choose, tapping it opens a WhatsApp chat with the studio.">
                <Select className="!w-64" value={plan.whatsappButton || 'WHATSAPP_MESSAGE'} onChange={(e) => set({ whatsappButton: e.target.value })}>{WA_BUTTONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              </Label>
            )}
            {plan.goal === 'whatsapp' ? (
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={greeting.on} onChange={(e) => setGreeting({ ...greeting, on: e.target.checked })} /> Greeting message, sent automatically when someone taps the button</label>
                {greeting.on && (
                  <div className="space-y-2 pl-6">
                    <Textarea rows={3} maxLength={300} value={greeting.text} onChange={(e) => setGreeting({ ...greeting, text: e.target.value })} aria-label="Greeting" />
                    <p className="text-xs text-white/40 text-right">{greeting.text.length}/300</p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {greeting.questions.map((q, i) => (
                        <div key={i} className="space-y-1.5 rounded-lg border border-white/10 p-2">
                          <Input maxLength={80} value={q} placeholder={`Quick question ${i + 1}`} aria-label={`Quick question ${i + 1}`}
                            onChange={(e) => setGreeting({ ...greeting, questions: greeting.questions.map((x, j) => (j === i ? e.target.value : x)) })} />
                          <Textarea rows={2} maxLength={300} value={greeting.answers[i]} disabled={!q.trim()} aria-label={`Automatic reply to quick question ${i + 1}`}
                            placeholder={q.trim() ? 'Automatic reply (optional)' : 'Type a question first'}
                            onChange={(e) => setGreeting({ ...greeting, answers: greeting.answers.map((x, j) => (j === i ? e.target.value : x)) })} />
                          {greeting.answers[i] && <p className="text-[11px] text-white/40 text-right">{greeting.answers[i].length}/300</p>}
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-white/50">Shown in WhatsApp as soon as someone taps the ad, before they type. Quick questions (optional, up to 4) appear as buttons; tapping one sends it to you, and its automatic reply (if written) is sent back straight away. Leave a reply empty to answer it yourself.</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-white/50">A WhatsApp greeting message can be added when the goal is <b>WhatsApp chats</b>.</p>
            )}
          </Section>

          <p className="text-sm text-white/70">
            About {rupees(perDay)} a day{total ? `, ${rupees(total)} in all` : ', with no end date'}{perDay > ctx.maxDailyBudget ? <span className="text-amber-200"> (over your daily limit)</span> : ''}.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <Label label="Save this setup to reuse"><Input className="!w-64" value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="e.g. Piercing · 18-35 · 8 km" /></Label>
            <Button variant="secondary" busy={busy === 'preset'} disabled={!presetName.trim()} onClick={savePreset}>Save setup</Button>
          </div>
        </>
      )}

      {mode === 'existing' && sets && (
        <Label label="Button on the ad" hint="Tapping it opens a WhatsApp chat with the studio.">
          <Select className="!w-64" value={button} onChange={(e) => setButton(e.target.value)}>{WA_BUTTONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Label>
      )}

      <PublishPreview draftId={draft.id} body={mode === 'new'
        // Only what changes how the ad looks, so typing a budget doesn't ask Meta again.
        ? { plan: { goal: plan.goal, whatsappButton: plan.whatsappButton, websiteButton: plan.websiteButton, websiteUrl: plan.websiteUrl, instagramUserId: plan.instagramUserId, budgetLevel: 'adset', budgetType: 'daily', amount: 0, ageMin: 18, ageMax: 65, radiusKm: 10, placements: 'advantage' } }
        : { button }} />

      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Start running straight away (otherwise it's created paused for you to check in Ads Manager)</label>
      {mustLeft > 0 && <p className="text-xs text-amber-200">The last review found {mustLeft} must-fix issue{mustLeft === 1 ? '' : 's'}. Fix and review again before publishing.</p>}
      <Button busy={busy === 'publish'} disabled={mode === 'existing' && !adsetId} onClick={publish}>Publish to Meta</Button>
    </div>
  );
}
