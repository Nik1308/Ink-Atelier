'use client';
import { useEffect } from 'react';

const KEY = 'inkatelier.adSource';

/** Remembers which ad link brought this visitor (utm_* or fbclid) for this browser tab session. */
export default function AdSource() {
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const utm = { source: q.get('utm_source'), campaign: q.get('utm_campaign'), content: q.get('utm_content'), fbclid: q.get('fbclid') };
      if (utm.source || utm.fbclid) sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(utm).filter(([, v]) => v))));
    } catch { /* storage blocked */ }
  }, []);
  return null;
}

export function adSource() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') || undefined; } catch { return undefined; }
}
