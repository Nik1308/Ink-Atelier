import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiCalendar, FiChevronLeft, FiChevronRight, FiArrowRight, FiX } from 'react-icons/fi';
import { todayIndia } from '../api';

/**
 * The admin's date pickers, one look everywhere (after Shopify's): a range picker with presets on the left, the
 * two dates, a two-month calendar and Cancel / Apply; a single-date picker; and a month picker. Values are
 * 'YYYY-MM-DD' (months 'YYYY-MM'), India dates.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`; // m is 1-12
const parts = (s) => s.split('-').map(Number);
export const addDays = (s, n) => new Date(Date.parse(`${s}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const addMonths = ({ y, m }, n) => { const t = y * 12 + (m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
const monthOf = (s) => { const [y, m] = parts(s); return { y, m }; };
/** 22 Dec 2026 */
export const fmtDay = (s) => { if (!s) return ''; const [y, m, d] = parts(s); return `${d} ${SHORT[m - 1]} ${y}`; };
const fmtRange = (a, b) => {
  if (!a || !b) return '';
  if (a === b) return fmtDay(a);
  const [ya, ma, da] = parts(a); const [yb, mb, db] = parts(b);
  if (ya === yb && ma === mb) return `${da}–${db} ${SHORT[mb - 1]} ${yb}`;
  if (ya === yb) return `${da} ${SHORT[ma - 1]} – ${db} ${SHORT[mb - 1]} ${yb}`;
  return `${fmtDay(a)} – ${fmtDay(b)}`;
};
const monthStart = (s) => `${s.slice(0, 8)}01`;
const fyStartOf = (s) => { const [y, m] = parts(s); return `${m >= 4 ? y : y - 1}-04-01`; };

/** Ready-made ranges; each takes today (India) and gives [from, to] (null, null = all time). */
export const RANGE = {
  today: { key: 'today', label: 'Today', range: (t) => [t, t] },
  yesterday: { key: 'yesterday', label: 'Yesterday', range: (t) => [addDays(t, -1), addDays(t, -1)] },
  last7: { key: 'last7', label: 'Last 7 days', range: (t) => [addDays(t, -6), t] },
  last30: { key: 'last30', label: 'Last 30 days', range: (t) => [addDays(t, -29), t] },
  last90: { key: 'last90', label: 'Last 90 days', range: (t) => [addDays(t, -89), t] },
  month: { key: 'month', label: 'This month', range: (t) => [monthStart(t), t] },
  lastMonth: { key: 'lastMonth', label: 'Last month', range: (t) => { const end = addDays(monthStart(t), -1); return [monthStart(end), end]; } },
  quarter: {
    key: 'quarter', label: 'This quarter', range: (t) => {
      const [y, m] = parts(t); const q0 = Math.floor((m - 1) / 3) * 3 + 1; return [iso(y, q0, 1), t];
    },
  },
  lastQuarter: {
    key: 'lastQuarter', label: 'Last quarter', range: (t) => {
      const [y, m] = parts(t); const q0 = Math.floor((m - 1) / 3) * 3 + 1; const start = addMonths({ y, m: q0 }, -3);
      return [iso(start.y, start.m, 1), addDays(iso(y, q0, 1), -1)];
    },
  },
  year: { key: 'year', label: 'This year', range: (t) => [`${t.slice(0, 4)}-01-01`, t] },
  fy: { key: 'fy', label: 'This financial year', range: (t) => [fyStartOf(t), t] },
  lastFy: { key: 'lastFy', label: 'Last financial year', range: (t) => { const y = Number(fyStartOf(t).slice(0, 4)); return [`${y - 1}-04-01`, `${y}-03-31`]; } },
  all: { key: 'all', label: 'All time', range: () => [null, null] },
};

