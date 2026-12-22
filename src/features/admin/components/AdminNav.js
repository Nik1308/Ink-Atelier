import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../studio/api';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { Link } from 'react-router-dom';
import { useAdminTheme } from '../../studio/theme';
import { FiHome, FiUsers, FiLogOut, FiMenu, FiX, FiShoppingBag, FiPackage, FiEdit3, FiSettings, FiBriefcase, FiClock, FiInbox, FiPhoneCall, FiTrendingUp, FiSearch, FiArchive, FiFileText, FiDownload, FiGift, FiChevronLeft, FiChevronRight, FiChevronUp, FiMoon, FiSun } from 'react-icons/fi';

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
/**
 * What needs someone on each page (the same numbers as the page's own tabs), for the counts beside the menu.
 * Checked every 30 seconds, when the page changes, and straight away when a page says something changed.
 */
function useNavCounts(activeTab) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let alive = true;
    const check = () => api.get('/nav/counts').then((r) => { if (alive && r) setCounts(r); }).catch(() => undefined);
    check();
    const t = setInterval(check, 30000);
    const inbox = (e) => (typeof e.detail?.count === 'number' ? setCounts((c) => ({ ...c, inbox: e.detail.count })) : check());
    window.addEventListener('ia:inbox', inbox);
    window.addEventListener('ia:counts', check);
    return () => { alive = false; clearInterval(t); window.removeEventListener('ia:inbox', inbox); window.removeEventListener('ia:counts', check); };
  }, [activeTab]);
  return counts;
}

const NAV_COUNT_WORD = { inbox: 'unread', appointments: 'need a call', billing: 'to bill', 'consent-forms': 'to check', inventory: 'orders to approve', ads: 'suggestions', 'follow-ups': 'to do' };

/** The logo uploaded in Settings → Studio details (the built-in one when none); refreshed after an upload. */
function useStudioLogo() {
  const [logo, setLogo] = useState(null);
  useEffect(() => {
    const load = () => fetch(`${API_BASE_URL}/public/features`).then((r) => (r.ok ? r.json() : null))
      .then((f) => setLogo(f?.logo ? `${API_BASE_URL}${f.logo}` : null)).catch(() => {});
    load();
    window.addEventListener('ia:logo', load);
    return () => window.removeEventListener('ia:logo', load);
  }, []);
  return logo;
}

export const labelFor = (key) => NAV_GROUPS.flatMap((g) => g.links).find((l) => l.key === key)?.label ?? '';

const ROLE_WORD = { admin: 'Owner', manager: 'Manager', front_desk: 'Front desk', artist: 'Artist' };
const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '·';
const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const todayWords = () => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * The navigation: a floating glass sidebar and a floating top bar. On a computer the sidebar sits beside the page,
 * full (brand, page search with ⌘K, sections, counts, night mode, who is signed in) or as an icon rail whose names
 * show on hover; the round button on its edge switches. On smaller screens it slides in over the page.
 */
