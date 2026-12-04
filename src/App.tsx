import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { OtaUpdateModal } from './components/OtaUpdateModal';
import { PullToRefresh } from './components/PullToRefresh';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersPage } from './pages/CustomersPage';
import { MeterInputPage } from './pages/MeterInputPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { DepositsPage } from './pages/DepositsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CustomerPortalPage } from './pages/CustomerPortalPage';
import { canExportReports, canVerifyDeposit } from './utils/permissions';

function AppRoutes() {
  const { loading, session } = useApp();

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-brand-bg p-6">
        <img src="/logo.svg" alt="Logo" className="mb-3 h-16 w-16 animate-pulse" />
        <p className="text-sm font-bold text-emerald-900">Memuat PAM Air Satelit Baitul Hikmah...</p>
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  if (session.role === 'pelanggan') {
    return (
      <AppShell>
        <Routes>
          <Route path="/portal" element={<CustomerPortalPage />} />
          <Route path="*" element={<Navigate to="/portal" replace />} />
        </Routes>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/meter" element={<MeterInputPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route
          path="/deposits"
          element={
            canVerifyDeposit(session.role) ? <DepositsPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/reports"
          element={
            canExportReports(session.role) ? <ReportsPage /> : <Navigate to="/" replace />
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <PullToRefresh>
          <AppRoutes />
        </PullToRefresh>
        <OtaUpdateModal />
      </AppProvider>
    </BrowserRouter>
  );
}
