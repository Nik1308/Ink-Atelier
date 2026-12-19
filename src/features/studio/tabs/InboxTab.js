import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiArrowLeft, FiGlobe, FiInbox, FiSearch, FiSend } from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { api } from '../api';
import { Badge, Button, ErrorBox, Textarea } from '../components/ui';
import { formatPhone } from '../components/PhoneInput';
import { MESSAGE_LABEL } from '../components/MessageLog';

const REASON = {
  custom_tattoo_quote: 'Tattoo quote', medical_question: 'Medical question', complaint: 'Complaint', payment_or_discount: 'Payment or discount',
  appointment_help: 'Appointment help', under_18: 'Under 18', other: 'Needs a person', assistant_not_configured: 'Assistant off', daily_limit: 'Assistant limit reached', assistant_error: 'Assistant error',
};
const reasonLabel = (r) => (r ? REASON[r.split(':')[0]] || 'Needs a person' : null);
const TZ = 'Asia/Kolkata';
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const time = (d) => new Date(d).toLocaleTimeString('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
/** "10:06 pm" today, "Yesterday", "Mon", or "12 Dec" further back. */
function shortWhen(d) {
  const days = Math.round((new Date(dayKey(new Date())) - new Date(dayKey(d))) / 86400000);
  if (days <= 0) return time(d);
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(d).toLocaleDateString('en-IN', { timeZone: TZ, weekday: 'short' });
  return new Date(d).toLocaleDateString('en-IN', { timeZone: TZ, day: 'numeric', month: 'short' });
}
function dayLabel(d) {
  const days = Math.round((new Date(dayKey(new Date())) - new Date(dayKey(d))) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-IN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
}
const chatName = (c) => (c.channel === 'whatsapp' ? c.name || formatPhone(c.phone) : c.name || `Website visitor #${c.id}`);
const initials = (c) => {
  if (!c.name) return null;
  const parts = c.name.trim().split(/\s+/);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};
const TABS = [['all', 'All'], ['unread', 'Unread'], ['needs', 'Needs a person']];

function Avatar({ c, size = 'w-10 h-10' }) {
  const ini = initials(c);
  return (
    <span className={`relative ${size} shrink-0 rounded-full bg-white/10 flex items-center justify-center text-sm font-semibold text-white/80`}>
      {ini || (c.channel === 'whatsapp' ? <FaWhatsapp className="text-lg" /> : <FiGlobe className="text-lg" />)}
      {ini && (
        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-neutral-950 flex items-center justify-center text-[10px] text-white/70">
          {c.channel === 'whatsapp' ? <FaWhatsapp /> : <FiGlobe />}
        </span>
      )}
    </span>
  );
}

/** WhatsApp and website chats in one place, like a messaging app: the list on the left, the open chat on the right. */
export default function InboxTab() {
  const [list, setList] = useState(null);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/concierge/inbox?filter=all').then(setList).catch(setError), []);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);

  const counts = useMemo(() => ({
    all: list?.length || 0,
    unread: (list || []).filter((c) => c.unread).length,
    needs: (list || []).filter((c) => c.needsHuman && c.mode !== 'closed').length,
  }), [list]);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return (list || []).filter((c) => (tab === 'unread' ? c.unread : tab === 'needs' ? c.needsHuman && c.mode !== 'closed' : true))
      .filter((c) => !words || [c.name, c.phone, formatPhone(c.phone || ''), c.messages[0]?.text].join(' ').toLowerCase().includes(words));
  }, [list, tab, q]);
  const choose = (c) => { setOpen(c.id); setList((l) => l.map((x) => (x.id === c.id ? { ...x, unread: false } : x))); };

  return (
    <div className="rounded-2xl border border-white/10 bg-black/40 overflow-hidden flex h-[calc(100vh-7.5rem)] min-h-[480px]">
      {/* Chat list */}
      <aside className={`${open ? 'hidden md:flex' : 'flex'} w-full md:w-80 lg:w-96 shrink-0 flex-col border-r border-white/10`}>
        <div className="p-3 space-y-3 border-b border-white/10">
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, number or message" aria-label="Search chats"
              className="w-full rounded-xl bg-white/5 border border-white/10 pl-9 pr-3 py-2 text-sm text-white placeholder-white/40 focus:outline-none focus:border-white/25" />
          </div>
          <div className="flex gap-1" role="tablist" aria-label="Show">
            {TABS.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 ${tab === k ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'}`}>
                {l}
                {k !== 'all' && counts[k] > 0 && (
                  <span className={`min-w-[1.1rem] h-[1.1rem] px-1 rounded-full text-[10px] flex items-center justify-center ${k === 'unread' ? 'bg-emerald-400 text-black' : 'bg-amber-500 text-black'}`}>{counts[k]}</span>
                )}
              </button>
            ))}
          </div>
        </div>
        <ErrorBox error={error} />
        <ul className="flex-1 overflow-y-auto">
          {list && shown.length === 0 && (
            <li className="p-8 text-center text-sm text-white/50">
              {q ? 'No chat matches that.' : tab === 'unread' ? 'All caught up.' : tab === 'needs' ? 'Nothing waiting. The assistant is handling chats.' : 'No chats yet. WhatsApp messages and website chats appear here.'}
            </li>
          )}
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => choose(c)}
                className={`w-full text-left px-3 py-3 flex gap-3 border-b border-white/10 ${open === c.id ? 'bg-white/10' : 'hover:bg-white/5'}`}>
                <Avatar c={c} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-sm ${c.unread ? 'font-bold text-white' : 'font-medium text-white/85'}`}>{chatName(c)}</span>
                    <span className={`text-[11px] shrink-0 ${c.unread ? 'text-emerald-200 font-semibold' : 'text-white/40'}`}>{shortWhen(c.lastMessageAt)}</span>
                  </span>
                  <span className="flex items-center gap-2 mt-0.5">
                    <span className={`truncate text-xs flex-1 ${c.unread ? 'text-white/85' : 'text-white/50'}`}>
                      {c.messages[0]?.role && c.messages[0].role !== 'client' ? 'You: ' : ''}{c.messages[0]?.text || ' '}
                    </span>
                    {c.unread && <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" aria-label="Unread" />}
                  </span>
                  {(c.needsHuman || c.mode !== 'bot') && (
                    <span className="flex flex-wrap gap-1 mt-1.5">
                      {c.needsHuman && <Badge tone="warn">{reasonLabel(c.handoffReason)}</Badge>}
                      {c.mode === 'human' && <Badge tone="info">Team replying</Badge>}
                      {c.mode === 'closed' && <Badge>Closed</Badge>}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Open chat */}
      <section className={`${open ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 flex-col`}>
        {open ? <Conversation key={open} id={open} onBack={() => setOpen(null)} onChanged={load} /> : (
          <div className="m-auto text-center p-8 text-white/50">
            <FiInbox className="mx-auto text-4xl mb-3 text-white/30" />
            <p className="text-sm">Choose a chat to read and reply.</p>
            <p className="text-xs text-white/40 mt-1">New messages show a green dot here and a count on the Inbox tab.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function Conversation({ id, onBack, onChanged }) {
  const [c, setC] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const end = useRef(null);
  // Opening a chat (and keeping it open while new messages come in) marks it read for everyone.
  const load = useCallback(() => api.get(`/concierge/conversations/${id}`).then((r) => {
    setC(r);
    return api.post(`/concierge/conversations/${id}/read`).then((u) => window.dispatchEvent(new CustomEvent('ia:inbox', { detail: u })));
  }).catch(setError), [id]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  const count = (c?.messages.length || 0) + (c?.sent?.length || 0);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [count]);
  if (!c) return <div className="p-4"><ErrorBox error={error} /></div>;

  // Chat messages and what the system sent this number automatically, in time order, with a line for each day.
  const items = [
    ...c.messages.map((m) => ({ kind: 'msg', at: m.createdAt, m })),
    ...(c.sent || []).map((x) => ({ kind: 'sent', at: x.at, x })),
  ].sort((a, b) => {
    const gap = new Date(a.at) - new Date(b.at);
    // An automatic reply is sent a moment before the client's message that caused it is filed: show the client's first.
    if (a.kind !== b.kind && Math.abs(gap) < 5000) return a.kind === 'msg' ? -1 : 1;
    return gap || (a.m?.id ?? a.x?.id) - (b.m?.id ?? b.x?.id);
  });

  const reply = async (e) => {
    e?.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { setC(await api.post(`/concierge/conversations/${id}/reply`, { text })); setText(''); onChanged(); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const mode = (m) => api.post(`/concierge/conversations/${id}/mode`, { mode: m }).then((r) => { setC((x) => ({ ...x, ...r })); onChanged(); }).catch(setError);
  let lastDay = null;

  return (
    <>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
        <button type="button" onClick={onBack} className="md:hidden p-1.5 -ml-1.5 rounded-lg text-white/70 hover:bg-white/10" aria-label="Back to chats"><FiArrowLeft className="text-xl" /></button>
        <Avatar c={c} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold truncate text-white">{chatName(c)}</div>
          <div className="text-xs text-white/50 truncate">
            {c.channel === 'whatsapp' ? `WhatsApp${c.name ? ` · ${formatPhone(c.phone)}` : ''}` : 'Website chat'}
            {c.turns > 0 && ` · assistant replied ${c.turns}×, about ₹${(Number(c.costCents) * 0.85).toFixed(2)}`}
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          {c.mode === 'bot' && c.turns > 0 && <Button variant="secondary" onClick={() => mode('human')}>Take over</Button>}
          {c.mode === 'human' && c.turns > 0 && <Button variant="secondary" onClick={() => mode('bot')}>Hand back</Button>}
          {c.mode !== 'closed' ? <Button variant="secondary" onClick={() => mode('closed')}>Close</Button> : <Badge>Closed</Badge>}
        </div>
      </div>
      {c.needsHuman && (
        <div className="px-4 py-2 text-sm bg-amber-400/10 text-amber-100 border-b border-amber-300/40">Needs a person: {reasonLabel(c.handoffReason)}</div>
      )}
      <ErrorBox error={error} />

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2 bg-black/20">
        {items.map(({ kind, at, m, x }) => {
          const day = dayKey(at);
          const sep = day !== lastDay ? <div key={`d${day}`} className="flex justify-center py-2"><span className="text-[11px] px-3 py-1 rounded-full bg-white/10 text-white/60">{dayLabel(at)}</span></div> : null;
          lastDay = day;
          if (kind === 'sent') {
            return (
              <React.Fragment key={`s${x.id}`}>
                {sep}
                <div className="flex justify-end">
                  <div className="max-w-[78%] rounded-2xl rounded-br-md px-3 py-2 text-sm border border-white/10 bg-white/5">
                    <div className="text-[11px] text-white/50 mb-0.5">Sent automatically{x.dryRun ? ' · test mode' : ''}{x.status === 'failed' ? ' · failed' : ''}</div>
                    <div className="whitespace-pre-wrap text-white/80">{x.body || MESSAGE_LABEL[x.template] || x.template}</div>
                    <div className="text-[10px] text-white/40 text-right mt-1">{time(x.at)}</div>
                  </div>
                </div>
              </React.Fragment>
            );
          }
          if (m.role === 'note') {
            return <React.Fragment key={m.id}>{sep}<p className="text-xs text-amber-200 bg-amber-400/10 rounded-lg px-3 py-2 text-center">{m.text}</p></React.Fragment>;
          }
          const mine = m.role !== 'client';
          return (
            <React.Fragment key={m.id}>
              {sep}
              <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${mine ? (m.role === 'staff' ? 'bg-emerald-700/60 rounded-br-md' : 'bg-sky-700/40 rounded-br-md') : 'bg-white/10 rounded-bl-md'}`}>
                  {mine && <div className="text-[11px] text-white/60 mb-0.5">{m.role === 'staff' ? 'Team' : 'Assistant'}</div>}
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  <div className="text-[10px] text-white/50 text-right mt-1">{time(m.createdAt)}</div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={end} />
      </div>

      <form onSubmit={reply} className="border-t border-white/10 p-3">
        <div className="flex items-end gap-2">
          <Textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} className="!min-h-[44px] max-h-40"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); reply(); } }}
            placeholder={c.channel === 'whatsapp' ? 'Reply on WhatsApp…' : 'Reply in the website chat…'} aria-label="Reply" />
          <Button type="submit" busy={busy} disabled={!text.trim()} aria-label="Send" className="h-[44px] w-[44px] !px-0 flex items-center justify-center"><FiSend className="text-base" /></Button>
        </div>
        <p className="text-[11px] text-white/40 mt-1.5">
          Enter to send, Shift+Enter for a new line.{c.turns > 0 ? ' Replying takes the chat over; the assistant stays quiet until you hand it back.' : ''}
          {c.channel === 'whatsapp' ? ' WhatsApp allows free replies only within 24 hours of the client\'s last message.' : ''}
        </p>
      </form>
    </>
  );
}
