import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUserData, clearAuthData } from '../../../shared/utils/auth';
import { SEO } from '../../../shared/components/ui';
import AdminNav from '../components/AdminNav';
import BillingTab from '../../studio/tabs/BillingTab';
import AccountantTab from '../../studio/tabs/AccountantTab';
import InventoryTab from '../../studio/tabs/InventoryTab';
import SupplierBills, { Suppliers } from '../../studio/components/SupplierBills';
import ConsentReviewTab from '../../studio/tabs/ConsentReviewTab';
import StudioSettingsTab from '../../studio/tabs/StudioSettingsTab';
import StaffTab from '../../studio/tabs/StaffTab';
import AppointmentsTab from '../../studio/tabs/AppointmentsTab';
import InboxTab from '../../studio/tabs/InboxTab';
import FollowUpsTab from '../../studio/tabs/FollowUpsTab';
import AdsTab from '../../studio/tabs/AdsTab';
import PromotionsTab from '../../studio/tabs/PromotionsTab';
import SearchTab from '../../studio/tabs/SearchTab';
import ClientsTab from '../../studio/tabs/ClientsTab';
import OldRecordsTab from '../../studio/tabs/OldRecordsTab';
import MorningSummary from '../../studio/components/MorningSummary';
import BusinessOverview from '../../studio/components/BusinessOverview';
import { SectionTabs } from '../../studio/components/ui';
import { useAdminTheme } from '../../studio/theme';
import '../../studio/theme-light.css';

// What each role sees. The server enforces the same rules; this only keeps the menu relevant.
const ROLE_TAB_KEYS = {
  admin: ['dashboard', 'inbox', 'appointments', 'billing', 'clients', 'consent-forms', 'follow-ups', 'inventory', 'supplier-bills', 'accountant', 'staff', 'promotions', 'ads', 'search', 'old-records', 'settings'],
  manager: ['inbox', 'appointments', 'billing', 'clients', 'consent-forms', 'follow-ups', 'inventory', 'supplier-bills', 'staff', 'old-records'],
  front_desk: ['inbox', 'appointments', 'billing', 'clients', 'consent-forms', 'follow-ups', 'inventory'],
  artist: ['appointments', 'consent-forms', 'inventory'],
};
const tabsForRole = (role) => ROLE_TAB_KEYS[role] || ['consent-forms'];

const DESKTOP = '(min-width: 1024px)';
const PIN_KEY = 'ia.admin.drawerPinned';
const readPinned = () => { try { return localStorage.getItem(PIN_KEY) !== 'false'; } catch { return true; } };

/** Desktop: drawer pinned open unless hidden (remembered). Smaller screens: closed until the menu button. */
function useDrawer() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  const [open, setOpenState] = useState(() => window.matchMedia(DESKTOP).matches && readPinned());
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const change = () => { setIsDesktop(mq.matches); setOpenState(mq.matches && readPinned()); };
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  const setOpen = (v) => {
    setOpenState(v);
    if (isDesktop) { try { localStorage.setItem(PIN_KEY, String(v)); } catch { /* private mode */ } }
  };
  return { open, setOpen, isDesktop };
}

/** Supplier bills and the suppliers list, as two sections like the other pages. */
function SupplierBillsPage() {
  const [section, setSection] = React.useState('bills');
  return (
    <div className="space-y-4">
      <SectionTabs label="Supplier sections" value={section} onChange={setSection} items={[['bills', 'Bills'], ['suppliers', 'Suppliers']]} />
      {section === 'bills' ? <SupplierBills /> : <Suppliers />}
    </div>
  );
}

