import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';

const KEY = 'inkatelier.chatToken';
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(KEY, v); } catch {} },
  clear: () => { try { localStorage.removeItem(KEY); } catch {} },
};

async function post(path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.message || 'Something went wrong. Please try again.'); e.status = res.status; throw e; }
  return data;
}

/**
 * The studio's chat assistant on the public website. A floating button opens the chat;
 * the conversation continues across pages and visits via a token kept in this browser.
 */
export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(store.get);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [withStaff, setWithStaff] = useState(false);
  const lastId = useRef(0);
  const end = useRef(null);

  const pull = useCallback(async (t) => {
    const res = await fetch(`${API_BASE_URL}/concierge/web/sessions/${t}/messages?after=${lastId.current}`);
    if (res.status === 404) { store.clear(); setToken(null); setMessages([]); lastId.current = 0; return; }
    const rows = await res.json().catch(() => []);
    if (rows.length) {
      lastId.current = Math.max(lastId.current, rows[rows.length - 1].id);
      // Two loads can overlap (opening and sending at once); never show a message twice.
      setMessages((m) => [...m, ...rows.filter((r) => !m.some((x) => x.id === r.id))]);
      if (rows.some((r) => r.role === 'staff')) setWithStaff(true);
    }
  }, []);

  // Load history when opened; while a person is handling the chat, check for their replies.
  useEffect(() => { if (open && token && lastId.current === 0) pull(token).catch(() => {}); }, [open, token, pull]);
  useEffect(() => {
    if (!open || !token || !withStaff) return undefined;
    const t = setInterval(() => pull(token).catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [open, token, withStaff, pull]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);

  const begin = async () => {
    setError(null);
    try {
      const s = await post('/concierge/web/sessions');
      store.set(s.token);
      setToken(s.token);
      lastId.current = 0;
      setMessages([]);
      await pull(s.token);
      return s.token;
    } catch (e) { setError(e.message); return null; }
  };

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
      // Re-sync from the server so ids stay in order (includes the reply).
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

  return (
    <div className="fixed z-[60] right-4 bottom-4" style={{ marginRight: 'env(safe-area-inset-right, 0px)', marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      {open && (
        <section aria-label="Chat with Ink Atelier" className="mb-3 w-[min(92vw,380px)] h-[min(75vh,560px)] flex flex-col rounded-2xl bg-neutral-950 text-white border border-white/15 shadow-2xl overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div>
              <div className="font-semibold">Ink Atelier</div>
              <div className="text-xs text-white/60">{withStaff ? 'A team member is with you' : 'Assistant · usually replies instantly'}</div>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="text-white/70 hover:text-white text-xl leading-none px-2" aria-label="Close chat">×</button>
          </header>
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'client' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role === 'client' ? 'bg-white text-black rounded-br-sm' : m.role === 'staff' ? 'bg-emerald-700/70 rounded-bl-sm' : 'bg-white/10 rounded-bl-sm'}`}>
                  {m.role === 'staff' && <div className="text-[10px] uppercase tracking-wide text-white/70 mb-0.5">Team</div>}
                  {m.text}
                </div>
              </div>
            ))}
            {busy && <div className="text-xs text-white/50 px-1">Typing…</div>}
            <div ref={end} />
          </div>
          {error && <div role="alert" className="mx-3 mb-2 text-xs text-rose-200 bg-rose-500/15 rounded-lg px-3 py-2">{error}</div>}
          <form onSubmit={send} className="flex gap-2 p-3 border-t border-white/10">
            <label htmlFor="chat-input" className="sr-only">Message</label>
            <input
              id="chat-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1500}
              placeholder="Ask about prices, aftercare, or book…"
              className="flex-1 rounded-full bg-black/50 border border-white/20 px-4 py-2 text-sm placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-white/50"
            />
            <button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-white text-black px-4 text-sm font-semibold disabled:opacity-50">Send</button>
          </form>
          <p className="px-3 pb-2 text-[10px] text-white/40">Replies are written by an AI assistant; our team steps in for quotes and medical questions.</p>
        </section>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? 'Close chat' : 'Chat with us'}
        className="ml-auto flex items-center gap-2 rounded-full bg-white text-black shadow-xl px-5 py-3 font-semibold hover:bg-white/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-black"
      >
        {open ? 'Close' : 'Chat with us'}
      </button>
    </div>
  );
}
