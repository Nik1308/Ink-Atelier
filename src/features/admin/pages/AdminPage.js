import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUserData, clearAuthData } from '../../../shared/utils/auth';
import { SEO } from '../../../shared/components/ui';
import AdminNav from '../components/AdminNav';
import DashboardTab from '../tabs/DashboardTab';
import CustomersTab from '../tabs/CustomersTab';
import ConsentsTab from '../tabs/ConsentFormsTab';
import PaymentsTab from '../tabs/PaymentTab';
import BookingsTab from '../tabs/UpcomingBookingTab';
import MessagesTab from '../tabs/MessagesTab';
import LeadsTab from '../tabs/LeadsTab';
import { useLazyAdminResources } from '../hooks/useLazyAdminResources';
import BillingTab from '../../studio/tabs/BillingTab';
import InventoryTab from '../../studio/tabs/InventoryTab';
import ConsentReviewTab from '../../studio/tabs/ConsentReviewTab';
import StudioSettingsTab from '../../studio/tabs/StudioSettingsTab';
import StaffTab from '../../studio/tabs/StaffTab';
import AppointmentsTab from '../../studio/tabs/AppointmentsTab';
import InboxTab from '../../studio/tabs/InboxTab';
import FollowUpsTab from '../../studio/tabs/FollowUpsTab';
import AdsTab from '../../studio/tabs/AdsTab';
import SearchTab from '../../studio/tabs/SearchTab';
import MorningSummary from '../../studio/components/MorningSummary';
import BusinessOverview from '../../studio/components/BusinessOverview';

// What each role sees. The server enforces the same rules; this only keeps the menu relevant.
const ROLE_TAB_KEYS = {
  admin: ['dashboard', 'inbox', 'appointments', 'billing', 'consent-forms', 'inventory', 'follow-ups', 'leads', 'customers', 'consents', 'payments', 'bookings', 'messages', 'staff', 'ads', 'search', 'settings'],
  manager: ['inbox', 'appointments', 'billing', 'consent-forms', 'inventory', 'follow-ups', 'leads', 'consents', 'payments', 'messages'],
  front_desk: ['inbox', 'appointments', 'billing', 'consent-forms', 'inventory', 'follow-ups', 'leads', 'consents', 'messages'],
  artist: ['appointments', 'consent-forms', 'inventory'],
};
const tabsForRole = (role) => ROLE_TAB_KEYS[role] || ['consent-forms'];

const AdminPage = () => {
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const navigate = useNavigate();
  
  // Lazy load resources based on active tab
  // Only fetch data for the current tab
  useLazyAdminResources({
    enableCustomers: activeTab === 'customers' || activeTab === 'messages' || activeTab === 'dashboard',
    enablePayments: activeTab === 'payments' || activeTab === 'messages' || activeTab === 'dashboard' || activeTab === 'ledger',
    enableAdvancePayments: activeTab === 'bookings' || activeTab === 'dashboard',
    enableTattooConsents: activeTab === 'consents' || activeTab === 'customers',
    enablePiercingConsents: activeTab === 'consents' || activeTab === 'customers',
    enableExpenses: activeTab === 'ledger' || activeTab === 'dashboard',
    enableLeads: activeTab === 'leads',
  });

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
      <div className="min-h-screen bg-gradient-to-br from-black via-gray-900 to-white pb-10">
        <AdminNav onLogout={handleLogout} activeTab={activeTab} onTabChange={setActiveTab} allowedTabs={allowedTabs} />
        <div className="pt-20 max-w-7xl mx-auto px-2 sm:px-6">
          {activeTab === 'dashboard' && allowedTabs.includes('dashboard') && <>
            <MorningSummary />
            <BusinessOverview />
            <details className="mt-8 text-white">
              <summary className="cursor-pointer text-sm text-white/70">Old payment and expense lists (from before the new billing)</summary>
              <div className="mt-4"><DashboardTab /></div>
            </details>
          </>}
          {activeTab === 'leads' && allowedTabs.includes('leads') && <LeadsTab />}
          {activeTab === 'customers' && allowedTabs.includes('customers') && <CustomersTab />}
          {activeTab === 'consents' && allowedTabs.includes('consents') && <ConsentsTab />}
          {activeTab === 'payments' && allowedTabs.includes('payments') && <PaymentsTab />}
          {/* {activeTab === 'ledger' && <LedgerTab />} */}
          {activeTab === 'bookings' && allowedTabs.includes('bookings') && <BookingsTab />}
          {activeTab === 'messages' && allowedTabs.includes('messages') && <MessagesTab />}
          {activeTab === 'inbox' && allowedTabs.includes('inbox') && <InboxTab />}
          {activeTab === 'appointments' && allowedTabs.includes('appointments') && <AppointmentsTab role={userData?.role} />}
          {activeTab === 'billing' && allowedTabs.includes('billing') && <BillingTab role={userData?.role} />}
          {activeTab === 'inventory' && allowedTabs.includes('inventory') && <InventoryTab role={userData?.role} />}
          {activeTab === 'follow-ups' && allowedTabs.includes('follow-ups') && <FollowUpsTab role={userData?.role} />}
          {activeTab === 'ads' && allowedTabs.includes('ads') && <AdsTab />}
          {activeTab === 'search' && allowedTabs.includes('search') && <SearchTab />}
          {activeTab === 'consent-forms' && allowedTabs.includes('consent-forms') && <ConsentReviewTab role={userData?.role} />}
          {activeTab === 'staff' && allowedTabs.includes('staff') && <StaffTab />}
          {activeTab === 'settings' && allowedTabs.includes('settings') && <StudioSettingsTab />}
        </div>
      </div>
    </>
  );
};

export default AdminPage; 