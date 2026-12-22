import { useEffect, useState } from 'react';

/**
 * Admin appearance: light, dark, or match the device. Saved per browser (each person and device can
 * choose), shared between the drawer switch and Settings → Appearance.
 */
const KEY = 'ia.admin.theme';
const EVENT = 'ia-admin-theme';
const PALETTE_KEY = 'ia.admin.palette';
const PALETTE_EVENT = 'ia-admin-palette';

/** Colour palettes for the glass: six shades each, darkest to lightest. Graphite is the original neutral look. */
export const PALETTES = [
  { key: 'graphite', name: 'Graphite', mood: 'Neutral · Clean · Apple-like', shades: ['#0B0B0D', '#141417', '#2C2C30', '#6E7180', '#A9ACB6', '#E9E9EE'] },
  { key: 'lavender', name: 'Smoky Lavender', mood: 'Elegant · Creative · Modern', shades: ['#17151C', '#292531', '#45404F', '#716879', '#AAA2B3', '#E2DDE7'] },
  { key: 'mocha', name: 'Warm Mocha', mood: 'Warm · Luxury · Timeless', shades: ['#211B1A', '#382A28', '#60433D', '#916B60', '#C1A094', '#E8D8CE'] },
  { key: 'forest', name: 'Forest & Olive', mood: 'Natural · Organic · Refined', shades: ['#17251F', '#344B3A', '#65745A', '#A6A078', '#D6C99A', '#F1EBDD'] },
  { key: 'slate', name: 'Midnight Slate', mood: 'Professional · Technical · Premium', shades: ['#111522', '#1E263B', '#303D59', '#536684', '#98A9C4', '#DCE3EF'] },
  { key: 'burgundy', name: 'Burgundy Rose', mood: 'Bold · Romantic · Fashion-forward', shades: ['#1D1015', '#421B29', '#702B40', '#A64C61', '#D28B96', '#F1DDE0'] },
];

export const getPalettePref = () => { try { const v = localStorage.getItem(PALETTE_KEY); return PALETTES.some((x) => x.key === v) ? v : 'graphite'; } catch { return 'graphite'; } };
export function setPalettePref(key) {
  try { localStorage.setItem(PALETTE_KEY, key); } catch { /* private mode: lasts for this page only */ }
  window.dispatchEvent(new CustomEvent(PALETTE_EVENT, { detail: key }));
}
const media = () => window.matchMedia('(prefers-color-scheme: light)');

export const getThemePref = () => { try { return localStorage.getItem(KEY) || 'dark'; } catch { return 'dark'; } };
export function setThemePref(pref) {
  try { localStorage.setItem(KEY, pref); } catch { /* private mode: lasts for this page only */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: pref }));
}

export function useAdminTheme() {
  const [pref, setPref] = useState(getThemePref);
  const [palette, setPalette] = useState(getPalettePref);
  const [deviceLight, setDeviceLight] = useState(() => media().matches);
  useEffect(() => {
    const onPref = (e) => setPref(e.detail);
    const onPalette = (e) => setPalette(e.detail);
    window.addEventListener(PALETTE_EVENT, onPalette);
    const mq = media();
    const onDevice = () => setDeviceLight(mq.matches);
    window.addEventListener(EVENT, onPref);
    mq.addEventListener('change', onDevice);
    return () => { window.removeEventListener(EVENT, onPref); window.removeEventListener(PALETTE_EVENT, onPalette); mq.removeEventListener('change', onDevice); };
  }, []);
  const effective = pref === 'system' ? (deviceLight ? 'light' : 'dark') : pref;
  return { pref, effective, setPref: setThemePref, palette, setPalette: setPalettePref };
}

/** Colours for charts (drawn with inline colours, so they can't use the theme stylesheet): monochrome, like the graphite glass. */
export const chartColors = (effective) => {
  // Bars take the chosen palette (Graphite: soft white on dark, near-black on light).
  const p = PALETTES.find((x) => x.key === getPalettePref()) || PALETTES[0];
  const bar = p.key === 'graphite' ? null : effective === 'light' ? p.shades[2] : p.shades[4];
  const base = effective === 'light'
  ? { bar: '#2c2c30', ink: 'rgba(24,24,27,0.65)', grid: 'rgba(0,0,0,0.08)', cursor: 'rgba(0,0,0,0.05)', track: 'rgba(0,0,0,0.06)' }
  : { bar: 'rgba(255,255,255,0.82)', ink: 'rgba(255,255,255,0.6)', grid: 'rgba(255,255,255,0.08)', cursor: 'rgba(255,255,255,0.06)', track: 'rgba(255,255,255,0.05)' };
  return bar ? { ...base, bar } : base;
};
