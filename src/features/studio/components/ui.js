import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** Small set of controls for the studio screens, matching the admin's dark glass look. */

export const Panel = ({ title, actions, children, className = '' }) => (
  <section className={`ia-panel p-4 sm:p-6 text-white ${className}`}>
    {(title || actions) && (
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        {title && <h2>{title}</h2>}
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    {children}
  </section>
);

const tone = {
  primary: 'ia-primary bg-white text-black hover:bg-white/90',
  secondary: 'ia-control text-white',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
};

// Tertiary: a quiet text button (Cancel, Hide, Change…), no box until hovered.
tone.tertiary = 'text-white/70 hover:text-white hover:bg-white/10';
tone.ghost = tone.tertiary;
const sizes = { md: 'h-9 min-w-[6.5rem] px-4 text-sm rounded-full', sm: 'h-7 min-w-[4.5rem] px-3 text-xs rounded-full' };

/**
 * The one button of the admin. Variants: primary (the main action, one per view), secondary (other actions),
 * tertiary (quiet: cancel, hide), danger, success. Sizes: md for page and form actions, sm inside rows and cards.
 * Heights and minimum widths are fixed, so buttons line up wherever they are.
 */
export const Button = ({ variant = 'primary', size = 'md', className = '', busy, children, ...props }) => (
  <button
    type="button"
    {...props}
    disabled={props.disabled || busy}
    className={`inline-flex items-center justify-center gap-1.5 ${sizes[size]} font-semibold transition whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-50 disabled:cursor-not-allowed ${tone[variant]} ${className}`}
  >
    {busy ? 'Working…' : children}
  </button>
);

/** A labelled checkbox, the same everywhere: the text, and an optional quieter explanation. */
export const Check = ({ checked, onChange, label, hint, disabled, className = '' }) => (
  <label className={`flex items-start gap-2.5 text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'} ${className}`}>
    <input type="checkbox" className="mt-0.5" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span>{label}{hint && <span className="block text-xs text-white/50 mt-0.5">{hint}</span>}</span>
  </label>
);

/**
 * The page's sections, as pills at the top (the same on every admin page).
 * items: [[key, label, count?]]; a count shows as an amber dot with the number.
 */
export function SectionTabs({ items, value, onChange, label = 'Sections', right }) {
  if (items.length < 2 && !right) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {items.length > 1 ? (
        <nav className="ia-segmented flex flex-wrap gap-1 w-fit" aria-label={label}>
          {items.map(([k, l, count]) => (
            <button key={k} type="button" aria-current={value === k ? 'page' : undefined} onClick={() => onChange(k)}
              className={`px-4 py-1.5 text-sm font-medium ${value === k ? 'ia-on' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
              {l}{count > 0 && <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-black">{count}</span>}
            </button>
          ))}
        </nav>
      ) : <span />}
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

/** Small pill filters inside a panel (instead of a dropdown when there are only a few choices). */
export function Pills({ items, value, onChange, label = 'Filter' }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg border border-white/15 p-0.5" role="group" aria-label={label}>
      {items.map(([k, l, count]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium ${value === k ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'}`}>
          {l}{count != null && <span className={value === k ? 'text-black/50' : 'text-white/40'}> {count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A "More" menu for row actions beyond the main one. items: [{ label, onClick, danger?, hidden? }] */
export function MoreMenu({ items, label = 'More' }) {
  const [pos, setPos] = useState(null); // where the open menu sits on screen; null = closed
  const box = useRef(null);
  const menu = useRef(null);
  const shown = items.filter((i) => !i.hidden);
  useEffect(() => {
    if (!pos) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target) && !menu.current?.contains(e.target)) setPos(null); };
    const shut = () => setPos(null);
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut); };
  }, [pos]);
  if (!shown.length) return null;
  // The menu is drawn over the page (not inside the row), so a table's scroll area can't cut it off;
  // it opens upwards when there's no room below.
  const toggle = () => {
    if (pos) { setPos(null); return; }
    const r = box.current.getBoundingClientRect();
    const height = shown.length * 37 + 10;
    const right = Math.max(8, window.innerWidth - r.right);
    setPos(window.innerHeight - r.bottom < height + 8 && r.top > height + 8 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  };
  return (
    <div className="relative inline-block" ref={box}>
      <Button size="sm" variant="secondary" aria-haspopup="menu" aria-expanded={Boolean(pos)} onClick={toggle}>{label} ▾</Button>
      {pos && createPortal(
        <div ref={menu} role="menu" style={{ position: 'fixed', ...pos }} className="ia-popover z-[60] min-w-44">
          {shown.map((i) => (
            <button key={i.label} type="button" role="menuitem" onClick={() => { setPos(null); i.onClick(); }}
              className={`block w-full px-3 py-2 text-left text-sm hover:bg-white/10 ${i.danger ? 'text-rose-300' : 'text-white'}`}>{i.label}</button>
          ))}
        </div>,
        // Inside the admin's themed area, so the menu takes the theme's glass.
        box.current?.closest('[data-admin-theme]') || document.body,
      )}
    </div>
  );
}

// Every input and dropdown: same height, text size, border and focus ring.
const field = 'ia-field w-full h-10 sm:h-9 px-3 text-base sm:text-sm text-white placeholder-white/40';
const area = 'ia-field w-full px-3 py-2 text-base sm:text-sm text-white placeholder-white/40';

export const Label = ({ label, hint, children, className = '' }) => (
  <label className={`block text-sm ${className}`}>
    <span className="block mb-1 text-white/80">{label}</span>
    {children}
    {hint && <span className="block mt-1 text-xs text-white/50">{hint}</span>}
  </label>
);

export const Input = React.forwardRef(({ className = '', ...props }, ref) => <input ref={ref} {...props} className={`${field} ${className}`} />);
export const Textarea = React.forwardRef(({ className = '', ...props }, ref) => <textarea ref={ref} rows={3} {...props} className={`${area} ${className}`} />);
export const Select = ({ className = '', children, ...props }) => (
  <select {...props} className={`${field} ${className}`}>
    {children}
  </select>
);

const badgeTone = {
  neutral: 'bg-white/15 text-white',
  warn: 'bg-amber-400/20 text-amber-200 border border-amber-300/40',
  danger: 'bg-rose-500/20 text-rose-200 border border-rose-300/40',
  ok: 'bg-emerald-500/20 text-emerald-200 border border-emerald-300/40',
  info: 'bg-sky-500/20 text-sky-200 border border-sky-300/40',
};
export const Badge = ({ tone: t = 'neutral', children }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${badgeTone[t]}`}>{children}</span>
);

export const ErrorBox = ({ error }) => {
  if (!error) return null;
  const lines = error.messages || String(error.message || error).split('\n');
  return (
    <div role="alert" className="rounded-lg border border-rose-300/40 bg-rose-500/15 text-rose-100 px-4 py-3 text-sm">
      {lines.length > 1 ? (
        <ul className="list-disc pl-5 space-y-1">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      ) : (
        lines[0]
      )}
    </div>
  );
};

export const Notice = ({ children }) => (
  <div className="rounded-lg border border-emerald-300/40 bg-emerald-500/15 text-emerald-100 px-4 py-3 text-sm">{children}</div>
);

/** A table. With expandedId and renderExpanded, the matching row opens its details right below it. */
/**
 * The admin's table. With `pageSize`, long lists show that many rows at a time with a pager underneath
 * (it goes back to the first page when the list changes).
 */
/** Pages for any list: "1–5 of 12 · ‹ Page 1 of 3 ›" (hidden when it all fits on one page). */
export function usePaged(items, pageSize) {
  const [page, setPage] = useState(1);
  const total = items.length;
  const pages = pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  useEffect(() => { setPage(1); }, [total]);
  const current = Math.min(page, pages);
  const shown = pageSize ? items.slice((current - 1) * pageSize, current * pageSize) : items;
  return { shown, pager: <Pager page={current} pages={pages} total={total} pageSize={pageSize} onPage={setPage} /> };
}

export function Pager({ page, pages, total, pageSize, onPage }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-3 text-xs text-white/60">
      <span>{(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}</span>
      <Button size="sm" variant="secondary" className="!min-w-0" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">‹</Button>
      <span className="tabular-nums">Page {page} of {pages}</span>
      <Button size="sm" variant="secondary" className="!min-w-0" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">›</Button>
    </div>
  );
}

export const DataTable = ({ pageSize, ...props }) => {
  const { shown, pager } = usePaged(props.rows, pageSize);
  return (
    <>
      <PlainTable {...props} rows={shown} />
      {pager}
    </>
  );
};

const PlainTable = ({ columns, rows, empty = 'Nothing here yet.', onRowClick, expandedId, renderExpanded }) => (
  <div className="overflow-x-auto -mx-2">
    <table className="min-w-full text-sm">
      <thead>
        <tr className="text-left text-white/60 border-b border-white/15">
          {columns.map((c) => (
            <th key={c.key} className={`px-2 py-2 font-medium whitespace-nowrap ${c.right ? 'text-right' : ''}`}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={columns.length} className="px-2 py-6 text-center text-white/50">{empty}</td>
          </tr>
        )}
        {rows.map((r, i) => {
          const open = renderExpanded && expandedId != null && r.id === expandedId;
          return (
            <React.Fragment key={r.id ?? i}>
              <tr
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                aria-expanded={renderExpanded ? Boolean(open) : undefined}
                className={`border-b border-white/10 ${onRowClick ? 'cursor-pointer hover:bg-white/5' : ''} ${open ? 'bg-white/5' : ''}`}
              >
                {columns.map((c) => (
                  <td key={c.key} className={`px-2 py-2 align-middle ${c.right ? 'text-right tabular-nums' : ''}`}>
                    {c.render ? c.render(r) : r[c.key]}
                  </td>
                ))}
              </tr>
              {open && (
                <tr className="border-b border-white/10">
                  <td colSpan={columns.length} className="px-2 pb-4 pt-1">{renderExpanded(r)}</td>
                </tr>
              )}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  </div>
);

export const Stat = ({ label, value, tone: t }) => (
  <div className="ia-tile p-3.5 text-white">
    <div className="text-xs text-white/60">{label}</div>
    <div className={`text-xl font-semibold tabular-nums ${t === 'warn' ? 'text-amber-200' : t === 'danger' ? 'text-rose-200' : ''}`}>{value}</div>
  </div>
);

/** Copies text, falling back to selecting it when the clipboard is blocked. */
export function CopyField({ value, label = 'Copy' }) {
  const ref = React.useRef(null);
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      ref.current?.select();
    }
  };
  return (
    <div className="flex gap-2">
      <Input ref={ref} readOnly value={value} onFocus={(e) => e.target.select()} />
      <Button variant="secondary" onClick={copy}>{copied ? 'Copied' : label}</Button>
    </div>
  );
}

/**
 * A panel that slides in from the right over the page (e.g. a person's details). Closes on Esc, the ✕ or a click
 * on the dimmed page. Rendered inside the admin theme so light/dark still apply.
 */
// The panel slides all the way in from the right edge, like a drawer opening; the page behind dims.
const DRAWER_CSS = `
@keyframes ia-drawer-in { from { transform: translateX(100%); } to { transform: none; } }
@keyframes ia-fade-in { from { opacity: 0; } to { opacity: 1; } }
.ia-drawer { animation: ia-drawer-in 320ms cubic-bezier(.22,1,.36,1) both; }
.ia-drawer-backdrop { animation: ia-fade-in 240ms ease-out both; }
@keyframes ia-drawer-out { from { transform: none; } to { transform: translateX(100%); } }
@keyframes ia-fade-out { from { opacity: 1; } to { opacity: 0; } }
.ia-drawer.is-closing { animation: ia-drawer-out 220ms cubic-bezier(.4,0,1,1) both; }
.ia-drawer-backdrop.is-closing { animation: ia-fade-out 220ms ease-in both; }
@media (prefers-reduced-motion: reduce) { .ia-drawer, .ia-drawer-backdrop { animation: none; } }
`;

export function Drawer({ title, onClose, children, width = 'max-w-3xl' }) {
  // Slide out first, then close.
  const [closing, setClosing] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = useCallback(() => {
    if (timer.current) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setClosing(true);
    timer.current = setTimeout(onClose, reduce ? 0 : 220);
  }, [onClose]);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; };
  }, [close]);
  const root = document.querySelector('[data-admin-theme]') || document.body;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'}>
      <div className={`absolute inset-0 ia-drawer-backdrop ${closing ? 'is-closing' : ''}`} style={{ background: 'rgba(0,0,0,0.45)' }} onClick={close} />
      <aside className={`ia-sheet relative h-full w-full ${width} text-white flex flex-col ia-drawer ${closing ? 'is-closing' : ''}`}>
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/10">
          <h2 className="text-lg font-semibold truncate">{title}</h2>
          <button type="button" onClick={close} aria-label="Close" className="w-9 h-9 rounded-full text-white/70 hover:text-white hover:bg-white/10 text-lg">✕</button>
        </header>
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">{children}</div>
      </aside>
      <style>{DRAWER_CSS + REVEAL_CSS}</style>
    </div>,
    root,
  );
}

const REVEAL_CSS = `
@keyframes ia-reveal-right { from { opacity: 0; transform: translateX(28px); } to { opacity: 1; transform: none; } }
@keyframes ia-reveal-left { from { opacity: 0; transform: translateX(-28px); } to { opacity: 1; transform: none; } }
@keyframes ia-reveal-up { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.ia-reveal-right { animation: ia-reveal-right 240ms cubic-bezier(.2,.8,.2,1) both; }
.ia-reveal-left { animation: ia-reveal-left 240ms cubic-bezier(.2,.8,.2,1) both; }
.ia-stagger > * { animation: ia-reveal-up 320ms cubic-bezier(.2,.8,.2,1) both; }
.ia-stagger > *:nth-child(2) { animation-delay: 40ms; } .ia-stagger > *:nth-child(3) { animation-delay: 80ms; }
.ia-stagger > *:nth-child(4) { animation-delay: 120ms; } .ia-stagger > *:nth-child(5) { animation-delay: 160ms; }
.ia-stagger > *:nth-child(n+6) { animation-delay: 200ms; }
@keyframes ia-pulse { 50% { opacity: .45; } }
.ia-skeleton { animation: ia-pulse 1.4s ease-in-out infinite; background: rgba(255,255,255,.06); border-radius: 12px; }
@media (prefers-reduced-motion: reduce) { .ia-reveal-right, .ia-reveal-left, .ia-stagger > *, .ia-skeleton { animation: none; } }
`;

/** Slides a view in when it opens (e.g. a client's details from the list), and its sections in one after another. */
export function Reveal({ from = 'right', stagger = false, className = '', children }) {
  return (
    <div className={`ia-reveal-${from} ${stagger ? 'ia-stagger' : ''} ${className}`}>
      <style>{REVEAL_CSS}</style>
      {children}
    </div>
  );
}

/** A grey placeholder block that pulses while something loads. */
export function Skeleton({ className = 'h-24' }) {
  return <div className={`ia-skeleton ${className}`}><style>{REVEAL_CSS}</style></div>;
}
