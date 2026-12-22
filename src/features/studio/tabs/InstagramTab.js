import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { Badge, Button, DataTable, Drawer, ErrorBox, Label, Notice, Panel, Pills, SectionTabs, Select, Stat, Textarea } from '../components/ui';
import { framesOf } from '../components/NewAds';

/**
 * Instagram: the studio's accounts, every post with its numbers against the account's usual, an AI check before a
 * reel is posted, and AI reviews after (at 48 hours and 7 days on their own, or any time by hand).
 */

const PRE = { post_it: ['ok', 'Post it'], small_changes: ['warn', 'Small changes'], rework: ['danger', 'Rework'] };
const POST = { strong: ['ok', 'Strong'], average: ['neutral', 'Average'], weak: ['danger', 'Weak'] };
const PRIORITY = { must: ['danger', 'Must'], should: ['warn', 'Should'], could: ['neutral', 'Could'] };
const KIND = { pre_post: 'Before posting', after_48h: 'At 48 hours', after_7d: 'At 7 days', manual: 'By hand', account: 'Account' };
const METRICS = [['reach', 'Reach'], ['views', 'Views'], ['avgWatchMs', 'Avg watch'], ['shares', 'Shares'], ['saved', 'Saves'], ['likes', 'Likes'], ['comments', 'Comments'], ['follows', 'Follows']];
const num = (k, v) => (v == null ? '–' : k === 'avgWatchMs' ? `${(v / 1000).toFixed(1)}s` : Math.round(v).toLocaleString('en-IN'));
const when = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const ratioBadge = (r) => (r == null ? null : r >= 1.3 ? <Badge tone="ok">{r.toFixed(1)}× usual</Badge> : r <= 0.7 ? <Badge tone="danger">{r.toFixed(1)}× usual</Badge> : <Badge>{r.toFixed(1)}× usual</Badge>);
const rupeesCost = (cents) => (cents ? `about ₹${Math.max(1, Math.round((cents / 100) * 85))}` : '');

function copy(text) { try { navigator.clipboard.writeText(text); } catch { /* not allowed */ } }

