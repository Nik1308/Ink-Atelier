'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import ChatWidget from './ChatWidget';
import { SITE } from '../lib/site';

/**
 * The floating chat everywhere except the Book page (which has its own), only while the studio has the
 * chat button switched on (Settings → Chat assistant).
 */
export default function FloatingChat() {
  const path = usePathname();
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`${SITE.apiUrl}/public/features`).then((r) => (r.ok ? r.json() : null)).then((f) => { if (live) setOn(!!f?.chatButton); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return !on || path === '/book' ? null : <ChatWidget />;
}
