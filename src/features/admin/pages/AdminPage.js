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
import InstagramTab from '../../studio/tabs/InstagramTab';
import PromotionsTab from '../../studio/tabs/PromotionsTab';
import SearchTab from '../../studio/tabs/SearchTab';
import ClientsTab from '../../studio/tabs/ClientsTab';
import OldRecordsTab from '../../studio/tabs/OldRecordsTab';
import MorningSummary from '../../studio/components/MorningSummary';
import BusinessOverview from '../../studio/components/BusinessOverview';
import { SectionTabs } from '../../studio/components/ui';
import { useAdminTheme } from '../../studio/theme';
import '../../studio/theme-light.css';
import '../../studio/admin-type.css';
import '../../studio/glass.css';

// What each role sees. The server enforces the same rules; this only keeps the menu relevant.
const ROLE_TAB_KEYS = {
  admin: ['dashboard', 'inbox', 'appointments', 'billing', 'clients', 'consent-forms', 'follow-ups', 'inventory', 'supplier-bills', 'accountant', 'staff', 'promotions', 'ads', 'instagram', 'search', 'old-records', 'settings'],
  manager: ['inbox', 'appointments', 'billing', 'clients', 'consent-forms', 'follow-ups', 'inventory', 'supplier-bills', 'staff', 'instagram', 'old-records'],
  front_desk: ['inbox', 'appointments', 'billing', 'clients', 'consent-forms', 'follow-ups', 'inventory'],
  artist: ['appointments', 'consent-forms', 'inventory'],
};
const tabsForRole = (role) => ROLE_TAB_KEYS[role] || ['consent-forms'];

const DESKTOP = '(min-width: 1024px)';

/**
 * Desktop: the menu stays as a slim rail of icons beside the page; the menu button opens it in full, and choosing
 * a page folds it back to the rail. Smaller screens: hidden until the menu button, and closed after choosing.
 */
function useDrawer() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(true); // full on arrival, until a page is chosen
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const change = () => { setIsDesktop(mq.matches); setMobileOpen(false); };
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  return {
    isDesktop,
    open: isDesktop ? true : mobileOpen,
    menuOpen: isDesktop ? expanded : mobileOpen,
    setOpen: (v) => (isDesktop ? setExpanded(v) : setMobileOpen(v)),
    slim: isDesktop && !expanded,
    chosen: () => (isDesktop ? setExpanded(false) : setMobileOpen(false)),
  };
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
      <div data-admin-theme={theme.effective} data-admin-palette={theme.palette} className="ia-backdrop min-h-screen pb-10">
        <AdminNav onLogout={handleLogout} activeTab={activeTab} onTabChange={setActiveTab} allowedTabs={allowedTabs} userName={userData?.name} userRole={userData?.role}
          open={drawer.open} menuOpen={drawer.menuOpen} setOpen={drawer.setOpen} isDesktop={drawer.isDesktop} compact={drawer.slim} onChosen={drawer.chosen} />
        <div className={`transition-[padding] duration-300 ${drawer.isDesktop ? (drawer.slim ? 'pl-[92px]' : 'pl-[284px]') : ''}`}>
        <div className="pt-[88px] max-w-7xl mx-auto px-2 sm:px-6">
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
          {activeTab === 'instagram' && allowedTabs.includes('instagram') && <InstagramTab role={userData?.role} />}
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