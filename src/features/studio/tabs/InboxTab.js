import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, ErrorBox, Panel, Select, Textarea } from '../components/ui';
import { formatPhone } from '../components/PhoneInput';
import { MESSAGE_LABEL } from '../components/MessageLog';

const REASON = {
  custom_tattoo_quote: 'Tattoo quote', medical_question: 'Medical question', complaint: 'Complaint', payment_or_discount: 'Payment or discount',
  appointment_help: 'Appointment help', under_18: 'Under 18', other: 'Needs a person', assistant_not_configured: 'Assistant off', daily_limit: 'Assistant limit reached', assistant_error: 'Assistant error',
};
const reasonLabel = (r) => (r ? REASON[r.split(':')[0]] || 'Needs a person' : null);
const when = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

/** Chats from the website and WhatsApp that the assistant handed to staff (or all recent chats). */
const chatTitle = (c) => (c.channel === 'whatsapp' ? (c.name ? `${c.name} · ${formatPhone(c.phone)}` : `WhatsApp ${formatPhone(c.phone)}`) : `Website chat #${c.id}`);

export default function InboxTab() {
  const [filter, setFilter] = useState('all');
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get(`/concierge/inbox?filter=${filter}`).then(setList).catch(setError), [filter]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);

  return (
    <div className="grid lg:grid-cols-5 gap-6">
      <Panel title="Chats" className="lg:col-span-2" actions={
        <Select className="!w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All recent</option><option value="unread">Unread</option><option value="needs_human">Need a person</option>
        </Select>
      }>
        <ErrorBox error={error} />
        {list.length === 0 && <p className="text-sm text-white/60">{filter === 'needs_human' ? 'Nothing waiting. The assistant is handling chats.' : filter === 'unread' ? 'All read.' : 'No chats yet.'}</p>}
        <ul className="space-y-2">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => { setOpen(c.id); setList((l) => l.map((x) => (x.id === c.id ? { ...x, unread: false } : x))); }}
                className={`w-full text-left rounded-lg p-3 border ${open === c.id ? 'border-white/50 bg-white/10' : c.unread ? 'border-emerald-400/50 bg-emerald-400/5 hover:bg-emerald-400/10' : 'border-white/10 hover:bg-white/5'}`}>
                <div className="flex justify-between gap-2 text-sm">
                  <span className={`flex items-center gap-2 ${c.unread ? 'font-bold' : 'font-semibold'}`}>
                    {c.unread && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-label="Unread" />}
                    {chatTitle(c)}
                  </span>
                  <span className={`text-xs ${c.unread ? 'text-emerald-300' : 'text-white/50'}`}>{when(c.lastMessageAt)}</span>
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {c.needsHuman && <Badge tone="warn">{reasonLabel(c.handoffReason)}</Badge>}
                  {c.mode === 'human' && <Badge tone="info">Staff handling</Badge>}
                  {c.mode === 'closed' && <Badge>Closed</Badge>}
                </div>
                <p className={`text-xs mt-1 line-clamp-2 ${c.unread ? 'text-white/85' : 'text-white/60'}`}>{c.messages[0]?.text}</p>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="lg:col-span-3">{open ? <Conversation id={open} onChanged={load} /> : <Panel title="Conversation"><p className="text-sm text-white/60">Choose a chat to read and reply.</p></Panel>}</div>
    </div>
  );
}

function Conversation({ id, onChanged }) {
  const [c, setC] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  // Opening a chat (and keeping it open while new messages come in) marks it read for everyone.
  const load = useCallback(() => api.get(`/concierge/conversations/${id}`).then((r) => {
    setC(r);
    return api.post(`/concierge/conversations/${id}/read`).then((u) => window.dispatchEvent(new CustomEvent('ia:inbox', { detail: u })));
  }).catch(setError), [id]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  if (!c) return <ErrorBox error={error} />;
  // Chat messages and what the system sent this number automatically, in time order.
  const items = [
    ...c.messages.map((m) => ({ kind: 'msg', at: m.createdAt, m })),
    ...(c.sent || []).map((x) => ({ kind: 'sent', at: x.at, x })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));

  const reply = async (e) => {
    e.preventDefault();
    try { setC(await api.post(`/concierge/conversations/${id}/reply`, { text })); setText(''); onChanged(); } catch (err) { setError(err); }
  };
  const mode = (m) => api.post(`/concierge/conversations/${id}/mode`, { mode: m }).then((r) => { setC(r); onChanged(); }).catch(setError);

  return (
    <Panel title={chatTitle(c)} actions={
      <>
        {c.mode !== 'bot' && <Button variant="secondary" onClick={() => mode('bot')}>Hand back to assistant</Button>}
        {c.mode === 'bot' && <Button variant="secondary" onClick={() => mode('human')}>Take over</Button>}
        {c.mode !== 'closed' && <Button variant="secondary" onClick={() => mode('closed')}>Close</Button>}
      </>
    }>
      <div className="space-y-3">
        <ErrorBox error={error} />
        {c.turns > 0 && (
          <p className="text-xs text-white/50">
            {c.turns} assistant replies · {c.model?.replace('claude-', '').replace(/-(\d)-(\d)$/, ' $1.$2')} · about ${(Number(c.costCents) / 100).toFixed(4)} (₹{(Number(c.costCents) * 0.85).toFixed(2)})
          </p>
        )}
        <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
          {items.map(({ kind, m, x }) => (kind === 'sent' ? (
            <div key={`s${x.id}`} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl px-3 py-2 text-sm border border-white/10 bg-white/[0.03]">
                <div className="text-[10px] uppercase tracking-wide text-white/50 mb-0.5">
                  Sent automatically · {when(x.at)}{x.dryRun ? ' · test mode' : ''}{x.status === 'failed' ? ' · failed' : ''}
                </div>
                {x.body ? <span className="whitespace-pre-wrap text-white/80">{x.body}</span> : <span className="text-white/80">{MESSAGE_LABEL[x.template] || x.template}</span>}
              </div>
            </div>
          ) : (
            m.role === 'note'
              ? <p key={m.id} className="text-xs text-amber-200 bg-amber-400/10 rounded-lg px-3 py-2">{m.text}</p>
              : (
                <div key={m.id} className={`flex ${m.role === 'client' ? 'justify-start' : 'justify-end'}`}>
                  <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role === 'client' ? 'bg-white/10' : m.role === 'staff' ? 'bg-emerald-700/60' : 'bg-sky-700/40'}`}>
                    <div className="text-[10px] uppercase tracking-wide text-white/60 mb-0.5">{m.role === 'client' ? 'Client' : m.role === 'staff' ? 'Team' : 'Assistant'} · {when(m.createdAt)}</div>
                    {m.text}
                  </div>
                </div>
              )
          )))}
        </div>
        <form onSubmit={reply} className="space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={c.channel === 'whatsapp' ? 'Reply on WhatsApp…' : 'Reply in the website chat…'} maxLength={1500} />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={!text.trim()}>Send reply</Button>
            <span className="text-xs text-white/50">Replying takes the chat over; the assistant stays quiet until you hand it back.</span>
          </div>
        </form>
      </div>
    </Panel>
  );
}
