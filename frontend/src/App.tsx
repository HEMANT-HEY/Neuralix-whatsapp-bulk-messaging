import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardLayout } from './components/DashboardLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { WhatsAppIntegrationPage } from './pages/WhatsAppIntegrationPage';
import { ContactsPage } from './pages/ContactsPage';
import { ImportContactsPage } from './pages/ImportContactsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { CreateCampaignPage } from './pages/CreateCampaignPage';
import { CampaignListPage } from './pages/CampaignListPage';
import { CampaignDetailsPage } from './pages/CampaignDetailsPage';
import { LiveMessagesPage } from './pages/LiveMessagesPage';
import { CostCalculatorPage } from './pages/CostCalculatorPage';
import { WalletPage } from './pages/WalletPage';
import { BillingInvoicesPage } from './pages/BillingInvoicesPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { PricingSettingsPage } from './pages/PricingSettingsPage';
import { AdminSettingsPage } from './pages/AdminSettingsPage';
import { ClientsPage } from './pages/ClientsPage';

function AppRoutes() {
  const { admin, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F8FF] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-xl blue-gradient-bg animate-pulse" />
          <p className="text-xs font-semibold text-slate-500">Loading Neuralix.ai...</p>
        </div>
      </div>
    );
  }

  if (!admin || admin.mustChangePassword) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <DashboardLayout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/clients" element={<ClientsPage />} />
        <Route path="/whatsapp" element={<WhatsAppIntegrationPage />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/contacts/import" element={<ImportContactsPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/campaigns/new" element={<CreateCampaignPage />} />
        <Route path="/campaigns" element={<CampaignListPage />} />
        <Route path="/campaigns/:id" element={<CampaignDetailsPage />} />
        <Route path="/reports/messages" element={<LiveMessagesPage />} />
        <Route path="/calculator" element={<CostCalculatorPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/billing" element={<BillingInvoicesPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/settings/pricing" element={<PricingSettingsPage />} />
        <Route path="/settings/admin" element={<AdminSettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

