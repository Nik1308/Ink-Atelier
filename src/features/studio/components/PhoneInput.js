import React, { useEffect, useState } from 'react';
import { isValidPhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/min';

// India first, then where most visiting clients come from. "Other" lets people type any +code.
export const COUNTRIES = [
  ['91', 'India'], ['971', 'UAE'], ['44', 'UK'], ['1', 'USA / Canada'], ['61', 'Australia'], ['65', 'Singapore'],
  ['977', 'Nepal'], ['94', 'Sri Lanka'], ['880', 'Bangladesh'], ['966', 'Saudi Arabia'], ['974', 'Qatar'], ['968', 'Oman'],
  ['965', 'Kuwait'], ['973', 'Bahrain'], ['60', 'Malaysia'], ['49', 'Germany'], ['33', 'France'], ['31', 'Netherlands'],
  ['34', 'Spain'], ['39', 'Italy'], ['41', 'Switzerland'], ['353', 'Ireland'], ['64', 'New Zealand'], ['81', 'Japan'],
  ['82', 'South Korea'], ['7', 'Russia'], ['other', 'Other country'],
];

const split = (value) => {
  const v = String(value || '').trim();
  if (!v) return { code: '91', national: '' };
  const n = parsePhoneNumberFromString(v.startsWith('+') ? v : `+91${v.replace(/\D/g, '').slice(-10)}`);
  if (n && COUNTRIES.some(([c]) => c === n.countryCallingCode)) return { code: n.countryCallingCode, national: n.nationalNumber };
  return v.startsWith('+') ? { code: 'other', national: v } : { code: '91', national: v.replace(/\D/g, '') };
};

/** Full international number from the country and what was typed ("09845…" and spaces are fine). */
export const joinPhone = (code, national) => {
  const digits = String(national || '').replace(/\D/g, '');
  if (!digits) return '';
  if (code === 'other') return String(national).trim().startsWith('+') ? `+${digits}` : `+${digits}`;
  return `+${code}${digits.replace(/^0+/, '')}`;
};

/** Digits for wa.me links (country code included); an old bare 10-digit number is Indian. */
export const waDigits = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; };
export const telHref = (p) => `tel:+${waDigits(p)}`;

/** "98450 11111" for Indian numbers, "+44 7911 123456" for others; shown as stored if unreadable. */
export const formatPhone = (p) => {
  if (!p) return '';
  const s = String(p);
  const n = parsePhoneNumberFromString(s.startsWith('+') ? s : `+${waDigits(s)}`);
  if (!n || !n.isValid()) return s;
  return n.countryCallingCode === '91' ? n.formatNational().replace(/^0/, '') : n.formatInternational();
};

export const phoneLooksValid = (e164) => { try { return isValidPhoneNumber(e164 || ''); } catch { return false; } };

const field = 'rounded-lg bg-black/40 border border-white/20 px-3 py-2 text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-white/40';

/**
 * Mobile number with country. Calls onChange with the full international number (e.g. +447911123456).
 * Indian numbers can be typed as usual (98450 11111).
 */
export default function PhoneInput({ value, onChange, required, autoFocus, id, className = '', large = false }) {
  const [{ code, national }, setParts] = useState(() => split(value));
  const [touched, setTouched] = useState(false);
  // Follow outside changes (e.g. a form being reset), without fighting what's being typed.
  useEffect(() => {
    if (value !== joinPhone(code, national)) setParts(split(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const update = (c, n) => { setParts({ code: c, national: n }); onChange(joinPhone(c, n)); };
  const full = joinPhone(code, national);
  const bad = touched && national && !phoneLooksValid(full);
  const size = large ? 'text-lg py-3' : '';
  return (
    <div className={className}>
      <div className="flex gap-2">
        {/* Shows just the code (+91); the list itself names the countries, since some share a code (+1). */}
        <div className={`${field} ${size} relative w-24 shrink-0 flex items-center justify-between gap-1 pr-2`}>
          <span className="tabular-nums">{code === 'other' ? 'Other' : `+${code}`}</span>
          <span aria-hidden="true" className="text-white/50 text-xs">▾</span>
          <select aria-label="Country code" value={code} onChange={(e) => update(e.target.value, e.target.value === 'other' ? '+' : national)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
            {COUNTRIES.map(([c, name]) => <option key={c} value={c}>{c === 'other' ? name : `+${c} ${name}`}</option>)}
          </select>
        </div>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus={autoFocus}
          required={required}
          value={national}
          onChange={(e) => update(code, e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={code === '91' ? '98450 11111' : code === 'other' ? '+ country code and number' : 'Mobile number'}
          aria-invalid={bad ? 'true' : undefined}
          className={`${field} ${size} flex-1 min-w-0`}
        />
      </div>
      {bad && <p className="text-xs text-amber-200 mt-1">That number doesn't look right. Check the country and the digits.</p>}
    </div>
  );
}