const AdminPage = () => {
  const drawer = useDrawer();
  const theme = useAdminTheme();
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const navigate = useNavigate();
  
  // Only allow tabs for the user's role
  const allowedTabs = tabsForRole(userData?.role);

  // (1) Always at top level — runs after allowedTabs is calculated
  useEffect(() => {
    // Wait for the user's role; before it loads, every role looks unknown and the page would jump to Forms.
    if (!userData) return;
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
    // eslint-disable-next-line
  }, [userData, allowedTabs, activeTab]);

  useEffect(() => {
    const userData = getUserData();
    if (!userData) {
      navigate('/login');
      return;
    }
    setUserData(userData);
    setLoading(false);
  }, [navigate]);

  const handleLogout = () => {
    clearAuthData();
    navigate('/login');
  };

  if (loading) {
    return (
      <>
        <SEO 
          title="Admin Dashboard - Ink Atelier"
          description="Admin dashboard for Ink Atelier. Business analytics and metrics overview."
          keywords="admin dashboard, analytics, glassmorphism, ink atelier admin, tattoo studio management"
          image="/assets/images/logo.jpg"
          url="https://inkatelier.in/admin"
          type="website"
        />
        <div className="min-h-screen bg-black bg-opacity-80 flex items-center justify-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white"></div>
        </div>
      </>
    );
  }

  return (
    <>
      <SEO 
        title="Admin Dashboard - Ink Atelier"
        description={`Business overview for ${userData?.name || 'Admin'}`}
        keywords="admin dashboard, analytics, glassmorphism, ink atelier admin, tattoo studio management"
        image="/assets/images/logo.jpg"
        url="https://inkatelier.in/admin"
        type="website"
      />
      <div data-admin-theme={theme.effective} className={`min-h-screen pb-10 ${theme.effective === 'dark' ? 'bg-gradient-to-br from-black via-gray-900 to-white' : ''}`}>
        <AdminNav onLogout={handleLogout} activeTab={activeTab} onTabChange={setActiveTab} allowedTabs={allowedTabs} userName={userData?.name}
          open={drawer.open} setOpen={drawer.setOpen} isDesktop={drawer.isDesktop} compact={activeTab === 'settings'} />
        <div className={`transition-[padding] duration-200 ${drawer.isDesktop && drawer.open ? (activeTab === 'settings' ? 'pl-16' : 'pl-64') : ''}`}>
        <div className="pt-20 max-w-7xl mx-auto px-2 sm:px-6">
          {activeTab === 'dashboard' && allowedTabs.includes('dashboard') && <><MorningSummary /><BusinessOverview /></>}
          {activeTab === 'clients' && allowedTabs.includes('clients') && <ClientsTab role={userData?.role} />}
          {activeTab === 'old-records' && allowedTabs.includes('old-records') && <OldRecordsTab role={userData?.role} />}
          {activeTab === 'inbox' && allowedTabs.includes('inbox') && <InboxTab />}
          {activeTab === 'appointments' && allowedTabs.includes('appointments') && <AppointmentsTab role={userData?.role} />}
          {activeTab === 'billing' && allowedTabs.includes('billing') && <BillingTab role={userData?.role} />}
          {activeTab === 'inventory' && allowedTabs.includes('inventory') && <InventoryTab role={userData?.role} />}
          {activeTab === 'accountant' && allowedTabs.includes('accountant') && <AccountantTab />}
          {activeTab === 'supplier-bills' && allowedTabs.includes('supplier-bills') && <SupplierBillsPage />}
          {activeTab === 'follow-ups' && allowedTabs.includes('follow-ups') && <FollowUpsTab role={userData?.role} />}
          {activeTab === 'promotions' && allowedTabs.includes('promotions') && <PromotionsTab />}
          {activeTab === 'ads' && allowedTabs.includes('ads') && <AdsTab />}
          {activeTab === 'search' && allowedTabs.includes('search') && <SearchTab />}
          {activeTab === 'consent-forms' && allowedTabs.includes('consent-forms') && <ConsentReviewTab role={userData?.role} />}
          {activeTab === 'staff' && allowedTabs.includes('staff') && <StaffTab role={userData?.role} />}
          {activeTab === 'settings' && allowedTabs.includes('settings') && <StudioSettingsTab />}
        </div>
        </div>
      </div>
    </>
  );
};

export default AdminPage; 