const AdminNav = ({ onLogout, activeTab, onTabChange, allowedTabs, open, menuOpen = open, setOpen, isDesktop, userName, userRole, compact = false, onChosen }) => {
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const overlay = open && !isDesktop;
  const slim = compact && isDesktop;
  const [q, setQ] = useState('');
  const [tip, setTip] = useState(null); // the name beside a rail icon, on hover
  const [userMenu, setUserMenu] = useState(false);
  const { effective, setPref } = useAdminTheme();

  useEffect(() => {
    if (!overlay) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    const body = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // stop the page scrolling behind the open menu
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = body; };
  }, [overlay, setOpen]);

  // ⌘K / Ctrl+K: open the menu and search the pages.
  useEffect(() => {
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => searchRef.current?.focus(), 60);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [setOpen]);

  const words = q.trim().toLowerCase();
  const groups = NAV_GROUPS
    .map((g) => ({ ...g, links: g.links.filter((l) => (!allowedTabs || allowedTabs.includes(l.key)) && (!words || l.label.toLowerCase().includes(words))) }))
    .filter((g) => g.links.length);
  // Choosing a page folds the menu away (to the icon rail on a computer); the edge button brings it back.
  const choose = (key) => { setQ(''); setTip(null); onTabChange(key); if (onChosen) onChosen(); else if (!isDesktop) setOpen(false); };
  const counts = useNavCounts(activeTab);
  const logo = useStudioLogo();
  const showTip = (e, l) => {
    if (!slim) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label: l.label, count: counts[l.key], top: r.top + r.height / 2, left: r.right + 14 });
  };
  const first = String(userName || '').trim().split(/\s+/)[0];
  const isDashboard = activeTab === 'dashboard';

  return (
    <>
      {/* Top bar: floats beside the sidebar. */}
      <header className={`ia-chrome ia-topbar fixed z-40 top-3 right-3 h-14 rounded-full select-none flex items-center gap-2 sm:gap-3 pl-2 pr-2 transition-[left] duration-300 ${isDesktop ? (slim ? 'left-[104px]' : 'left-[296px]') : 'left-3'}`}>
        {!isDesktop && (
          <button type="button" onClick={() => setOpen(!menuOpen)} aria-label={menuOpen ? 'Hide menu' : 'Show menu'} aria-expanded={menuOpen} aria-controls="admin-drawer"
            className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10">
            {overlay ? <FiX className="text-xl" /> : <FiMenu className="text-xl" />}
          </button>
        )}
        <div className="min-w-0 pl-2">
          <h1 className="text-white truncate">{isDashboard && first ? `${greeting()}, ${first}` : labelFor(activeTab)}</h1>
          {isDashboard && <p className="text-xs text-white/50 truncate -mt-0.5">{todayWords()}</p>}
        </div>
        <button type="button" onClick={() => { setOpen(true); setTimeout(() => searchRef.current?.focus(), 60); }}
          className="ia-control ml-auto hidden md:flex items-center gap-2 h-10 pl-3 pr-2 rounded-full text-sm text-white/60 hover:text-white w-64">
          <FiSearch className="text-base" /> Search pages
          <kbd className="ml-auto text-[11px] font-medium px-1.5 py-0.5 rounded-md border border-white/15 text-white/50">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <button type="button" onClick={onLogout} aria-label="Log out" title="Log out"
          className="ia-control md:ml-0 ml-auto w-10 h-10 rounded-full flex items-center justify-center text-rose-300 hover:text-rose-200">
          <FiLogOut className="text-lg" />
        </button>
      </header>

      {overlay && <div className="fixed inset-0 z-40" style={{ background: 'rgba(0, 0, 0, 0.4)' }} onClick={() => setOpen(false)} aria-hidden="true" />}

      <nav
        id="admin-drawer"
        ref={panelRef}
        aria-label="Admin sections"
        className={`ia-dock fixed z-50 top-3 bottom-3 left-3 flex flex-col transition-[transform,width] duration-300 ease-out ${slim ? 'w-[80px]' : 'w-[272px]'} ${open ? 'translate-x-0' : '-translate-x-[calc(100%+24px)]'}`}
        {...(!open ? { inert: '' } : {})}
      >
        {/* Brand, and the round button on the edge that folds the menu to icons or opens it. */}
        <div className={`flex items-center gap-3 pt-4 pb-3 ${slim ? 'justify-center px-0' : 'px-4'}`}>
          <Link to="/admin" className="shrink-0" aria-label="Ink Atelier admin">
            <img src={logo || process.env.PUBLIC_URL + '/logo192.png'} alt="" className="w-10 h-10 rounded-full bg-white object-contain ia-logo"
              onError={(e) => { e.currentTarget.src = process.env.PUBLIC_URL + '/logo192.png'; }} />
          </Link>
          {!slim && (
            <div className="min-w-0">
              <p className="text-white font-semibold leading-tight truncate">Ink Atelier</p>
              <p className="text-xs text-white/50 truncate">Studio OS</p>
            </div>
          )}
        </div>
        {isDesktop && (
          <button type="button" onClick={() => setOpen(slim)} aria-label={slim ? 'Open the menu' : 'Fold the menu to icons'} aria-expanded={!slim}
            className="ia-edge-btn absolute -right-3 top-6 w-7 h-7 rounded-full flex items-center justify-center">
            {slim ? <FiChevronRight /> : <FiChevronLeft />}
          </button>
        )}

        <div className={slim ? 'px-3 pb-2' : 'px-3 pb-2'}>
          {slim ? (
            <button type="button" onClick={() => { setOpen(true); setTimeout(() => searchRef.current?.focus(), 60); }} aria-label="Search pages"
              onMouseEnter={(e) => showTip(e, { label: `Search pages (${IS_MAC ? '⌘K' : 'Ctrl K'})`, key: '' })} onMouseLeave={() => setTip(null)}
              className="w-full h-11 rounded-2xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10"><FiSearch className="text-lg" /></button>
          ) : (
            <label className="ia-control flex items-center gap-2 h-10 px-3 rounded-2xl text-white/60 focus-within:text-white">
              <FiSearch className="shrink-0" />
              <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages" aria-label="Search pages"
                onKeyDown={(e) => { if (e.key === 'Enter' && groups[0]) choose(groups[0].links[0].key); if (e.key === 'Escape') setQ(''); }}
                className="min-w-0 flex-1 bg-transparent outline-none text-sm text-white placeholder-white/45" />
              <kbd className="text-[11px] font-medium px-1.5 py-0.5 rounded-md border border-white/15 text-white/50">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
            </label>
          )}
        </div>

        <div className="ia-dock-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 pb-2 space-y-3" onScroll={() => setTip(null)}>
          {groups.length === 0 && <p className="px-2 py-3 text-sm text-white/50">No page called “{q}”.</p>}
          {groups.map((g) => (
            <div key={g.title}>
              {slim ? <div className="mx-3 my-1.5 border-t border-white/10" /> : <p className="px-3 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/40">{g.title}</p>}
              <ul className="space-y-1">
                {g.links.map((l) => {
                  const on = activeTab === l.key;
                  const n = counts[l.key] || 0;
                  return (
                    <li key={l.key}>
                      <button
                        type="button"
                        onClick={() => choose(l.key)}
                        onMouseEnter={(e) => showTip(e, l)}
                        onMouseLeave={() => setTip(null)}
                        aria-current={on ? 'page' : undefined}
                        aria-label={slim ? `${l.label}${n ? `, ${n} ${NAV_COUNT_WORD[l.key] || 'to do'}` : ''}` : undefined}
                        className={`w-full flex items-center gap-3 ${slim ? 'justify-center px-0 h-11' : 'px-3 h-10'} rounded-2xl text-left text-sm font-medium transition ${on ? 'ia-nav-on' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                      >
                        <span className="text-[1.05rem] relative">
                          {l.icon}
                          {slim && n > 0 && <span className={`absolute -top-1 -right-1.5 w-2 h-2 rounded-full ${l.key === 'inbox' ? 'bg-emerald-400' : 'bg-orange-400'}`} aria-hidden="true" />}
                        </span>
                        {!slim && <span className="truncate">{l.label}</span>}
                        {!slim && n > 0 && (
                          <span className={`ml-auto min-w-[1.5rem] h-5 px-1.5 rounded-full text-[11px] font-semibold flex items-center justify-center ${l.key === 'inbox' ? 'bg-emerald-400 text-black' : 'ia-count'}`}
                            aria-label={`${n} ${NAV_COUNT_WORD[l.key] || 'to do'}`}>{n > 99 ? '99+' : n}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Night mode, and who is signed in (with Log out). */}
        <div className="px-3 pt-2 pb-3 space-y-2 border-t border-white/10">
          {slim ? (
            <button type="button" onClick={() => setPref(effective === 'dark' ? 'light' : 'dark')} aria-label={effective === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
              onMouseEnter={(e) => showTip(e, { label: effective === 'dark' ? 'Day mode' : 'Night mode', key: '' })} onMouseLeave={() => setTip(null)}
              className="w-full h-11 rounded-2xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10">{effective === 'dark' ? <FiSun /> : <FiMoon />}</button>
          ) : (
            <label className="flex items-center gap-3 px-3 h-10 rounded-2xl text-sm text-white/75 cursor-pointer hover:bg-white/5">
              <FiMoon className="text-[1.05rem]" /> Night mode
              <span className="ml-auto">
                <input type="checkbox" className="sr-only peer" checked={effective === 'dark'} onChange={(e) => setPref(e.target.checked ? 'dark' : 'light')} />
                <span className="ia-switch" aria-hidden="true" />
              </span>
            </label>
          )}
          <div className="relative">
            <button type="button" onClick={() => setUserMenu(!userMenu)} aria-expanded={userMenu} aria-label={`${userName || 'Account'}: account menu`}
              className={`ia-control w-full flex items-center gap-3 ${slim ? 'justify-center p-1.5' : 'p-2 pr-3'} rounded-2xl text-left`}>
              <span className="relative shrink-0 w-9 h-9 rounded-full ia-avatar flex items-center justify-center text-sm font-semibold">
                {initials(userName)}
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ia-ring" aria-hidden="true" />
              </span>
              {!slim && (
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-white truncate">{userName || 'Signed in'}</span>
                  <span className="block text-xs text-white/50 truncate">{ROLE_WORD[userRole] || 'Studio OS'}</span>
                </span>
              )}
              {!slim && <FiChevronUp className={`text-white/50 transition ${userMenu ? '' : 'rotate-180'}`} />}
            </button>
            {userMenu && (
              <div className={`ia-popover absolute bottom-full mb-2 ${slim ? 'left-0 w-48' : 'left-0 right-0'}`} role="menu">
                <button type="button" role="menuitem" onClick={() => { setUserMenu(false); onTabChange('settings'); }} hidden={allowedTabs && !allowedTabs.includes('settings')}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-white hover:bg-white/10 rounded-lg"><FiSettings /> Settings</button>
                <button type="button" role="menuitem" onClick={onLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-rose-300 hover:bg-white/10 rounded-lg"><FiLogOut /> Log out</button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {tip && slim && (
        <div className="ia-tip fixed z-[70] pointer-events-none" style={{ top: tip.top, left: tip.left, transform: 'translateY(-50%)' }} role="tooltip">
          {tip.label}{tip.count > 0 && <span className="ml-2 ia-count px-1.5 rounded-full text-[11px]">{tip.count}</span>}
        </div>
      )}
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