export default function InstagramTab({ role }) {
  const isOwner = role === 'admin';
  const [section, setSection] = useState('posts');
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(() => api.get('/instagram').then(setStatus).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  // Back from Instagram sign-in.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('instagram') === 'connected') { setNotice('Instagram account connected. Its posts are syncing now.'); setSection('accounts'); }
    if (q.get('instagram_error')) { setError(new Error(q.get('instagram_error'))); setSection('accounts'); }
    if (q.get('instagram') || q.get('instagram_error')) {
      q.delete('instagram'); q.delete('instagram_error');
      window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}`);
    }
  }, []);

  const accounts = status?.accounts ?? [];
  return (
    <div className="space-y-4">
      <SectionTabs label="Instagram sections" value={section} onChange={setSection}
        items={[['posts', 'Posts'], ['check', 'Check a reel'], ['accounts', 'Accounts']]} />
      <ErrorBox error={error} />
      {notice && <Notice>{notice}</Notice>}
      {status && accounts.length === 0 && section !== 'accounts' && (
        <Notice>No Instagram account is connected yet. <button type="button" className="underline" onClick={() => setSection('accounts')}>Connect one</button> to see your posts and reviews.</Notice>
      )}
      {section === 'posts' && <Posts accounts={accounts} />}
      {section === 'check' && <Checks accounts={accounts} aiAvailable={status?.aiAvailable} />}
      {section === 'accounts' && <Accounts status={status} isOwner={isOwner} onChanged={load} onError={setError} />}
    </div>
  );
}

// ── Accounts ───────────────────────────────────────────────

function Accounts({ status, isOwner, onChanged, onError }) {
  const [busy, setBusy] = useState(null);
  const [report, setReport] = useState(null); // { account, review }
  if (!status) return null;
  const connect = async () => {
    setBusy('connect');
    try { const { url } = await api.get(`/instagram/connect?returnTo=${encodeURIComponent(window.location.href.split('?')[0])}`); window.location.href = url; } catch (e) { onError(e); setBusy(null); }
  };
  const run = async (key, fn) => { setBusy(key); try { await fn(); } catch (e) { onError(e); } finally { setBusy(null); } };
  return (
    <Panel title="Instagram accounts" actions={isOwner && status.configured && <Button busy={busy === 'connect'} onClick={connect}>Connect an account</Button>}>
      <div className="space-y-4">
        {!status.configured && (
          <Notice>
            Instagram isn't set up on the server yet. In the Studio OS Meta app, add the <b>Instagram</b> product (API setup with Instagram login), add this redirect URL, and put the Instagram app ID and secret on the server
            (INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET):<br /><code className="text-xs break-all">{status.redirectUri}</code>
          </Notice>
        )}
        {status.accounts.length === 0 && status.configured && <p className="text-sm text-white/60">No accounts yet. Connect each of the studio's accounts: you'll sign in to Instagram once for each.</p>}
        <ul className="divide-y divide-white/10">
          {status.accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
              {a.profilePictureUrl ? <img src={a.profilePictureUrl} alt="" className="w-11 h-11 rounded-full object-cover" /> : <span className="w-11 h-11 rounded-full bg-white/10" />}
              <div className="min-w-0 flex-1">
                <div className="font-semibold">@{a.username}</div>
                <div className="text-xs text-white/55">
                  {a.followers != null ? `${a.followers.toLocaleString('en-IN')} followers · ` : ''}{a.lastSyncedAt ? `synced ${when(a.lastSyncedAt)}` : 'syncing…'}
                  {a.syncError ? <span className="text-rose-200"> · {a.syncError}</span> : ''}
                </div>
              </div>
              <Button size="sm" variant="secondary" busy={busy === `sync${a.id}`} onClick={() => run(`sync${a.id}`, async () => { await api.post(`/instagram/accounts/${a.id}/sync`); await onChanged(); })}>Sync now</Button>
              <Button size="sm" variant="secondary" disabled={!status.aiAvailable} busy={busy === `rep${a.id}`} onClick={() => run(`rep${a.id}`, async () => {
                const list = await api.get(`/instagram/accounts/${a.id}/reviews`);
                setReport({ account: a, review: list[0] || null });
              })}>What works</Button>
              {isOwner && <Button size="sm" variant="tertiary" onClick={() => { if (window.confirm(`Disconnect @${a.username}? Its posts and reviews stay; it stops syncing.`)) run(`off${a.id}`, async () => { await api.post(`/instagram/accounts/${a.id}/disconnect`); await onChanged(); }); }}>Disconnect</Button>}
            </li>
          ))}
        </ul>
        <p className="text-xs text-white/45">Posts sync every 3 hours. New posts are reviewed by AI on their own at 48 hours and 7 days (about ₹10–20 each). The AI sees frames and captions, not the audio.</p>
      </div>
      {report && (
        <Drawer title={`What works on @${report.account.username}`} onClose={() => setReport(null)}>
          <AccountReport account={report.account} review={report.review} onNew={(r) => setReport({ ...report, review: r })} onError={onError} />
        </Drawer>
      )}
    </Panel>
  );
}

function AccountReport({ account, review, onNew, onError }) {
  const [busy, setBusy] = useState(false);
  const r = review?.status === 'done' ? review.result : null;
  const run = async () => { setBusy(true); try { onNew(await api.post(`/instagram/accounts/${account.id}/review`)); } catch (e) { onError(e); } finally { setBusy(false); } };
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <p className="text-sm text-white/60 flex-1">{review ? `Made ${when(review.createdAt)}${review.costCents ? ` · ${rupeesCost(review.costCents)}` : ''}` : 'Studies the account\'s recent posts: what reaches people, what doesn\'t, and what to post next.'}</p>
        <Button busy={busy} onClick={run}>{review ? 'Make a new report' : 'Make the report'}</Button>
      </div>
      {busy && <p className="text-sm text-white/60">Reading the posts… this takes about a minute.</p>}
      {r && (
        <>
          <p className="text-sm">{r.summary}</p>
          <Section title="Works">{r.works.map((w, i) => <Point key={i} title={w.pattern} body={w.evidence} />)}</Section>
          <Section title="Doesn't work">{r.doesNotWork.map((w, i) => <Point key={i} title={w.pattern} body={w.evidence} />)}</Section>
          <Section title="When to post"><p className="text-sm text-white/80">{r.bestTimes}</p><p className="text-sm text-white/60 mt-1">{r.rhythm}</p></Section>
          <Section title="Captions"><ul className="list-disc pl-5 text-sm space-y-1 text-white/80">{r.captionHabits.map((x, i) => <li key={i}>{x}</li>)}</ul></Section>
          <Section title="Hashtags"><Tags tags={r.hashtags} /></Section>
          <Section title="Next reels to make"><ol className="list-decimal pl-5 text-sm space-y-1 text-white/80">{r.ideas.map((x, i) => <li key={i}>{x}</li>)}</ol></Section>
        </>
      )}
    </div>
  );
}

// ── Posts ──────────────────────────────────────────────────

function Posts({ accounts }) {
  const [account, setAccount] = useState('');
  const [kind, setKind] = useState('reels');
  const [posts, setPosts] = useState([]);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get(`/instagram/posts${account ? `?accountId=${account}` : ''}`).then(setPosts).catch(setError), [account]);
  useEffect(() => { load(); }, [load]);
  const shown = posts.filter((p) => kind === 'all' || (kind === 'reels' ? p.productType === 'REELS' : p.productType !== 'REELS'));
  return (
    <Panel title="Posts" actions={accounts.length > 1 && (
      <Select className="!w-48" value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Account">
        <option value="">All accounts</option>
        {accounts.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}
      </Select>
    )}>
      <ErrorBox error={error} />
      <div className="mb-3">
        <Pills label="Show" value={kind} onChange={setKind} items={[['reels', 'Reels', posts.filter((p) => p.productType === 'REELS').length], ['posts', 'Posts', posts.filter((p) => p.productType !== 'REELS').length], ['all', 'All', posts.length]]} />
      </div>
      <DataTable
        pageSize={15}
        rows={shown}
        onRowClick={(r) => setOpen(r.id)}
        empty="No posts yet. They appear once an account is connected and synced."
        columns={[
          {
            key: 'post', label: 'Post', render: (r) => (
              <div className="flex items-center gap-3 min-w-[16rem]">
                {r.thumbnailUrl ? <img src={r.thumbnailUrl} alt="" loading="lazy" className="w-10 h-14 object-cover rounded-md bg-white/5 shrink-0" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <span className="w-10 h-14 rounded-md bg-white/5 shrink-0" />}
                <div className="min-w-0">
                  <div className="truncate max-w-xs">{(r.caption || '(no caption)').split('\n')[0]}</div>
                  <div className="text-xs text-white/50">{accounts.length > 1 ? `@${r.account.username} · ` : ''}{when(r.postedAt)}</div>
                </div>
              </div>
            ),
          },
          { key: 'reach', label: 'Reach', right: true, render: (r) => num('reach', r.metrics?.reach) },
          { key: 'views', label: 'Views', right: true, render: (r) => num('views', r.metrics?.views) },
          { key: 'shares', label: 'Shares', right: true, render: (r) => num('shares', r.metrics?.shares) },
          { key: 'saved', label: 'Saves', right: true, render: (r) => num('saved', r.metrics?.saved) },
          { key: 'vs', label: 'vs usual', render: (r) => ratioBadge(r.reachRatio) },
          { key: 'review', label: 'AI review', render: (r) => r.lastReview ? <span className="flex items-center gap-1.5">{(POST[r.lastReview.verdict] || PRE[r.lastReview.verdict]) && <Badge tone={(POST[r.lastReview.verdict] || PRE[r.lastReview.verdict])[0]}>{(POST[r.lastReview.verdict] || PRE[r.lastReview.verdict])[1]}</Badge>}<span className="text-xs text-white/45">{KIND[r.lastReview.kind]}</span></span> : <span className="text-xs text-white/40">–</span> },
        ]}
      />
      {open && <PostDrawer id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </Panel>
  );
}

function PostDrawer({ id, onClose, onChanged }) {
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get(`/instagram/posts/${id}`).then(setP).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);
  const review = async () => { setBusy(true); setError(null); try { await api.post(`/instagram/posts/${id}/review`); await load(); onChanged(); } catch (e) { setError(e); } finally { setBusy(false); } };
  const reviews = (p?.reviews || []).filter((r) => r.status === 'done');
  return (
    <Drawer title={p ? `@${p.account.username} · ${when(p.postedAt)}` : 'Post'} onClose={onClose}>
      {!p ? <ErrorBox error={error} /> : (
        <div className="space-y-6">
          <ErrorBox error={error} />
          <div className="flex gap-4">
            {p.thumbnailUrl && <img src={p.thumbnailUrl} alt="" className="w-24 h-36 object-cover rounded-xl bg-white/5 shrink-0" />}
            <div className="min-w-0 space-y-2">
              <p className="text-sm whitespace-pre-line line-clamp-6">{p.caption || '(no caption)'}</p>
              {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="text-sm underline text-white/70">Open on Instagram</a>}
              {p.check && <div><Badge tone="info">Checked here before posting</Badge></div>}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {METRICS.filter(([k]) => p.metrics?.[k] != null).map(([k, label]) => (
              <div key={k} className="ia-tile p-3">
                <div className="text-xs text-white/50">{label}</div>
                <div className="text-lg font-semibold tabular-nums">{num(k, p.metrics[k])}</div>
                {p.typical?.[k] ? <div className={`text-xs ${p.metrics[k] / p.typical[k] >= 1.3 ? 'text-emerald-200' : p.metrics[k] / p.typical[k] <= 0.7 ? 'text-rose-200' : 'text-white/45'}`}>usual {num(k, p.typical[k])}</div> : null}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Button busy={busy} onClick={review}>{reviews.length ? 'Review again now' : 'Review with AI'}</Button>
            {busy && <span className="text-sm text-white/60">Reviewing… about a minute.</span>}
          </div>
          {reviews.map((r, i) => (
            <details key={r.id} open={i === 0} className="ia-tile p-4">
              <summary className="cursor-pointer text-sm font-semibold">{KIND[r.kind]} · {when(r.createdAt)}{r.costCents ? <span className="font-normal text-white/45"> · {rupeesCost(r.costCents)}</span> : ''}</summary>
              <div className="mt-4"><PostReview r={r.result} /></div>
            </details>
          ))}
        </div>
      )}
    </Drawer>
  );
}

function PostReview({ r }) {
  if (!r) return null;
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">{POST[r.verdict] && <Badge tone={POST[r.verdict][0]}>{POST[r.verdict][1]}</Badge>}<span className="text-sm text-white/60">Score {r.score}/100</span></div>
      <p className="text-sm">{r.summary}</p>
      {r.predictionCheck && <p className="text-sm text-white/70"><b>Against the check before posting:</b> {r.predictionCheck}</p>}
      <Section title="Why">{(r.reasons || []).map((x, i) => <Point key={i} title={x.reason} body={x.evidence} badge={<Badge>{x.confidence} confidence</Badge>} />)}</Section>
      <Section title="Do better next time"><Changes items={r.changes} /></Section>
      {r.fixNow?.length > 0 && <Section title="Can still do on this post"><ul className="list-disc pl-5 text-sm space-y-1 text-white/80">{r.fixNow.map((x, i) => <li key={i}>{x}</li>)}</ul></Section>}
      <CaptionBox caption={r.caption} hashtags={r.hashtags} />
      <Section title="When to post"><p className="text-sm text-white/80">{r.bestTimeToPost}</p></Section>
      <TargetingBox t={r.targeting} />
      {r.nextIdeas?.length > 0 && <Section title="Next reels"><ol className="list-decimal pl-5 text-sm space-y-1 text-white/80">{r.nextIdeas.map((x, i) => <li key={i}>{x}</li>)}</ol></Section>}
    </div>
  );
}

// ── Check a reel before posting ────────────────────────────

function Checks({ accounts, aiAvailable }) {
  const [checks, setChecks] = useState([]);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/instagram/checks').then(setChecks).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="space-y-4">
      <NewCheck accounts={accounts} aiAvailable={aiAvailable} onDone={(c) => { load(); setOpen(c.id); }} />
      <Panel title="Checked reels">
        <ErrorBox error={error} />
        <DataTable
          pageSize={10}
          rows={checks}
          onRowClick={(r) => setOpen(r.id)}
          empty="No reels checked yet."
          columns={[
            {
              key: 'reel', label: 'Reel', render: (r) => (
                <div className="flex items-center gap-3">
                  {r.cover ? <img src={r.cover} alt="" className="w-10 h-14 object-cover rounded-md shrink-0" /> : <span className="w-10 h-14 rounded-md bg-white/5 shrink-0" />}
                  <div className="min-w-0"><div className="truncate max-w-xs">{(r.caption || '(no caption)').split('\n')[0]}</div><div className="text-xs text-white/50">@{r.account.username} · {when(r.createdAt)}</div></div>
                </div>
              ),
            },
            { key: 'verdict', label: 'AI says', render: (r) => { const v = r.reviews[0]?.result?.verdict; return PRE[v] ? <Badge tone={PRE[v][0]}>{PRE[v][1]}</Badge> : <span className="text-xs text-white/40">Not reviewed</span>; } },
            { key: 'status', label: 'Posted', render: (r) => (r.post ? <Badge tone="info">Posted{r.post.metrics?.reach != null ? ` · ${num('reach', r.post.metrics.reach)} reach` : ''}</Badge> : <span className="text-xs text-white/40">Not yet</span>) },
          ]}
        />
      </Panel>
      {open && <CheckDrawer id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}

function NewCheck({ accounts, aiAvailable, onDone }) {
  const [accountId, setAccountId] = useState('');
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { if (!accountId && accounts.length) setAccountId(String(accounts[0].id)); }, [accounts, accountId]);
  const go = async () => {
    setError(null);
    try {
      setBusy('frames');
      const info = await framesOf(file);
      const form = new FormData();
      form.append('accountId', accountId); form.append('caption', caption); form.append('notes', notes);
      form.append('width', String(info.width)); form.append('height', String(info.height));
      if (info.duration) form.append('duration', String(info.duration));
      for (const f of info.frames) form.append('frame', f.blob, `frame-${f.at}.jpg`);
      setBusy('upload');
      const res = await fetch(`${API_BASE_URL}/instagram/checks`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
      const check = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(check.message || 'Upload failed');
      setBusy('review');
      await api.post(`/instagram/checks/${check.id}/review`);
      setFile(null); setCaption(''); setNotes('');
      onDone(check);
    } catch (e) { setError(e); } finally { setBusy(null); }
  };
  return (
    <Panel title="Check a reel before posting">
      <div className="space-y-4 max-w-3xl">
        <p className="text-sm text-white/60">Upload the reel and your draft caption. The AI looks at the opening seconds and frames, compares them with how this account's reels have done, and says what to change before you post. The video stays on your device; only still frames are sent. It can't hear the audio.</p>
        <ErrorBox error={error} />
        <div className="grid sm:grid-cols-2 gap-4">
          <Label label="Account it will go on">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} disabled={!accounts.length}>
              {accounts.length === 0 && <option value="">Connect an account first</option>}
              {accounts.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}
            </Select>
          </Label>
          <Label label="The reel (video)">
            <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-sm text-white/80 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-white" />
          </Label>
        </div>
        <Label label="Draft caption"><Textarea rows={4} value={caption} maxLength={2200} onChange={(e) => setCaption(e.target.value)} placeholder="The caption you plan to post, with hashtags" /></Label>
        <Label label="Anything the AI should know (optional)"><Textarea rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Trending audio, for a Diwali offer, aiming for new piercing clients" /></Label>
        <div className="flex items-center gap-3">
          <Button busy={!!busy} disabled={!file || !accountId || !aiAvailable} onClick={go}>Check with AI</Button>
          {busy && <span className="text-sm text-white/60">{busy === 'frames' ? 'Taking frames from the video…' : busy === 'upload' ? 'Uploading…' : 'Reviewing… about a minute.'}</span>}
          {!aiAvailable && <span className="text-sm text-amber-200">AI reviews need the Anthropic key on the server.</span>}
        </div>
      </div>
    </Panel>
  );
}

function CheckDrawer({ id, onClose, onChanged }) {
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get(`/instagram/checks/${id}`).then(setC).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);
  const again = async () => { setBusy(true); setError(null); try { await api.post(`/instagram/checks/${id}/review`); await load(); onChanged(); } catch (e) { setError(e); } finally { setBusy(false); } };
  const latest = (c?.reviews || []).find((r) => r.status === 'done');
  const r = latest?.result;
  const cover = r && r.coverAtSecond != null && c ? c.frames.reduce((best, f) => (Math.abs(f.at - r.coverAtSecond) < Math.abs(best.at - r.coverAtSecond) ? f : best), c.frames[0]) : null;
  return (
    <Drawer title={c ? `Reel check · @${c.account.username}` : 'Reel check'} onClose={onClose}>
      {!c ? <ErrorBox error={error} /> : (
        <div className="space-y-6">
          <ErrorBox error={error} />
          <div className="flex gap-2 overflow-x-auto pb-1">
            {c.frames.map((f) => (
              <figure key={f.at} className="shrink-0">
                <img src={f.url} alt="" className={`h-28 rounded-lg ${cover && cover.at === f.at ? 'ring-2 ring-emerald-300' : ''}`} />
                <figcaption className="text-[11px] text-white/50 text-center mt-1">{f.at}s{cover && cover.at === f.at ? ' · cover' : ''}</figcaption>
              </figure>
            ))}
          </div>
          {c.post && <Notice>Posted {when(c.post.postedAt)}. Its reviews after posting are under Posts.</Notice>}
          {!r && <p className="text-sm text-white/60">Not reviewed yet.</p>}
          {r && (
            <div className="space-y-5">
              <div className="flex items-center gap-2">{PRE[r.verdict] && <Badge tone={PRE[r.verdict][0]}>{PRE[r.verdict][1]}</Badge>}<span className="text-sm text-white/60">Score {r.score}/100 · expected reach {r.expectedReach}</span></div>
              <p className="text-sm">{r.summary}</p>
              {r.likeBestReel && r.likeBestReel !== 'none' && <p className="text-sm text-white/70"><b>Like your best reels:</b> {r.likeBestReel}</p>}
              {r.strengths?.length > 0 && <Section title="Working"><ul className="list-disc pl-5 text-sm space-y-1 text-white/80">{r.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></Section>}
              <Section title="Change before posting"><Changes items={r.changes} /></Section>
              <CaptionBox caption={r.caption} hashtags={r.hashtags} />
              <Section title="When to post"><p className="text-sm text-white/80">{r.bestTimeToPost}</p></Section>
              <Section title="Sound"><p className="text-sm text-white/80">{r.audioNote}</p></Section>
              <TargetingBox t={r.targeting} />
            </div>
          )}
          <div className="flex items-center gap-3">
            <Button variant="secondary" busy={busy} onClick={again}>{r ? 'Review again' : 'Review with AI'}</Button>
            {latest?.costCents ? <span className="text-xs text-white/45">Last review {when(latest.createdAt)} · {rupeesCost(latest.costCents)}</span> : null}
          </div>
        </div>
      )}
    </Drawer>
  );
}

// ── Pieces ────────────────────────────────────────────────

function Section({ title, children }) {
  return <section><h3 className="font-semibold mb-2">{title}</h3><div className="space-y-2">{children}</div></section>;
}

function Point({ title, body, badge }) {
  return <div className="text-sm"><div className="flex flex-wrap items-center gap-2 font-medium">{title}{badge}</div>{body && <div className="text-white/60 mt-0.5">{body}</div>}</div>;
}

function Changes({ items }) {
  if (!items?.length) return <p className="text-sm text-white/60">Nothing to change.</p>;
  return (
    <ul className="space-y-2">
      {items.map((x, i) => (
        <li key={i} className="ia-tile p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {PRIORITY[x.priority] && <Badge tone={PRIORITY[x.priority][0]}>{PRIORITY[x.priority][1]}</Badge>}
            <span className="text-xs text-white/50">{String(x.area).replace(/_/g, ' ')}{x.atSecond != null ? ` · at ${x.atSecond}s` : ''}</span>
          </div>
          <div className="mt-1">{x.change}</div>
          <div className="text-white/55 mt-0.5">{x.why}</div>
        </li>
      ))}
    </ul>
  );
}

function Tags({ tags }) {
  if (!tags?.length) return null;
  return <div className="flex flex-wrap gap-1.5">{tags.map((t) => <span key={t} className="text-xs px-2 py-1 rounded-full bg-white/10">{t.startsWith('#') ? t : `#${t}`}</span>)}</div>;
}

function CaptionBox({ caption, hashtags }) {
  const [copied, setCopied] = useState(false);
  if (!caption) return null;
  const full = `${caption}\n\n${(hashtags || []).map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ')}`.trim();
  return (
    <Section title="Suggested caption">
      <div className="ia-tile p-3 space-y-3">
        <p className="text-sm whitespace-pre-line">{caption}</p>
        <Tags tags={hashtags} />
        <Button size="sm" variant="secondary" onClick={() => { copy(full); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy caption and hashtags'}</Button>
      </div>
    </Section>
  );
}

function TargetingBox({ t }) {
  if (!t) return null;
  return (
    <Section title="If you boost it">
      <div className="ia-tile p-3 text-sm space-y-2">
        <div className="flex items-center gap-2">{t.worthBoosting ? <Badge tone="ok">Worth boosting</Badge> : <Badge>Don't boost this one</Badge>}</div>
        <p className="text-white/70">{t.why}</p>
        {t.worthBoosting && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Stat label="Age" value={`${t.ageMin}–${t.ageMax}`} />
            <Stat label="Who" value={t.gender === 'all' ? 'Everyone' : t.gender === 'women' ? 'Women' : 'Men'} />
            <Stat label="Around the studio" value={`${t.radiusKm} km`} />
            <Stat label="Budget" value={`₹${t.dailyBudgetInr}/day · ${t.days}d`} />
          </div>
        )}
        {t.worthBoosting && t.interests?.length > 0 && <div className="text-white/60">Interests: {t.interests.join(', ')}</div>}
      </div>
    </Section>
  );
}
