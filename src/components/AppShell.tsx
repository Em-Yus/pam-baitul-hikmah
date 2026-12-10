import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CloudOff,
  Droplets,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  QrCode,
  ReceiptText,
  Settings,
  Users,
  Wifi,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ROLE_BADGE_CLASSES,
  ROLE_LABELS,
  canExportReports,
  canManageSettings,
  canVerifyDeposit,
} from '../utils/permissions';
import { ModalDialog } from './ModalDialog';
import { StaffCardModal } from './StaffCardModal';
import { CustomerCardModal } from './CustomerCardModal';
import { formatDateTimeId } from '../utils/format';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    mode,
    isOnline,
    hasPendingSync,
    session,
    settings,
    staffUsers,
    customers,
    bills,
    myNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    enablePushNotifications,
    pushEnabled,
    logout,
  } = useApp();

  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [myCardOpen, setMyCardOpen] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);

  const handleEnablePush = async () => {
    setEnablingPush(true);
    setPushFeedback(null);
    try {
      const res = await enablePushNotifications();
      setPushFeedback(res);
    } finally {
      setEnablingPush(false);
    }
  };

  if (!session) return <>{children}</>;

  const isCustomer = session.role === 'pelanggan';
  const currentStaff = !isCustomer ? staffUsers.find((u) => u.uid === session.uid) || null : null;
  const currentCustomer = isCustomer
    ? customers.find((c) => c.customerCode === session.customerCode) || null
    : null;

  const navItems: NavItem[] = isCustomer
    ? [{ to: '/portal', label: 'Tagihan & Kartu Saya', shortLabel: 'Tagihan', icon: ReceiptText }]
    : [
        { to: '/', label: 'Dashboard', shortLabel: 'Beranda', icon: LayoutDashboard },
        { to: '/customers', label: 'Pelanggan', shortLabel: 'Pelanggan', icon: Users },
        ...(canVerifyDeposit(session.role)
          ? [{ to: '/deposits', label: 'Verifikasi Setoran', shortLabel: 'Setoran', icon: CheckCheck }]
          : []),
        ...(canExportReports(session.role)
          ? [{ to: '/reports', label: 'Laporan Excel', shortLabel: 'Laporan', icon: FileSpreadsheet }]
          : []),
        {
          to: '/settings',
          label: canManageSettings(session.role) ? 'Pengaturan & User' : 'Printer & Akun',
          shortLabel: 'Atur',
          icon: Settings,
        },
      ];

  const mobileBottomItems = navItems.slice(0, 5);
  const mobileGridClass =
    mobileBottomItems.length === 3
      ? 'grid-cols-3'
      : mobileBottomItems.length === 4
        ? 'grid-cols-4'
        : 'grid-cols-5';

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Desktop Sidebar — Surface bersih #FFFFFF dengan border halus 1px */}
      {!isCustomer && (
        <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-[var(--border-subtle)] bg-surface lg:flex">
          <div className="flex items-center gap-[var(--space-sm)] border-b border-[var(--border-subtle)] px-[var(--space-lg)] py-[var(--space-md)]">
            <img
              src="/logo.svg"
              alt="Logo PAM Baitul Hikmah"
              className="h-[42px] w-[42px] shrink-0 rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-accent-soft p-[4px]"
            />
            <div className="min-w-0">
              <p className="phi-overline truncate text-accent">{settings.orgName}</p>
              <p className="truncate text-[13px] leading-[21px] font-bold text-ink">
                {settings.subOrgName}
              </p>
            </div>
          </div>

          <nav aria-label="Menu utama" className="flex-1 space-y-[var(--space-xs)] overflow-y-auto p-[var(--space-md)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex min-h-[42px] items-center gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold transition ${
                      isActive
                        ? 'bg-accent text-accent-contrast shadow-xs'
                        : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="space-y-[var(--space-sm)] border-t border-[var(--border-subtle)] p-[var(--space-md)]">
            <button
              type="button"
              onClick={() => setMyCardOpen(true)}
              className="btn-phi-gold w-full"
            >
              <QrCode className="h-4 w-4" />
              Kartu QR Login Saya
            </button>
            <div className="flex items-center justify-between gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-canvas px-[var(--space-sm)] py-[var(--space-sm)]">
              <div className="min-w-0">
                <p className="truncate text-[13px] leading-[18px] font-bold text-ink">
                  {session.name}
                </p>
                <span
                  className={`phi-overline mt-[4px] inline-block rounded-[var(--phi-radius-sm)] border px-[6px] py-[2px] ${ROLE_BADGE_CLASSES[session.role]}`}
                >
                  {ROLE_LABELS[session.role]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="Keluar"
                aria-label="Keluar dari akun"
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[var(--phi-radius-md)] text-ink-secondary transition hover:bg-red-50 hover:text-red-700"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className={!isCustomer ? 'lg:pl-[260px]' : ''}>
        {/* Sticky Top Header */}
        <header className="no-print sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-surface/95 backdrop-blur">
          <div className="phi-container flex items-center justify-between gap-[var(--space-sm)] py-[var(--space-sm)]">
            <div className="flex min-w-0 items-center gap-[var(--space-sm)]">
              <img
                src="/logo.svg"
                alt="Logo"
                className={`h-[42px] w-[42px] shrink-0 rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-accent-soft p-[4px] ${
                  !isCustomer ? 'lg:hidden' : ''
                }`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-[var(--space-xs)]">
                  <p className="truncate text-[16px] leading-[21px] font-bold text-ink">
                    {isCustomer ? settings.subOrgName : settings.orgName}
                  </p>
                  {mode === 'demo' && (
                    <span className="phi-overline shrink-0 rounded-full border border-gold-border bg-gold-bg px-[10px] py-[2px] text-gold-strong">
                      Mode Demo
                    </span>
                  )}
                </div>
                <div className="mt-[2px] flex flex-wrap items-center gap-[var(--space-xs)] text-[13px] leading-[18px]">
                  <span
                    className={`inline-flex items-center gap-[4px] font-medium ${
                      isOnline ? 'text-accent' : 'text-gold-strong'
                    }`}
                  >
                    {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                    {isOnline
                      ? hasPendingSync
                        ? 'Menyinkronkan...'
                        : 'Online • Realtime'
                      : 'Offline • Tersimpan di HP'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-[var(--space-xs)]">
              <button
                type="button"
                onClick={() => setMyCardOpen(true)}
                title="Lihat Kartu QR Saya"
                className="btn-phi-gold !min-h-[42px] !px-[10px] sm:!px-[16px]"
              >
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">Kartu QR</span>
              </button>

              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Buka notifikasi"
                className="relative inline-flex h-[42px] w-[42px] items-center justify-center rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-subtle text-ink transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="phi-overline absolute -top-[4px] -right-[4px] flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-gold px-[4px] text-white shadow-xs">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Keluar"
                title="Keluar"
                className={`inline-flex h-[42px] w-[42px] items-center justify-center rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-surface text-ink-secondary transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 ${
                  !isCustomer ? 'lg:hidden' : ''
                }`}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile Extra Nav Bar (hanya muncul jika menu > 5) */}
          {!isCustomer && navItems.length > 5 && (
            <div className="flex items-center gap-[var(--space-xs)] overflow-x-auto border-t border-[var(--border-subtle)] bg-canvas px-[var(--space-md)] py-[var(--space-xs)] lg:hidden">
              {navItems.slice(5).map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={`btn-phi-chip shrink-0 ${
                      active
                        ? 'bg-accent text-accent-contrast'
                        : 'border border-[var(--border-subtle)] bg-surface text-ink-secondary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
          )}
        </header>

        {/* Page Content — max-width 1100px, ruang negatif lega */}
        <main className="phi-container pt-[var(--space-lg)] pb-floating-nav">{children}</main>
      </div>

      {/* Mobile Floating Pill Bottom Navbar — DESAIN.md Section 6.2 (68px tinggi, 16px margin bawah, 9999px pill) */}
      {!isCustomer && (
        <nav aria-label="Navigasi bawah" className="no-print floating-pill-nav lg:hidden">
          <div className={`grid h-full ${mobileGridClass} items-center gap-[4px]`}>
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex h-[54px] flex-col items-center justify-center gap-[4px] rounded-full transition ${
                      isActive
                        ? 'bg-accent-soft text-accent'
                        : 'text-ink-muted hover:text-ink'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`h-[18px] w-[18px] ${isActive ? 'stroke-[2.4]' : ''}`} />
                      <span className="truncate text-[10px] leading-[12px] font-semibold tracking-[0.02em]">
                        {item.shortLabel}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}

      {/* Dialog Notifikasi */}
      <ModalDialog
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifikasi"
        subtitle="Pemberitahuan tagihan baru & pembayaran masuk secara realtime"
      >
        <div className="space-y-[var(--space-md)]">
          <div className="surface-subtle flex flex-wrap items-center justify-between gap-[var(--space-sm)] p-[var(--space-md)]">
            <div className="flex items-center gap-[var(--space-sm)] text-[13px] text-ink">
              <Droplets className="h-4 w-4 shrink-0 text-accent" />
              <span>
                {pushEnabled
                  ? 'Notifikasi Push aktif di perangkat ini.'
                  : 'Aktifkan Push Notification agar menerima pengingat otomatis.'}
              </span>
            </div>
            <div className="flex flex-wrap gap-[var(--space-xs)]">
              {!pushEnabled && (
                <button
                  type="button"
                  disabled={enablingPush}
                  onClick={() => void handleEnablePush()}
                  className="btn-phi-primary !min-h-[36px] !py-[6px]"
                >
                  {enablingPush ? 'Mengaktifkan...' : 'Aktifkan Push'}
                </button>
              )}
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="btn-phi-secondary !min-h-[36px] !py-[6px]"
                >
                  Tandai Semua Dibaca
                </button>
              )}
            </div>
          </div>

          {pushFeedback && (
            <div
              role="status"
              className={`rounded-[var(--phi-radius-md)] border p-[var(--space-md)] text-[13px] font-medium ${
                pushFeedback.ok
                  ? 'border-accent-border bg-accent-soft text-ink'
                  : 'border-gold-border bg-gold-bg text-gold-strong'
              }`}
            >
              {pushFeedback.message}
            </div>
          )}

          {myNotifications.length === 0 ? (
            <p className="phi-meta py-[var(--space-xl)] text-center">Belum ada notifikasi.</p>
          ) : (
            <ul className="space-y-[var(--space-sm)]">
              {myNotifications.map((n) => (
                <li
                  key={n.notifId}
                  onClick={() => !n.read && void markNotificationRead(n.notifId)}
                  className={`cursor-pointer rounded-[var(--phi-radius-md)] border p-[var(--space-md)] transition ${
                    n.read
                      ? 'border-[var(--border-subtle)] bg-surface'
                      : 'border-gold-border bg-gold-bg'
                  }`}
                >
                  <div className="flex items-start justify-between gap-[var(--space-sm)]">
                    <p className="text-[16px] leading-[21px] font-semibold text-ink">{n.title}</p>
                    {!n.read && (
                      <span className="mt-[4px] h-[10px] w-[10px] shrink-0 rounded-full bg-gold" />
                    )}
                  </div>
                  <p className="phi-meta mt-[var(--space-xs)]">{n.body}</p>
                  <p className="mt-[var(--space-xs)] text-[11px] text-ink-muted">
                    {formatDateTimeId(n.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </ModalDialog>

      {/* Kartu QR Pribadi */}
      {!isCustomer ? (
        <StaffCardModal
          open={myCardOpen}
          onClose={() => setMyCardOpen(false)}
          staff={currentStaff}
          settings={settings}
        />
      ) : (
        <CustomerCardModal
          open={myCardOpen}
          onClose={() => setMyCardOpen(false)}
          customer={currentCustomer}
          bills={bills}
          settings={settings}
        />
      )}
    </div>
  );
}
