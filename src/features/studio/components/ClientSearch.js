import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { Input } from './ui';
import { formatPhone } from './PhoneInput';

/**
 * Find a client by name or phone (searches all clients on the server). Shows the chosen client with "change";
 * with nothing chosen it shows `noneLabel` (e.g. "New client").
 */
export default function ClientSearch({ value, onChange, noneLabel = 'No client chosen', placeholder = 'Search by name or phone…' }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);

  useEffect(() => {
    if (!q.trim()) { setResults([]); return undefined; }
    const t = setTimeout(() => {
      api.get(`/clients?q=${encodeURIComponent(q.trim())}`).then((d) => { setResults((d.clients || []).slice(0, 8)); setActive(0); }).catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const pick = (c) => { onChange(c); setQ(''); setResults([]); setOpen(false); };

  if (value) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm">
        <span className="flex-1 truncate">{value.name} <span className="text-white/50">· {formatPhone(value.phone)}</span></span>
        <button type="button" className="underline text-white/60 hover:text-white" onClick={() => onChange(null)}>change</button>
      </div>
    );
  }
  return (
    <div className="relative" ref={box}>
      <Input
        value={q}
        placeholder={placeholder}
        aria-label="Search clients"
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {!q && noneLabel && <p className="text-xs text-white/50 mt-1">{noneLabel}</p>}
      {open && q.trim() && (
        <ul role="listbox" className="absolute z-30 mt-1 w-full rounded-lg border border-white/15 bg-neutral-900 shadow-xl max-h-72 overflow-auto">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-white/50">No client matches. Leave it empty to send to a new client.</li>}
          {results.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(c); }} onMouseEnter={() => setActive(i)}
                className={`w-full text-left px-3 py-2 text-sm ${i === active ? 'bg-white/10' : ''}`}>
                {c.name} <span className="text-white/50">· {formatPhone(c.phone)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
