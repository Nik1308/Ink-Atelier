import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const qty = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });

/**
 * Pick a stock item by typing part of its name or code (instead of a long dropdown).
 * `items` are stock items ({ id, name, sku, onHand, imageUrl }); `value` is the chosen id.
 */
const defaults = {
  searchText: (x) => `${x.name} ${x.sku ?? ''}`,
  subtitle: (x) => x.sku,
  meta: (x) => (x.onHand != null ? `${qty(x.onHand)} in stock` : ''),
};

export default function ItemSearch({
  items, value, onChange, placeholder = 'Search name or code', limit = 8, onCreate, createNote,
  searchText = defaults.searchText, subtitle = defaults.subtitle, meta = defaults.meta, autoFocus,
}) {
  const chosen = items.find((x) => String(x.id) === String(value));
  const [text, setText] = useState(chosen?.name ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);
  const list = useRef(null);
  const [place, setPlace] = useState(null); // where the list goes on screen (under the box)
  const listId = useId();

  // Show the chosen item's name when it's set from outside (e.g. filled from a purchase order).
  useEffect(() => { setText(chosen?.name ?? ''); }, [chosen?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The list is drawn at the top of the page (so the next panel can't cover it), placed under the box.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(Math.max(r.width, 448), window.innerWidth - 16);
      const below = window.innerHeight - r.bottom;
      setPlace({ left: Math.min(r.left, window.innerWidth - width - 8), width, ...(below < 260 && r.top > below ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update); };
  }, [open]);

  useEffect(() => {
    const away = (e) => {
      if (box.current?.contains(e.target) || list.current?.contains(e.target)) return;
      setOpen(false); setText(chosen?.name ?? '');
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [chosen]);

  const results = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const typing = !chosen || text !== chosen.name;
    if (!typing) return items.slice(0, limit);
    const exact = items.filter((x) => words.every((w) => searchText(x).toLowerCase().includes(w)));
    // Then close matches, allowing a small typo per word (e.g. "septum" also finds "Spetum" as spelt on a supplier's bill).
    const seen = new Set(exact);
    const close = items.filter((x) => {
      if (seen.has(x)) return false;
      const its = searchText(x).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return words.every((w) => its.some((t) => t.includes(w) || (w.length >= 4 && closeTo(w, t))));
    });
    return [...exact, ...close].slice(0, limit);
  }, [items, text, chosen, limit, searchText]);

  const pick = (x) => { onChange(String(x.id)); setText(x.name); setOpen(false); };
  // "+ Add … as a new item" when what was typed isn't an item already (shown last, reachable by keyboard).
  const typed = text.trim();
  const canCreate = Boolean(onCreate) && typed.length >= 2 && (!chosen || text !== chosen.name) && !items.some((x) => x.name.toLowerCase() === typed.toLowerCase());
  const create = () => { setOpen(false); onCreate(typed); };
  const total = results.length + (canCreate ? 1 : 0);

  const keys = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, total - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && open && results[active]) { e.preventDefault(); pick(results[active]); }
    else if (e.key === 'Enter' && open && canCreate && active === results.length) { e.preventDefault(); create(); }
    else if (e.key === 'Escape') { setOpen(false); setText(chosen?.name ?? ''); }
  };

  return (
    <div ref={box} className="relative">
      <input
        type="text" role="combobox" autoFocus={autoFocus} aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        value={text} placeholder={placeholder}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); if (value) onChange(''); }}
        onFocus={(e) => { setOpen(true); e.target.select(); }}
        onKeyDown={keys}
        className="w-full rounded-lg bg-black/40 border border-white/20 px-3 py-2 text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-white/50"
      />
      {open && place && createPortal(
        <ul ref={list} id={listId} role="listbox" style={{ position: 'fixed', ...place, zIndex: 60 }} className="max-h-80 overflow-y-auto rounded-lg border border-white/15 bg-neutral-950 text-white shadow-xl">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-white/60">No items match.{!onCreate && createNote ? ` ${createNote}` : ''}</li>}
          {results.map((x, i) => (
            <li
              key={x.id} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(x); }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-3 px-3 py-2 cursor-pointer ${i === active ? 'bg-white/10' : ''}`}
            >
              {x.imageUrl ? <img src={x.imageUrl} alt="" className="w-8 h-8 object-contain rounded bg-white shrink-0" /> : <div className="w-8 h-8 rounded bg-white/5 shrink-0" />}
              <span className="flex-1 min-w-0">
                <span className="block text-sm leading-snug">{x.name}</span>
                {subtitle(x) && <span className="block truncate text-xs text-white/50">{subtitle(x)}</span>}
              </span>
              <span className="text-xs text-white/60 whitespace-nowrap text-right">{meta(x)}</span>
            </li>
          ))}
          {canCreate && (
            <li
              role="option" aria-selected={active === results.length}
              onMouseDown={(e) => { e.preventDefault(); create(); }}
              onMouseEnter={() => setActive(results.length)}
              className={`px-3 py-2.5 cursor-pointer border-t border-white/10 text-sm font-medium ${active === results.length ? 'bg-white/10' : ''}`}
            >
              + Add “{typed}” as a new item
            </li>
          )}
        </ul>,
        box.current?.closest('[data-admin-theme]') || document.body, // stays inside the admin theme (light/dark)
      )}
    </div>
  );
}

/** True when `w` is within one edit (or one swap of neighbours) of `t`, or of the start of `t`. */
function closeTo(w, t) {
  const allowed = w.length >= 7 ? 2 : 1;
  const cand = [t, t.slice(0, w.length), t.slice(0, w.length + 1)];
  return cand.some((c) => editDistance(w, c) <= allowed);
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