/** Where a popover sits: under its button (or above when there's no room), kept on screen; a sheet on phones. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const pop = useRef(null);
  const [pos, setPos] = useState(null);
  const place = useCallback(() => {
    const a = anchor.current; const p = pop.current;
    if (!a || !p) return;
    const r = a.getBoundingClientRect();
    const w = p.offsetWidth, h = p.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, m = 12;
    const next = (v) => setPos((old) => (old && JSON.stringify(old) === JSON.stringify(v) ? old : v));
    if (vw < 640) { next({ left: m, right: m, bottom: m, sheet: true }); return; }
    let left = Math.min(Math.max(m, r.right - w), vw - w - m);
    if (r.left + w <= vw - m && r.left >= m && r.right - w < m) left = r.left;
    const below = r.bottom + 8, above = r.top - h - 8;
    const top = below + h <= vh - m || above < m ? Math.min(below, Math.max(m, vh - h - m)) : above;
    next({ left: Math.round(left), top: Math.round(top) });
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!anchor.current?.contains(e.target) && !pop.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', place);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); window.removeEventListener('resize', place); };
  }, [open, place]);
  return { open, setOpen, anchor, pop, pos, place };
}

function Popover({ p, children, label }) {
  if (!p.open) return null;
  const root = p.anchor.current?.closest('[data-admin-theme]') || document.body;
  const style = p.pos ? (p.pos.sheet ? { position: 'fixed', left: p.pos.left, right: p.pos.right, bottom: p.pos.bottom } : { position: 'fixed', left: p.pos.left, top: p.pos.top }) : { position: 'fixed', left: -9999, top: 0 };
  return createPortal(
    <div ref={p.pop} role="dialog" aria-label={label} style={style} className={`ia-picker z-[80] text-white ${p.pos?.sheet ? 'max-h-[85vh] overflow-y-auto' : ''}`}>
      {children}
    </div>,
    root,
  );
}

/** One month of days. `range` = [from, to] to shade; `hover` previews the end while choosing. */
function Month({ y, m, selected, range, hover, onPick, onHover, min, max, today, nav }) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const n = daysIn(y, m);
  const cells = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => iso(y, m, i + 1))];
  let [a, b] = range || [];
  if (a && !b && hover) [a, b] = hover < a ? [hover, a] : [a, hover];
  return (
    <div className="w-[16.5rem]">
      <div className="flex items-center justify-between h-9 mb-1">
        {nav?.prev ? <button type="button" onClick={nav.prev} aria-label="Previous month" className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10"><FiChevronLeft /></button> : <span className="w-8" />}
        <span className="text-sm font-semibold">{nav?.title || `${MONTHS[m - 1]} ${y}`}</span>
        {nav?.next ? <button type="button" onClick={nav.next} aria-label="Next month" className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10"><FiChevronRight /></button> : <span className="w-8" />}
      </div>
      <div className="grid grid-cols-7 text-[11px] text-white/45 mb-1">{WEEK.map((w) => <span key={w} className="h-7 flex items-center justify-center">{w}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-0.5" onMouseLeave={() => onHover?.(null)}>
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const off = (min && d < min) || (max && d > max);
          const end = d === a || d === b || d === selected;
          const inside = a && b && d > a && d < b;
          return (
            <span key={d} className={`flex justify-center ${inside ? 'ia-day-band' : ''} ${a && b && a !== b && d === a ? 'ia-day-band-start' : ''} ${a && b && a !== b && d === b ? 'ia-day-band-end' : ''}`}>
              <button type="button" disabled={off} onClick={() => onPick(d)} onMouseEnter={() => onHover?.(d)}
                aria-pressed={end} aria-label={fmtDay(d)}
                className={`w-9 h-9 rounded-full text-sm tabular-nums transition ${end ? 'ia-day-on font-semibold' : off ? 'text-white/25 cursor-not-allowed' : 'hover:bg-white/10'} ${d === today && !end ? 'ia-day-today' : ''}`}>
                {Number(d.slice(8))}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A date range with presets. value: { from, to, preset } (preset = a key from `presets`, or 'custom');
 * onChange gets the same shape once Apply is pressed. `max`/`min` limit the days; `maxDays` the length.
 */
export function DateRangePicker({ value, onChange, presets = [RANGE.today, RANGE.yesterday, RANGE.last7, RANGE.last30, RANGE.month, RANGE.lastMonth, RANGE.fy], max, min, maxDays, className = '', label = 'Dates' }) {
  const p = usePopover();
  const today = todayIndia();
  const [draft, setDraft] = useState(value);
  const [view, setView] = useState(() => monthOf(value?.to || max || today));
  const [hover, setHover] = useState(null);
  const [wideScreen, setWideScreen] = useState(() => window.innerWidth >= 900);
  useEffect(() => {
    if (!p.open) return;
    setDraft(value);
    const end = value?.to || max || today;
    const v = monthOf(end);
    setView(window.innerWidth >= 900 ? addMonths(v, -1) : v);
    setWideScreen(window.innerWidth >= 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open]);
  const { open: isOpen, place } = p;
  useLayoutEffect(() => { if (isOpen) place(); }, [isOpen, place, draft, view, wideScreen]);

  const chosen = presets.find((x) => x.key === value?.preset);
  const shown = chosen ? chosen.label : value?.from && value?.to ? fmtRange(value.from, value.to) : 'All time';
  const pickPreset = (x) => { const [from, to] = x.range(today); setDraft({ from, to, preset: x.key }); if (to) setView(monthOf(window.innerWidth >= 900 ? addDays(monthStart(to), -1) : to)); };
  const pickDay = (d) => {
    if (!draft?.from || draft.to) setDraft({ from: d, to: null, preset: 'custom' });
    else setDraft(d < draft.from ? { from: d, to: draft.from, preset: 'custom' } : { ...draft, to: d, preset: 'custom' });
  };
  const days = draft?.from && draft?.to ? Math.round((Date.parse(`${draft.to}T00:00:00Z`) - Date.parse(`${draft.from}T00:00:00Z`)) / 86400000) + 1 : 0;
  const problem = draft?.from && !draft?.to && draft.preset === 'custom' ? 'Pick the end date' : maxDays && days > maxDays ? `Choose up to ${maxDays} days` : null;
  const apply = () => { if (problem) return; onChange(draft); p.setOpen(false); };
  const second = addMonths(view, 1);

  return (
    <>
      <button ref={p.anchor} type="button" onClick={() => p.setOpen(!p.open)} aria-haspopup="dialog" aria-expanded={p.open} aria-label={`${label}: ${shown}`}
        className={`ia-control inline-flex items-center gap-2 h-9 pl-3 pr-3.5 rounded-full text-sm text-white font-medium whitespace-nowrap ${className}`}>
        <FiCalendar className="text-white/70" /> {shown}
      </button>
      <Popover p={p} label={label}>
        <div className="flex flex-col sm:flex-row">
          <ul className="ia-picker-side sm:w-48 shrink-0 p-2 flex sm:flex-col gap-0.5 overflow-x-auto">
            {presets.map((x) => (
              <li key={x.key} className="shrink-0">
                <button type="button" onClick={() => pickPreset(x)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-sm whitespace-nowrap ${draft?.preset === x.key ? 'ia-preset-on font-semibold' : 'text-white/80 hover:bg-white/10'}`}>{x.label}</button>
              </li>
            ))}
            <li className="shrink-0 sm:mt-1 sm:pt-1 sm:border-t border-white/10">
              <button type="button" onClick={() => setDraft({ from: draft?.from || today, to: draft?.to || draft?.from || today, preset: 'custom' })}
                className={`w-full text-left px-3 py-2 rounded-xl text-sm whitespace-nowrap ${draft?.preset === 'custom' ? 'ia-preset-on font-semibold' : 'text-white/80 hover:bg-white/10'}`}>Custom range</button>
            </li>
          </ul>
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="ia-field flex-1 h-10 px-3 flex items-center text-sm">{draft?.from ? fmtDay(draft.from) : <span className="text-white/40">Start</span>}</span>
              <FiArrowRight className="text-white/50 shrink-0" />
              <span className="ia-field flex-1 h-10 px-3 flex items-center text-sm">{draft?.to ? fmtDay(draft.to) : <span className="text-white/40">{draft?.from ? 'End' : 'All time'}</span>}</span>
            </div>
            <div className="flex gap-6">
              <Month y={view.y} m={view.m} range={[draft?.from, draft?.to]} hover={hover} onHover={setHover} onPick={pickDay} min={min} max={max} today={today}
                nav={{ prev: () => setView(addMonths(view, -1)), next: wideScreen ? null : () => setView(addMonths(view, 1)) }} />
              {wideScreen && (
                <>
                  <span className="w-px bg-white/10" />
                  <Month y={second.y} m={second.m} range={[draft?.from, draft?.to]} hover={hover} onHover={setHover} onPick={pickDay} min={min} max={max} today={today}
                    nav={{ next: () => setView(addMonths(view, 1)) }} />
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-white/10">
          {problem && <span className="mr-auto text-xs text-amber-200">{problem}</span>}
          {!problem && days > 0 && <span className="mr-auto text-xs text-white/50">{days} day{days === 1 ? '' : 's'}</span>}
          <button type="button" onClick={() => p.setOpen(false)} className="ia-control h-9 px-4 rounded-full text-sm font-semibold text-white">Cancel</button>
          <button type="button" onClick={apply} disabled={!!problem} className="ia-primary h-9 px-5 rounded-full text-sm font-semibold bg-white text-black hover:bg-white/90 disabled:opacity-50">Apply</button>
        </div>
      </Popover>
    </>
  );
}

/**
 * One date, in the same look as the range picker: a field that opens a month calendar. Picking a day closes it.
 * `clearable` adds Clear (optional dates); `yearPicker` lets the year be chosen from a list (dates of birth).
 */
export function DatePicker({ value, onChange, min, max, placeholder = 'Choose a date', clearable = false, yearPicker = false, disabled = false, className = '', 'aria-label': ariaLabel, quick }) {
  const p = usePopover();
  const today = todayIndia();
  const [view, setView] = useState(() => monthOf(value || (max && max < today ? max : today)));
  useEffect(() => { if (p.open) setView(monthOf(value || (max && max < today ? max : min && min > today ? min : today))); }, [p.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const { open: isOpen, place } = p;
  useLayoutEffect(() => { if (isOpen) place(); }, [isOpen, place, view]);
  const pick = (d) => { onChange(d); p.setOpen(false); };
  const years = useMemo(() => {
    const top = Number((max || addDays(today, 3650)).slice(0, 4)), bottom = Number((min || '1930-01-01').slice(0, 4));
    return Array.from({ length: top - bottom + 1 }, (_, i) => top - i);
  }, [min, max, today]);
  const todayOk = (!min || today >= min) && (!max || today <= max);
  const extra = quick || (todayOk ? [{ label: 'Today', value: today }] : []);
  return (
    <>
      <button ref={p.anchor} type="button" disabled={disabled} onClick={() => p.setOpen(!p.open)} aria-haspopup="dialog" aria-expanded={p.open}
        aria-label={ariaLabel ? `${ariaLabel}: ${value ? fmtDay(value) : 'not set'}` : undefined}
        className={`ia-field w-full h-10 sm:h-9 px-3 flex items-center gap-2 text-left text-base sm:text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed ${className}`}>
        <FiCalendar className="shrink-0 text-white/60" />
        <span className={`truncate ${value ? '' : 'text-white/40'}`}>{value ? fmtDay(value) : placeholder}</span>
      </button>
      <Popover p={p} label={ariaLabel || 'Choose a date'}>
        <div className="p-4">
          <Month y={view.y} m={view.m} selected={value} onPick={pick} min={min} max={max} today={today}
            nav={{
              prev: () => setView(addMonths(view, -1)), next: () => setView(addMonths(view, 1)),
              title: yearPicker ? (
                <span className="flex items-center gap-1">
                  <select value={view.m} onChange={(e) => setView({ ...view, m: Number(e.target.value) })} className="ia-select-plain" aria-label="Month">
                    {MONTHS.map((mm, i) => <option key={mm} value={i + 1}>{mm}</option>)}
                  </select>
                  <select value={view.y} onChange={(e) => setView({ ...view, y: Number(e.target.value) })} className="ia-select-plain" aria-label="Year">
                    {years.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
                  </select>
                </span>
              ) : undefined,
            }} />
        </div>
        {(extra.length > 0 || (clearable && value)) && (
          <div className="flex items-center gap-2 px-4 py-3 border-t border-white/10">
            {extra.map((x) => <button key={x.label} type="button" onClick={() => pick(x.value)} className="ia-control h-8 px-3 rounded-full text-xs font-semibold text-white">{x.label}</button>)}
            {clearable && value && <button type="button" onClick={() => pick('')} className="ml-auto h-8 px-3 rounded-full text-xs font-semibold text-white/70 hover:bg-white/10 inline-flex items-center gap-1"><FiX /> Clear</button>}
          </div>
        )}
      </Popover>
    </>
  );
}

/** A month ('YYYY-MM'): a field that opens the year with its twelve months. */
export function MonthPicker({ value, onChange, max, min, className = '', 'aria-label': ariaLabel = 'Month' }) {
  const p = usePopover();
  const thisMonth = todayIndia().slice(0, 7);
  const [year, setYear] = useState(() => Number((value || thisMonth).slice(0, 4)));
  useEffect(() => { if (p.open) setYear(Number((value || thisMonth).slice(0, 4))); }, [p.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = value ? `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}` : 'Choose a month';
  return (
    <>
      <button ref={p.anchor} type="button" onClick={() => p.setOpen(!p.open)} aria-haspopup="dialog" aria-expanded={p.open} aria-label={`${ariaLabel}: ${label}`}
        className={`ia-field w-full h-10 sm:h-9 px-3 flex items-center gap-2 text-left text-base sm:text-sm text-white ${className}`}>
        <FiCalendar className="shrink-0 text-white/60" /> <span className="truncate">{label}</span>
      </button>
      <Popover p={p} label={ariaLabel}>
        <div className="p-4 w-[17rem]">
          <div className="flex items-center justify-between h-9 mb-2">
            <button type="button" onClick={() => setYear(year - 1)} disabled={min && `${year - 1}-12` < min} aria-label="Previous year" className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 disabled:opacity-30"><FiChevronLeft /></button>
            <span className="text-sm font-semibold">{year}</span>
            <button type="button" onClick={() => setYear(year + 1)} disabled={max && `${year + 1}-01` > max} aria-label="Next year" className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10 disabled:opacity-30"><FiChevronRight /></button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {SHORT.map((mm, i) => {
              const v = `${year}-${pad(i + 1)}`;
              const off = (max && v > max) || (min && v < min);
              return (
                <button key={mm} type="button" disabled={off} onClick={() => { onChange(v); p.setOpen(false); }} aria-pressed={v === value}
                  className={`h-10 rounded-full text-sm ${v === value ? 'ia-day-on font-semibold' : off ? 'text-white/25 cursor-not-allowed' : 'hover:bg-white/10'} ${v === thisMonth && v !== value ? 'ia-day-today' : ''}`}>{mm}</button>
              );
            })}
          </div>
        </div>
      </Popover>
    </>
  );
}
