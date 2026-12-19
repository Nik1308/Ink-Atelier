import React from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Public pages
import HomePage from './features/public/pages/HomePage';
import FormsPage from './features/public/pages/FormsPage';
import TattooConsentFormPage from './features/public/pages/TattooConsentFormPage';
import PiercingConsentFormPage from './features/public/pages/PiercingConsentFormPage';
import PrivacyPage from './features/public/pages/PrivacyPage';

// Admin pages
import LoginPage from './features/admin/pages/LoginPage';
import AdminPage from './features/admin/pages/AdminPage';
import CsvUploadPage from './features/admin/pages/CsvUploadPage';

// Studio tablet and home consent links
import KioskPage from './features/studio/pages/KioskPage';
import ConsentLinkPage from './features/studio/pages/ConsentLinkPage';
import ChatWidget from './features/studio/chat/ChatWidget';

// The chat assistant appears on public pages only, not in the admin, the studio tablet or consent forms.
const NO_CHAT = [/^\/admin/, /^\/login/, /^\/csv-upload/, /^\/kiosk/, /^\/consent\//, /-consent$/];
function PublicChat() {
  const { pathname } = useLocation();
  return NO_CHAT.some((r) => r.test(pathname)) ? null : <ChatWidget />;
}

const queryClient = new QueryClient();

function AppContent() {
  return (
    <div className="min-h-screen text-black">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/forms" element={<FormsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/tattoo-consent" element={<TattooConsentFormPage />} />
        <Route path="/piercing-consent" element={<PiercingConsentFormPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/csv-upload" element={<CsvUploadPage />} />
        <Route path="/kiosk" element={<KioskPage />} />
        <Route path="/consent/:token" element={<ConsentLinkPage />} />
      </Routes>
      <PublicChat />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AppContent />
      </Router>
    </QueryClientProvider>
  );
}
