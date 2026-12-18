'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adSource } from './AdSource';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const KEY = 'inkatelier.chatToken';
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(KEY, v); } catch {} },
  clear: () => { try { localStorage.removeItem(KEY); } catch {} },
};

async function post(path, body) {
  const res = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Something went wrong. Please try again.');
  return data;
}

/**
 * Chat with the studio assistant: prices, aftercare and booking. Floating button on every page;
 * `inline` shows it open inside the page (the Book page). The conversation continues across pages.
 */
export default function ChatWidget({ inline = false, starter }) {
  const [open, setOpen] = useState(inline);
  const [token, setToken] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState(starter || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [withStaff, setWithStaff] = useState(false);
  const lastId = useRef(0);
  const list = useRef(null);

  useEffect(() => { setToken(store.get()); }, []);

  const pull = useCallback(async (t) => {
    const res = await fetch(`${API}/concierge/web/sessions/${t}/messages?after=${lastId.current}`);
    if (res.status === 404) { store.clear(); setToken(null); setMessages([]); lastId.current = 0; return; }
    const rows = await res.json().catch(() => []);
    if (rows.length) {
      lastId.current = Math.max(lastId.current, rows[rows.length - 1].id);
      setMessages((m) => [...m, ...rows.filter((r) => !m.some((x) => x.id === r.id))]);
      if (rows.some((r) => r.role === 'staff')) setWithStaff(true);
    }
  }, []);

  useEffect(() => { if (open && token && lastId.current === 0) pull(token).catch(() => {}); }, [open, token, pull]);
  useEffect(() => {
    if (!open || !token || !withStaff) return undefined;
    const t = setInterval(() => pull(token).catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [open, token, withStaff, pull]);
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [messages, busy]);

  const begin = async () => {
    setError(null);
    try {
      const utm = adSource();
      const s = await post('/concierge/web/sessions', utm ? { utm } : {});
      store.set(s.token);
      setToken(s.token);
      lastId.current = 0;
      setMessages([]);
      await pull(s.token);
      return s.token;
    } catch (e) { setError(e.message); return null; }
  };

  useEffect(() => { if (inline && open && token === null && !store.get()) begin(); /* eslint-disable-next-line */ }, [inline]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    const t = token || (await begin());
    if (!t) return;
    setText('');
    setBusy(true);
    setError(null);
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: 'client', text: body }]);
    try {
      const r = await post(`/concierge/web/sessions/${t}/messages`, { text: body });
      if (r.withStaff) setWithStaff(true);
      setMessages((m) => m.filter((x) => !String(x.id).startsWith('local-')));
      await pull(t);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && !token) await begin();
  };

  const panel = (
    <section aria-label="Chat with Ink Atelier" className={inline ? 'chat chat-inline' : 'chat'}>
      <header className="chat-head">
        <div>
          <strong>Ink Atelier</strong>
          <div className="small muted">{withStaff ? 'A team member is with you' : 'Assistant · replies instantly, books appointments'}</div>
        </div>
        {!inline && <button type="button" className="chat-x" onClick={() => setOpen(false)} aria-label="Close chat">×</button>}
      </header>
      <div className="chat-list" ref={list} aria-live="polite">
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            {m.role === 'staff' && <span className="tiny">Team</span>}
            {m.text}
          </div>
        ))}
        {busy && <div className="small muted">Typing…</div>}
      </div>
      {error && <div role="alert" className="chat-error">{error}</div>}
      <form onSubmit={send} className="chat-form">
        <label htmlFor={inline ? 'chat-inline-input' : 'chat-input'} className="sr-only">Message</label>
        <input id={inline ? 'chat-inline-input' : 'chat-input'} value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} placeholder="Ask about prices, aftercare, or book…" />
        <button type="submit" className="btn primary small" disabled={busy || !text.trim()}>Send</button>
      </form>
      <p className="tiny muted chat-note">Replies are written by an AI assistant; our team steps in for quotes and medical questions.</p>
    </section>
  );

  if (inline) return panel;
  return (
    <div className="chat-float">
      {open && panel}
      <button type="button" className="btn primary chat-toggle" onClick={toggle} aria-expanded={open}>{open ? 'Close' : 'Chat with us'}</button>
    </div>
  );
}
