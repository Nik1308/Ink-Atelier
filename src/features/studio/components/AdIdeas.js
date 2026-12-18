import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, ErrorBox, Notice, Panel } from './ui';

const AREA = { tattoo: 'Tattoo', piercing: 'Piercing', pmu: 'Permanent makeup', all: 'All services' };
const when = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function CopyText({ label, text }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
      <div className="flex justify-between items-center gap-2 mb-1">
        <span className="text-xs text-white/50">{label}</span>
        <button type="button" onClick={copy} className="text-xs text-white/70 underline">{done ? 'Copied' : 'Copy'}</button>
      </div>
      <p className="text-sm">{text}</p>
    </div>
  );
}

function IdeaCard({ idea, onDismiss }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-3 min-w-0 break-words">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={idea.source === 'trend' ? 'info' : 'neutral'}>{idea.source === 'trend' ? 'Trending' : 'Proven idea'}</Badge>
            <Badge>{AREA[idea.area] || idea.area}</Badge>
          </div>
          <h3 className="font-semibold text-base break-words">{idea.title}</h3>
          <p className="text-xs text-white/60 break-words">{idea.format}</p>
        </div>
        <Button variant="secondary" className="!py-1 !px-3 text-xs" onClick={() => onDismiss(idea.key)}>Not for us</Button>
      </div>
      <ul className="text-sm text-white/80 list-disc pl-5 space-y-0.5">{idea.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      {idea.trend?.sources?.length > 0 && (
        <p className="text-xs text-white/50 break-words">
          Sources: {idea.trend.sources.map((s, i) => <React.Fragment key={s.url}>{i ? ' · ' : ''}<a className="underline" href={s.url} target="_blank" rel="noreferrer noopener">{s.title || new URL(s.url).hostname}</a></React.Fragment>)}
        </p>
      )}
      <div className="grid md:grid-cols-2 gap-3 text-sm">
        <div><span className="text-white/50 text-xs block">Show it to</span>{idea.audience}</div>
        <div><span className="text-white/50 text-xs block">Goal</span>{idea.goal}</div>
      </div>
      <div className="text-sm"><span className="text-white/50 text-xs block">Opening (first 1-2 seconds)</span>{idea.hook}</div>
      {open ? (
        <div className="space-y-3">
          <div className="text-sm">
            <span className="text-white/50 text-xs block">Shots</span>
            <ol className="list-decimal pl-5 space-y-0.5">{idea.shots.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
          <CopyText label="Caption" text={idea.caption} />
          <CopyText label="WhatsApp greeting (for click-to-WhatsApp ads)" text={idea.whatsappGreeting} />
          {idea.needs?.length > 0 && <div className="text-sm"><span className="text-white/50 text-xs block">You'll need</span>{idea.needs.join('; ')}</div>}
          {idea.policy && <p className="text-sm rounded-lg border border-amber-300/40 bg-amber-400/10 text-amber-100 p-2.5"><strong>Meta ad rules: </strong>{idea.policy}</p>}
          <button type="button" className="text-sm underline text-white/70" onClick={() => setOpen(false)}>Show less</button>
        </div>
      ) : (
        <button type="button" className="text-sm underline text-white/80" onClick={() => setOpen(true)}>Show the full brief (shots, caption, WhatsApp greeting{idea.policy ? ', ad rules' : ''})</button>
      )}
    </li>
  );
}

/** Ads worth trying that aren't running: this week's industry trends plus proven ideas, ranked for the studio. */
export default function AdIdeas() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => api.get('/ads/ideas').then(setData).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  const research = async () => {
    setBusy(true); setError(null); setNotice(null);
    try { const r = await api.post('/ads/ideas/research'); setNotice(`Found ${r.trends.length} trend(s) from ${r.searches} web searches.`); await load(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const dismiss = async (key) => { try { await api.post(`/ads/ideas/${encodeURIComponent(key)}/dismiss`); await load(); } catch (e) { setError(e); } };

  const r = data?.research;
  const failed = data?.lastAttempt?.status === 'failed' ? data.lastAttempt : null;
  return (
    <Panel title="Ad ideas we're not running yet" actions={<Button variant="secondary" busy={busy} onClick={research}>{busy ? 'Researching (about a minute)…' : 'Research trends now'}</Button>}>
      <div className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <p className="text-sm text-white/60">
          Every week the assistant searches the web for what's trending in tattoos, piercing and permanent makeup (India and Bengaluru first), and turns it into ad briefs.
          They're ranked with proven ideas by what you sell, where your money comes from, the season, and what's already running. Prices come from your catalog.
          {r && <> Last research: {when(r.at)}, {r.searches} searches, about ${(r.costCents / 100).toFixed(2)}.{!r.fresh && ' (More than 3 weeks old, so trend ideas are hidden until the next run.)'}</>}
        </p>
        {failed && <p className="text-sm text-amber-200">The last research on {when(failed.createdAt)} didn't work ({failed.error}). It will try again tomorrow; the ideas below still apply.</p>}
        {data && (
          <ul className="space-y-4">
            {data.ideas.map((i) => <IdeaCard key={i.key} idea={i} onDismiss={dismiss} />)}
          </ul>
        )}
        {data?.alreadyRunning?.length > 0 && <p className="text-xs text-white/50">Already running, so not suggested: {data.alreadyRunning.join(', ')}.</p>}
      </div>
    </Panel>
  );
}
