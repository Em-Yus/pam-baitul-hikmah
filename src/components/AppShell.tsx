import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CloudOff,
  Download,
  Droplets,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  LogOut,
  QrCode,
  ReceiptText,
  Settings,
  Users,
  Wallet,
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
import { applyOtaUpdateNow, checkAndDownloadOtaUpdate } from '../services/otaService';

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
  const [otaUpdate, setOtaUpdate] = useState<{ bundleId: string; version: string } | null>(null);

  // Cek pembaruan OTA secara otomatis di latar belakang pada APK Android saat online
  useEffect(() => {
    if (!isOnline) return;
    const timer = setTimeout(() => {
      void checkAndDownloadOtaUpdate().then((res) => {
        if (res.status === 'ready' && res.bundleId && res.version) {
          setOtaUpdate({ bundleId: res.bundleId, version: res.version });
        }
      });
    }, 2500);
    return () => clearTimeout(timer);
  }, [isOnline]);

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
        { to: '/meter', label: 'Input Kibik', shortLabel: 'Meteran', icon: Gauge },
        { to: '/payments', label: 'Pembayaran', shortLabel: 'Bayar', icon: Wallet },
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

  // Ambil max 5 item utama untuk bottom nav mobile agar tombol tetap lega
  const mobileBottomItems = navItems.slice(0, 5);

  return (
    <div className="min-h-dvh bg-brand-bg text-slate-800">
      {/* Desktop Sidebar */}
      {!isCustomer && (
        <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-emerald-200/80 bg-white shadow-sm lg:flex">
          <div className="flex items-center gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-4 text-white">
            <img src="/logo.svg" alt="Logo PAM Baitul Hikmah" className="h-10 w-10 rounded-xl bg-white/10 p-0.5 shadow" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-wider text-amber-200">
                {settings.orgName}
              </p>
              <p className="truncate text-sm font-extrabold">{settings.subOrgName}</p>
            </div>
          </div>

          <nav aria-label="Menu utama" className="flex-1 space-y-1 overflow-y-auto p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                        : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-900'
                    }`
                  }
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-emerald-100 p-3">
            <button
              type="button"
              onClick={() => setMyCardOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
            >
              <QrCode className="h-4 w-4" />
              Kartu QR Login Saya
            </button>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50/80 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-emerald-950">{session.name}</p>
                <span
                  className={`mt-0.5 inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${ROLE_BADGE_CLASSES[session.role]}`}
                >
                  {ROLE_LABELS[session.role]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="Keluar"
                aria-label="Keluar dari akun"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className={!isCustomer ? 'lg:pl-64' : ''}>
        {/* Top Sticky Header */}
        <header className="no-print sticky top-0 z-20 border-b border-emerald-200/80 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/logo.svg"
                alt="Logo"
                className={`h-9 w-9 shrink-0 rounded-xl shadow-sm ${!isCustomer ? 'lg:hidden' : ''}`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-extrabold text-emerald-950">
                    {isCustomer ? settings.subOrgName : settings.orgName}
                  </p>
                  {mode === 'demo' && (
                    <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Mode Demo
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      isOnline ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isOnline ? <Wifi className="h-3 w-3" /> : <CloudOff className="h-3 w-3" />}
                    {isOnline
                      ? hasPendingSync
                        ? 'Menyinkronkan...'
                        : 'Online • Realtime'
                      : 'Offline • Tersimpan di HP'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMyCardOpen(true)}
                title="Lihat Kartu QR Saya"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
              >
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">Kartu QR</span>
              </button>

              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Buka notifikasi"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 transition hover:bg-emerald-100"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-white shadow">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Keluar"
                title="Keluar"
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 ${
                  !isCustomer ? 'lg:hidden' : ''
                }`}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile Quick Extra Nav Bar untuk Bendahara/Admin jika menu > 5 */}
          {!isCustomer && navItems.length > 5 && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-t border-emerald-100 bg-emerald-50/50 px-4 py-1.5 lg:hidden">
              {navItems.slice(5).map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'border border-emerald-200 bg-white text-emerald-900'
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

        {/* Banner Update OTA Tersedia (Khusus Android APK) */}
        {otaUpdate && (
          <div className="no-print mx-auto mt-3 max-w-6xl px-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50 px-4 py-3 text-xs shadow-xs">
              <div className="flex items-center gap-2 text-emerald-950">
                <Download className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  <strong>Pembaruan aplikasi ({otaUpdate.version}) siap!</strong> Tidak perlu
                  unduh APK ulang.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void applyOtaUpdateNow(otaUpdate.bundleId)}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 font-extrabold text-white shadow-xs hover:bg-emerald-700"
              >
                Terapkan Sekarang
              </button>
            </div>
          </div>
        )}

        {/* Page Content */}
        <main className="mx-auto max-w-6xl px-4 pt-5 pb-24 lg:pb-10">{children}</main>
      </div>

      {/* Mobile Bottom Navigation (Android/PWA Field Ergonomics) */}
      {!isCustomer && (
        <nav
          aria-label="Navigasi bawah"
          className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-emerald-200 bg-white/95 shadow-[0_-4px_16px_rgba(4,120,87,0.06)] backdrop-blur lg:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1.5">
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                      isActive ? 'text-emerald-700' : 'text-slate-500 hover:text-emerald-700'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                          isActive ? 'bg-emerald-100 text-emerald-700' : ''
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="truncate">{item.shortLabel}</span>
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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <div className="flex items-center gap-2 text-xs text-emerald-950">
              <Droplets className="h-4 w-4 text-emerald-600" />
              <span>
                {pushEnabled
                  ? 'Notifikasi Push aktif di perangkat ini.'
                  : 'Aktifkan Push Notification agar menerima pengingat otomatis.'}
              </span>
            </div>
            <div className="flex gap-2">
              {!pushEnabled && (
                <button
                  type="button"
                  onClick={() => void enablePushNotifications()}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Aktifkan Push
                </button>
              )}
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                >
                  Tandai Semua Dibaca
                </button>
              )}
            </div>
          </div>

          {myNotifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Belum ada notifikasi.</p>
          ) : (
            <ul className="space-y-2">
              {myNotifications.map((n) => (
                <li
                  key={n.notifId}
                  onClick={() => !n.read && void markNotificationRead(n.notifId)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    n.read
                      ? 'border-slate-200 bg-white'
                      : 'border-amber-300 bg-amber-50/60 shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-emerald-950">{n.title}</p>
                    {!n.read && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.body}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {formatDateTimeId(n.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </ModalDialog>

      {/* Kartu QR Pribadi (Kartu Pengurus untuk Staf / Kartu Pelanggan untuk Warga) */}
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
