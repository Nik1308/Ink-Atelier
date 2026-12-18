import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Drawer } from '../../../shared';
import { FiHome, FiUsers, FiFileText, FiCreditCard, FiMessageCircle, FiLogOut, FiMenu, FiUserPlus, FiShoppingBag, FiPackage, FiEdit3, FiSettings, FiCalendar, FiBriefcase, FiClock, FiChevronDown, FiInbox, FiPhoneCall, FiTrendingUp, FiSearch } from 'react-icons/fi';

// `more: true` tabs sit under the "More" menu on desktop so the bar fits a laptop screen.
const NAV_LINKS = [
  { label: 'Dashboard', key: 'dashboard', icon: <FiHome /> },
  { label: 'Inbox', key: 'inbox', icon: <FiInbox /> },
  { label: 'Appointments', key: 'appointments', icon: <FiClock /> },
  { label: 'Billing', key: 'billing', icon: <FiShoppingBag /> },
  { label: 'Forms', key: 'consent-forms', icon: <FiEdit3 /> },
  { label: 'Stock', key: 'inventory', icon: <FiPackage /> },
  { label: 'Follow-ups', key: 'follow-ups', icon: <FiPhoneCall /> },
  { label: 'Leads', key: 'leads', more: true, icon: <FiUserPlus /> },
  { label: 'Customers', key: 'customers', more: true, icon: <FiUsers /> },
  { label: 'Old consents', key: 'consents', more: true, icon: <FiFileText /> },
  { label: 'Payments', key: 'payments', more: true, icon: <FiCreditCard /> },
  { label: 'Advances', key: 'bookings', more: true, icon: <FiCalendar /> },
  { label: 'Messages', key: 'messages', more: true, icon: <FiMessageCircle /> },
  { label: 'Staff', key: 'staff', more: true, icon: <FiBriefcase /> },
  { label: 'Ads', key: 'ads', more: true, icon: <FiTrendingUp /> },
  { label: 'Search', key: 'search', more: true, icon: <FiSearch /> },
  { label: 'Settings', key: 'settings', icon: <FiSettings /> },
];

