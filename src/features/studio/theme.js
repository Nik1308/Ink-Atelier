import { useEffect, useState } from 'react';

/**
 * Admin appearance: light, dark, or match the device. Saved per browser (each person and device can
 * choose), shared between the drawer switch and Settings → Appearance.
 */
const KEY = 'ia.admin.theme';
const EVENT = 'ia-admin-theme';
const media = () => window.matchMedia('(prefers-color-scheme: light)');

export const getThemePref = () => { try { return localStorage.getItem(KEY) || 'dark'; } catch { return 'dark'; } };
export function setThemePref(pref) {
  try { localStorage.setItem(KEY, pref); } catch { /* private mode: lasts for this page only */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: pref }));
}

export function useAdminTheme() {
  const [pref, setPref] = useState(getThemePref);
  const [deviceLight, setDeviceLight] = useState(() => media().matches);
  useEffect(() => {
    const onPref = (e) => setPref(e.detail);
    const mq = media();
    const onDevice = () => setDeviceLight(mq.matches);
    window.addEventListener(EVENT, onPref);
    mq.addEventListener('change', onDevice);
    return () => { window.removeEventListener(EVENT, onPref); mq.removeEventListener('change', onDevice); };
  }, []);
  const effective = pref === 'system' ? (deviceLight ? 'light' : 'dark') : pref;
  return { pref, effective, setPref: setThemePref };
}

/** Colours for charts (drawn with inline colours, so they can't use the theme stylesheet): monochrome, like the graphite glass. */
export const chartColors = (effective) => (effective === 'light'
  ? { bar: '#2c2c30', ink: 'rgba(24,24,27,0.65)', grid: 'rgba(0,0,0,0.08)', cursor: 'rgba(0,0,0,0.05)', track: 'rgba(0,0,0,0.06)' }
  : { bar: 'rgba(255,255,255,0.82)', ink: 'rgba(255,255,255,0.6)', grid: 'rgba(255,255,255,0.08)', cursor: 'rgba(255,255,255,0.06)', track: 'rgba(255,255,255,0.05)' });
