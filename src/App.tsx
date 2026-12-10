import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { OtaUpdateModal } from './components/OtaUpdateModal';
import { PullToRefresh } from './components/PullToRefresh';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersPage } from './pages/CustomersPage';
import { DepositsPage } from './pages/DepositsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CustomerPortalPage } from './pages/CustomerPortalPage';
import { canExportReports, canVerifyDeposit } from './utils/permissions';

function AppRoutes() {
  const { loading, session } = useApp();

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas p-[var(--space-lg)]">
        <img src="/logo.svg" alt="Logo" className="mb-[var(--space-md)] h-[68px] w-[68px] animate-pulse" />
        <p className="phi-meta font-semibold text-accent">Memuat PAM Air Satelit Baitul Hikmah...</p>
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
        <Route path="/meter" element={<Navigate to="/customers" replace />} />
        <Route path="/payments" element={<Navigate to="/customers" replace />} />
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
