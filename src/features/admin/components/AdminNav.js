import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../studio/api';
import { Link } from 'react-router-dom';
import { useAdminTheme } from '../../studio/theme';
import { FiHome, FiUsers, FiLogOut, FiMenu, FiX, FiShoppingBag, FiPackage, FiEdit3, FiSettings, FiBriefcase, FiClock, FiInbox, FiPhoneCall, FiTrendingUp, FiSearch, FiArchive, FiFileText, FiDownload, FiGift } from 'react-icons/fi';

/** Tabs grouped by what people do; each role only sees the tabs it is allowed. */
export const NAV_GROUPS = [
  { title: 'Today', links: [
    { label: 'Dashboard', key: 'dashboard', icon: <FiHome /> },
    { label: 'Inbox', key: 'inbox', icon: <FiInbox /> },
    { label: 'Appointments', key: 'appointments', icon: <FiClock /> },
    { label: 'Follow-ups', key: 'follow-ups', icon: <FiPhoneCall /> },
  ] },
  { title: 'Clients & money', links: [
    { label: 'Billing', key: 'billing', icon: <FiShoppingBag /> },
    { label: 'Clients', key: 'clients', icon: <FiUsers /> },
    { label: 'Forms', key: 'consent-forms', icon: <FiEdit3 /> },
  ] },
  { title: 'Studio', links: [
    { label: 'Stock', key: 'inventory', icon: <FiPackage /> },
    { label: 'Supplier bills', key: 'supplier-bills', icon: <FiFileText /> },
    { label: 'Accountant', key: 'accountant', icon: <FiDownload /> },
    { label: 'Staff', key: 'staff', icon: <FiBriefcase /> },
    { label: 'Settings', key: 'settings', icon: <FiSettings /> },
  ] },
  { title: 'Growth', links: [
    { label: 'Promotions', key: 'promotions', icon: <FiGift /> },
    { label: 'Ads', key: 'ads', icon: <FiTrendingUp /> },
    { label: 'Search', key: 'search', icon: <FiSearch /> },
  ] },
  { title: 'Records', links: [
    { label: 'Old records', key: 'old-records', icon: <FiArchive /> },
  ] },
];

/**
 * How many Inbox chats have client messages nobody has opened. Checked every 30 seconds, and straight away when a
 * chat is opened (the Inbox sends an "ia:inbox" event).
 */
function useInboxUnread(enabled) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const check = () => api.get('/concierge/unread').then((r) => { if (alive) setCount(r?.count || 0); }).catch(() => undefined);
    check();
    const t = setInterval(check, 30000);
    const now = (e) => (typeof e.detail?.count === 'number' ? setCount(e.detail.count) : check());
    window.addEventListener('ia:inbox', now);
    return () => { alive = false; clearInterval(t); window.removeEventListener('ia:inbox', now); };
  }, [enabled]);
  return count;
}

export const labelFor = (key) => NAV_GROUPS.flatMap((g) => g.links).find((l) => l.key === key)?.label ?? '';

/**
 * Side drawer navigation. On large screens it is pinned open beside the page (the menu button hides it);
 * on smaller screens it slides over the page and closes after choosing, tapping outside or pressing Esc.
 */