const AdminNav = ({ onLogout, activeTab, onTabChange, allowedTabs }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);
  useEffect(() => {
    if (!moreOpen) return undefined;
    const close = (e) => { if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setMoreOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [moreOpen]);
  const openDrawer = () => setDrawerOpen(true);
  const closeDrawer = () => setDrawerOpen(false);
  const handleLinkClick = (key) => {
    onTabChange(key);
    closeDrawer();
  };
  // Only show links from allowedTabs if provided
  const filteredLinks = allowedTabs ? NAV_LINKS.filter(l => allowedTabs.includes(l.key)) : NAV_LINKS;
  const mainLinks = filteredLinks.filter(l => !l.more);
  const moreLinks = filteredLinks.filter(l => l.more);
  const activeMore = moreLinks.find(l => l.key === activeTab);
  return (
    <header className="fixed top-0 left-0 w-full z-50 bg-black/60 bg-blur-xl drop-shadow-lg border-b border-white/10 dark:border-white/30 backdrop-blur-lg select-none">
      {/* ROW LAYOUT */}
      <div className="max-w-8xl mx-auto px-3 sm:px-6 h-16 flex items-center relative">
        {/* Hamburger (mobile left) */}
        <button
          type="button"
          className="md:hidden flex items-center justify-center p-2 rounded-lg text-white/80 hover:text-white/100 transition z-10"
          aria-label="Open navigation menu"
          onClick={openDrawer}
        >
          <FiMenu className="text-2xl" />
        </button>
        {/* Logo - left on desktop, absolutely centered on mobile */}
        <div className="hidden md:flex items-center h-full mr-4">
          <Link to="/admin" className="flex items-center gap-2 sm:gap-3 py-2">
            <img src={process.env.PUBLIC_URL + '/logo192.png'}
                alt="Ink Atelier Logo"
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border-2 border-white/20" />
          </Link>
        </div>
        {/* On mobile - absolutely centered logo */}
        <div className="md:hidden absolute left-1/2 transform -translate-x-1/2 z-0">
          <Link to="/admin" className="flex items-center gap-2 sm:gap-3 py-2 justify-center">
            <img src={process.env.PUBLIC_URL + '/logo192.png'}
                alt="Ink Atelier Logo"
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border-2 border-white/20" />
          </Link>
        </div>
        {/* Nav Tabs - always centered on desktop (flex-1) */}
        <nav className="hidden md:flex flex-1 justify-center gap-1 whitespace-nowrap">
          {mainLinks.map(link => (
            <button
              type="button"
              key={link.key}
              onClick={() => onTabChange(link.key)}
              className={`flex shrink-0 items-center gap-2 px-3 py-2 rounded-lg text-white/80 font-semibold transition hover:bg-white/10 hover:text-white focus:text-white focus:bg-white/10
                ${activeTab === link.key ? 'bg-white/20 text-white shadow font-bold' : ''}`}
              aria-current={activeTab === link.key ? 'page' : undefined}
            >
              <span className="text-lg">{link.icon}</span>
              <span>{link.label}</span>
            </button>
          ))}
                  {moreLinks.length > 0 && (
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                onClick={() => setMoreOpen(o => !o)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`flex shrink-0 items-center gap-2 px-3 py-2 rounded-lg text-white/80 font-semibold transition hover:bg-white/10 hover:text-white ${activeMore ? 'bg-white/20 text-white' : ''}`}
              >
                <span>{activeMore ? activeMore.label : 'More'}</span>
                <FiChevronDown className={`transition ${moreOpen ? 'rotate-180' : ''}`} />
              </button>
              {moreOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl bg-neutral-900 border border-white/15 shadow-xl py-1 z-50">
                  {moreLinks.map(link => (
                    <button
                      type="button"
                      role="menuitem"
                      key={link.key}
                      onClick={() => { onTabChange(link.key); setMoreOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-2 text-left text-white/85 hover:bg-white/10 ${activeTab === link.key ? 'bg-white/10 text-white font-semibold' : ''}`}
                    >
                      <span className="text-lg">{link.icon}</span>
                      <span>{link.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>
        {/* Desktop logout - right side always */}
        <div className="hidden md:flex items-center h-full ml-4">
          <button
            onClick={onLogout}
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-rose-500/80 hover:bg-rose-700 text-white font-semibold text-base ml-2 shadow-sm focus:outline-none"
          >
            <FiLogOut className="text-lg" />
            <span>Logout</span>
          </button>
        </div>
        {/* Mobile Logout (right) */}
        <div className="flex md:hidden items-center ml-auto z-10">
          <button
            onClick={onLogout}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/80 hover:bg-rose-700 text-white font-semibold text-base ml-2 shadow-sm focus:outline-none"
          >
            <FiLogOut className="text-lg" />
          </button>
        </div>
      </div>
      {/* Drawer for mobile (left side) */}
      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        maxWidth="max-w-xs"
        side="left"
      >
        <div className="flex flex-col gap-1 pt-2 px-1">
          {/* Drawer close btn mobile only */}
          <div className="flex items-center justify-between mb-2 px-2">
            <h2 className="font-bold text-xl text-black">Menu</h2>
            {/* <button onClick={closeDrawer} aria-label="Close Drawer" className="text-2xl font-bold text-gray-500 hover:text-gray-900 -mr-2">×</button> */}
          </div>
          {filteredLinks.map(link => (
            <button
              type="button"
              key={link.key}
              onClick={() => handleLinkClick(link.key)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-black font-semibold text-base w-full text-left transition hover:bg-gray-100 hover:text-black focus:text-black focus:bg-gray-100
                ${activeTab === link.key ? 'bg-gray-200 text-black shadow font-bold' : ''}`}
              aria-current={activeTab === link.key ? 'page' : undefined}
            >
              <span className="text-[1.35em] text-black">{link.icon}</span>
              <span>{link.label}</span>
            </button>
          ))}
        </div>
        <div className="border-t border-gray-200 p-4 mt-4">
          <button
            onClick={() => { onLogout(); closeDrawer(); }}
            className="w-full flex items-center gap-3 justify-center px-4 py-2 rounded-xl bg-rose-500/80 hover:bg-rose-700 text-white font-bold text-base shadow focus:outline-none"
          >
            <FiLogOut className="text-lg" /> Logout
          </button>
        </div>
      </Drawer>
    </header>
  );
};

export default AdminNav;
