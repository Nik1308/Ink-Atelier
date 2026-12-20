import React, { useCallback, useEffect, useState } from 'react';
import { api, refreshCounts } from '../api';
import { Badge, Button, Check, ErrorBox, Input, Label, Notice, Panel, SectionTabs, Stat, Textarea } from '../components/ui';

const n = (v) => Math.round(v || 0).toLocaleString('en-IN');
const PRI = { high: ['danger', 'Fix first'], medium: ['warn', 'Worth doing'], low: ['neutral', 'When you can'] };
const AREA = { google: 'Google', website: 'Website', ai: 'AI assistants' };
const ord = (k) => `${k}${k === 1 ? 'st' : k === 2 ? 'nd' : k === 3 ? 'rd' : 'th'}`;
const path = (u) => { try { return new URL(u).pathname; } catch { return u; } };

/** Movement in position, in words (lower is better). */
function Change({ now, before }) {
  if (now === null || before === null || before === undefined) return <span className="text-white/40">–</span>;
  const d = Math.round((before - now) * 10) / 10;
  if (Math.abs(d) < 0.5) return <span className="text-white/60">same</span>;
  return d > 0 ? <span className="text-emerald-200">▲ up {d}</span> : <span className="text-amber-200">▼ down {Math.abs(d)}</span>;
}