const AdminNav = ({ onLogout, activeTab, onTabChange, allowedTabs, open, setOpen, isDesktop, userName, compact = false }) => {
  const panelRef = useRef(null);
  const overlay = open && !isDesktop;

  useEffect(() => {
    if (!overlay) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    const first = panelRef.current?.querySelector('button');
    first?.focus();
    const body = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // stop the page scrolling behind the open drawer
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = body; };
  }, [overlay, setOpen]);

  // Icons only (e.g. on Settings, which has its own menu); names show on hover. Only when pinned on a desktop.
  const slim = compact && isDesktop;
  const groups = NAV_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => !allowedTabs || allowedTabs.includes(l.key)) })).filter((g) => g.links.length);
  const choose = (key) => { onTabChange(key); if (!isDesktop) setOpen(false); };
  const unread = useInboxUnread(!allowedTabs || allowedTabs.includes('inbox'));

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-black/70 backdrop-blur-lg border-b border-white/10 select-none">
        <div className="h-full px-3 sm:px-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Hide menu' : 'Show menu'}
            aria-expanded={open}
            aria-controls="admin-drawer"
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
          >
            {overlay ? <FiX className="text-2xl" /> : <FiMenu className="text-2xl" />}
          </button>
          <Link to="/admin" className="flex items-center gap-2 shrink-0" aria-label="Ink Atelier admin">
            <img src={process.env.PUBLIC_URL + '/logo192.png'} alt="" className="w-9 h-9 rounded-full bg-white border-2 border-white/20" />
          </Link>
          <h1 className="text-white font-semibold text-lg truncate">{labelFor(activeTab)}</h1>
          <button
            type="button"
            onClick={onLogout}
            className="ml-auto flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg bg-rose-500/80 hover:bg-rose-700 text-white font-semibold shadow-sm"
            aria-label="Log out"
          >
            <FiLogOut className="text-lg" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {overlay && <div className="fixed inset-0 top-16 z-40" style={{ background: 'rgba(0, 0, 0, 0.45)' }} onClick={() => setOpen(false)} aria-hidden="true" />}

      <nav
        id="admin-drawer"
        ref={panelRef}
        aria-label="Admin sections"
        className={`fixed top-16 bottom-0 left-0 z-40 ${slim ? 'w-16' : 'w-64'} bg-neutral-950/95 backdrop-blur-lg border-r border-white/10 overflow-y-auto overflow-x-hidden transition-[transform,width] duration-200 ${open ? 'translate-x-0' : '-translate-x-full'}`}
        {...(!open ? { inert: '' } : {})}
      >
        <div className="py-3 px-2 space-y-4">
          {groups.map((g) => (
            <div key={g.title}>
              {slim ? <div className="mx-3 mb-1 border-t border-white/10" /> : <p className="px-3 pb-1 text-[11px] uppercase tracking-wider text-white/40">{g.title}</p>}
              <ul className="space-y-0.5">
                {g.links.map((l) => (
                  <li key={l.key}>
                    <button
                      type="button"
                      onClick={() => choose(l.key)}
                      aria-current={activeTab === l.key ? 'page' : undefined}
                      aria-label={slim ? l.label : undefined}
                      title={slim ? l.label : undefined}
                      className={`w-full flex items-center gap-3 ${slim ? 'justify-center px-0' : 'px-3'} py-2.5 rounded-lg text-left font-medium transition ${activeTab === l.key ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}
                    >
                      <span className="text-lg relative">
                        {l.icon}
                        {slim && l.key === 'inbox' && unread > 0 && <span className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-neutral-950" aria-hidden="true" />}
                      </span>
                      {!slim && <span>{l.label}</span>}
                      {!slim && l.key === 'inbox' && unread > 0 && (
                        <span className="ml-auto min-w-[1.4rem] h-5 px-1.5 rounded-full bg-emerald-400 text-black text-xs font-semibold flex items-center justify-center" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!slim && <ThemeSwitch />}
          {!slim && userName && <p className="px-3 pt-2 border-t border-white/10 text-xs text-white/40">Signed in as {userName}</p>}
        </div>
      </nav>
    </>
  );
};

export const THEME_OPTIONS = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Device']];

/** Light / dark / match the device, for whoever is using this browser. */
export function ThemeSwitch() {
  const { pref, setPref } = useAdminTheme();
  return (
    <div className="px-3 pt-3 border-t border-white/10">
      <p className="text-[11px] uppercase tracking-wider text-white/40 pb-1">Appearance</p>
      <div className="flex rounded-lg border border-white/15 p-0.5" role="group" aria-label="Appearance">
        {THEME_OPTIONS.map(([v, label]) => (
          <button key={v} type="button" onClick={() => setPref(v)} aria-pressed={pref === v}
            className={`flex-1 px-2 py-1 rounded-md text-xs font-medium ${pref === v ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'}`}>{label}</button>
        ))}
      </div>
    </div>
  );
}

export default AdminNav;