/** How the studio shows up on Google and in AI answers, and what to fix. Owner only. */
export default function SearchTab() {
  const [o, setO] = useState(null);
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [conn, setConn] = useState(null);
  const [section, setSection] = useState('fix');

  const load = useCallback(async () => {
    try {
      const [ov, st, c] = await Promise.all([api.get('/search/overview'), api.get('/search/settings'), api.get('/search/google')]);
      setO(ov); setS(st); setConn(c); refreshCounts();
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Back from Google's sign-in: say how it went and tidy the address bar.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('google') === 'connected') setNotice('Google Search Console connected. Press "Check now" to fetch the last 4 weeks.');
    if (q.get('google_error')) setError(new Error(q.get('google_error')));
    if (q.get('google') || q.get('google_error')) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  const connectGoogle = async () => {
    setBusy('google'); setError(null);
    try { const { url } = await api.get(`/search/google/connect?returnTo=${encodeURIComponent(window.location.origin + window.location.pathname)}`); window.location.href = url; } catch (e) { setError(e); setBusy(null); }
  };
  const disconnectGoogle = () => window.confirm('Disconnect Google Search Console? The Search numbers go back to sample data.')
    && act('google-off', async () => { setConn(await api.post('/search/google/disconnect')); }, 'Disconnected.');

  const act = async (key, fn, msg) => {
    setBusy(key); setError(null); setNotice(null);
    try { const r = await fn(); if (r?.google) setO(r); else await load(); setNotice(msg); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const save = (e) => {
    e.preventDefault();
    act('save', () => api.put('/search/settings', {
      websiteUrl: s.websiteUrl, aiCheck: s.aiCheck,
      queries: String(s.queriesText ?? s.queries.join('\n')).split('\n'),
      aiQuestions: String(s.questionsText ?? s.aiQuestions.join('\n')).split('\n'),
    }), 'Saved.');
  };

  if (!o) return <ErrorBox error={error} />;
  const g = o.google;
  const ai = o.ai;
  const pages = o.health ? o.health.results.length : 0;
  const fixFirst = o.recommendations.filter((r) => r.priority === 'high').length;
  const connection = conn && (
        <div className="rounded-2xl border border-white/15 bg-black/55 backdrop-blur-lg p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-white">
          {conn.mode === 'none' ? (
            <span><strong>Google Search Console isn't connected</strong>, so the Google numbers below are sample data. The website check and AI answers are real.</span>
          ) : (
            <span>Google Search Console: <strong>{conn.site}</strong>{conn.account ? <span className="text-white/60"> · signed in as {conn.account}</span> : <span className="text-white/60"> · service account</span>}</span>
          )}
          <span className="flex gap-2">
            {conn.mode === 'google' && <Button variant="secondary" busy={busy === 'google-off'} onClick={disconnectGoogle}>Disconnect</Button>}
            {conn.mode !== 'google' && (conn.canConnect
              ? <Button busy={busy === 'google'} onClick={connectGoogle}>Connect Google</Button>
              : <span className="text-white/50">Add the Google sign-in keys to the server first (go-live checklist)</span>)}
          </span>
        </div>
  );
  return (
    <div className="space-y-4">
      <SectionTabs label="Search sections" value={section} onChange={setSection} items={[
        ['fix', 'What to fix', fixFirst], ['google', 'Google'], ['ai', 'AI assistants'],
        ...(o.health ? [['website', 'Website check']] : []), ...(s ? [['settings', 'Settings']] : []),
      ]} />
      <ErrorBox error={error} />
      {notice && <Notice>{notice}</Notice>}

      {section === 'fix' && <Panel title="What to fix" actions={<Button variant="secondary" busy={busy === 'run'} onClick={() => act('run', () => api.post('/search/run'), 'Google data and website checked.')}>Check now</Button>}>
        {o.recommendations.length === 0 ? <p className="text-sm text-white/60">Nothing to fix right now.</p> : (
          <ul className="divide-y divide-white/10">
            {o.recommendations.map((r) => (
              <li key={r.area + r.title} className="py-3 text-sm space-y-1">
                <div className="flex flex-wrap items-center gap-2"><Badge tone={PRI[r.priority][0]}>{PRI[r.priority][1]}</Badge><Badge>{AREA[r.area]}</Badge><span className="font-medium">{r.title}</span></div>
                <p className="text-white/75">{r.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>}

      {section === 'google' && connection}
      {section === 'google' && <Panel title={`Google: last 4 weeks (to ${g.to})`}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Clicks to the website" value={n(g.totals.clicks)} />
            <Stat label="Previous 4 weeks" value={n(g.totals.previous.clicks)} />
            <Stat label="Times shown in Google" value={n(g.totals.impressions)} />
            <Stat label="Click rate" value={g.totals.impressions ? `${((100 * g.totals.clicks) / g.totals.impressions).toFixed(1)}%` : '–'} />
          </div>
          <div className="overflow-x-auto">
            <h3 className="text-sm font-semibold mb-2">Searches you track</h3>
            <table className="w-full text-sm">
              <thead><tr className="text-white/60 text-left"><th className="py-1">Search</th><th className="py-1 text-right">Position</th><th className="py-1 text-right">Change</th><th className="py-1 text-right">Shown</th><th className="py-1 text-right">Clicks</th><th className="py-1 pl-3">Page</th></tr></thead>
              <tbody>
                {g.tracked.map((t) => (
                  <tr key={t.query} className="border-t border-white/10">
                    <td className="py-1.5">{t.query}</td>
                    <td className="py-1.5 text-right tabular-nums">{t.position ?? <span className="text-white/40">not yet</span>}</td>
                    <td className="py-1.5 text-right"><Change now={t.position} before={t.previousPosition} /></td>
                    <td className="py-1.5 text-right tabular-nums">{n(t.impressions)}</td>
                    <td className="py-1.5 text-right tabular-nums">{n(t.clicks)}</td>
                    <td className="py-1.5 pl-3 text-white/60">{t.page ? path(t.page) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-white/50 mt-1">Position 1 is the top result; 1-10 is Google's first page.</p>
          </div>
        </div>
      </Panel>}

      {section === 'ai' && <Panel title="What AI assistants say" actions={<Button variant="secondary" busy={busy === 'ai'} onClick={() => act('ai', () => api.post('/search/ai-check'), 'AI answers checked.')}>{busy === 'ai' ? 'Asking (about a minute)…' : 'Ask now'}</Button>}>
        <div className="space-y-3">
          <p className="text-sm text-white/60">
            Each week Claude, with web search, is asked the questions people in Bengaluru ask. It shows whether Ink Atelier is named, who else is, and which websites the answer relied on (being listed on those helps).
            Other assistants (ChatGPT, Gemini) can answer differently.
            {ai && <> Last checked {new Date(ai.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, cost about ${(Number(ai.costCents) / 100).toFixed(2)}.</>}
          </p>
          {!ai && <p className="text-sm">Not checked yet.</p>}
          {ai && ai.results.map((r) => (
            <details key={r.question} className="rounded-xl border border-white/10 bg-black/30 p-3">
              <summary className="cursor-pointer text-sm">
                <span className="font-medium">{r.question}</span>{' '}
                {r.error ? <Badge tone="warn">Couldn't check</Badge> : r.mentioned ? <Badge tone="ok">Named{r.position ? `, ${ord(r.position)} of ${r.named.length}` : ''}</Badge> : <Badge tone="danger">Not named</Badge>}
              </summary>
              {!r.error && (
                <div className="mt-2 text-sm space-y-1 text-white/80">
                  {r.excerpt && <p>“{r.excerpt}”</p>}
                  <p><span className="text-white/50">Named: </span>{r.named.join(', ') || 'no specific places'}</p>
                  <p><span className="text-white/50">Based on: </span>{r.sources.join(', ') || 'no sources'}</p>
                  <p className="text-white/60 whitespace-pre-wrap">{r.answer}</p>
                </div>
              )}
            </details>
          ))}
        </div>
      </Panel>}

      {section === 'website' && o.health && (
        <Panel title={`Website check: ${pages} pages, ${o.health.issues} issue${o.health.issues === 1 ? '' : 's'}`}>
          <ul className="text-sm space-y-2">
            {Object.entries(o.health.results.reduce((m, r) => { r.issues.forEach((i) => { (m[i] = m[i] || []).push(path(r.url)); }); return m; }, {})).map(([issue, list]) => (
              <li key={issue}>
                <span className="font-medium">{issue}</span>
                <span className="text-white/60"> · {list.length === pages ? 'every page' : list.join(', ')}</span>
              </li>
            ))}
            {o.health.issues === 0 && <li className="text-emerald-200">All pages pass.</li>}
          </ul>
        </Panel>
      )}

      {section === 'settings' && connection}
      {section === 'settings' && s && (
        <Panel title="Search settings">
          <form onSubmit={save} className="space-y-3">
            <Label label="Website to check"><Input value={s.websiteUrl || ''} onChange={(e) => setS({ ...s, websiteUrl: e.target.value })} /></Label>
            <div className="grid md:grid-cols-2 gap-4">
              <Label label="Google searches to track (one per line)"><Textarea rows={8} value={s.queriesText ?? s.queries.join('\n')} onChange={(e) => setS({ ...s, queriesText: e.target.value })} /></Label>
              <Label label="Questions to ask AI assistants (one per line)"><Textarea rows={8} value={s.questionsText ?? s.aiQuestions.join('\n')} onChange={(e) => setS({ ...s, questionsText: e.target.value })} /></Label>
            </div>
            <Check checked={s.aiCheck} onChange={(v) => setS({ ...s, aiCheck: v })} label="Ask AI assistants every week" hint="About $0.20 a week" />
            <Button type="submit" busy={busy === 'save'}>Save</Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
