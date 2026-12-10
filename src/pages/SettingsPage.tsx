import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bluetooth,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { BluetoothDeviceInfo, StaffRole, StaffUser } from '../types';
import {
  canManageSettings,
  canManageUsers,
  ROLE_BADGE_CLASSES,
  ROLE_LABELS,
} from '../utils/permissions';
import {
  getSavedPrinter,
  isNativeAndroid,
  listPairedBluetoothPrinters,
  printTestBluetooth58mm,
  savePreferredPrinter,
} from '../services/printerService';
import { ModalDialog } from '../components/ModalDialog';
import { StaffCardModal } from '../components/StaffCardModal';
import {
  applyOtaUpdateNow,
  checkAndDownloadOtaUpdate,
  getCurrentOtaInfo,
  type CurrentAppVersionInfo,
  type OtaCheckResult,
} from '../services/otaService';

export function SettingsPage() {
  const {
    mode,
    session,
    settings,
    staffUsers,
    updateSettings,
    createStaffUser,
    updateStaffUser,
    deleteStaffUser,
    resetStaffPassword,
    toggleStaffActive,
    regenerateStaffQrToken,
    resetDemoData,
  } = useApp();

  const [savedPrinter, setSavedPrinter] = useState<BluetoothDeviceInfo | null>(() =>
    getSavedPrinter()
  );
  const [pairedDevices, setPairedDevices] = useState<BluetoothDeviceInfo[]>([]);
  const [btLoading, setBtLoading] = useState(false);
  const [btMsg, setBtMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [otaInfo, setOtaInfo] = useState<CurrentAppVersionInfo | null>(null);
  const [otaChecking, setOtaChecking] = useState(false);
  const [otaResult, setOtaResult] = useState<OtaCheckResult | null>(null);

  useEffect(() => {
    void getCurrentOtaInfo().then(setOtaInfo);
  }, []);

  const handleCheckOta = async () => {
    setOtaChecking(true);
    setOtaResult(null);
    try {
      const res = await checkAndDownloadOtaUpdate();
      setOtaResult(res);
    } finally {
      setOtaChecking(false);
    }
  };

  const [orgName, setOrgName] = useState(settings.orgName);
  const [subOrgName, setSubOrgName] = useState(settings.subOrgName);
  const [address, setAddress] = useState(settings.address);
  const [tarif, setTarif] = useState(String(settings.tarifPerKibik));
  const [adminFee, setAdminFee] = useState(String(settings.biayaAdmin));
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');

  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('penagih');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPass, setShowStaffPass] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffErr, setStaffErr] = useState('');
  const [selectedStaffCard, setSelectedStaffCard] = useState<StaffUser | null>(null);

  const [resetPassTarget, setResetPassTarget] = useState<StaffUser | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [resetPassBusy, setResetPassBusy] = useState(false);
  const [resetPassErr, setResetPassErr] = useState('');
  const [staffNotice, setStaffNotice] = useState('');

  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [editStaffName, setEditStaffName] = useState('');
  const [editStaffEmail, setEditStaffEmail] = useState('');
  const [editStaffPhone, setEditStaffPhone] = useState('');
  const [editStaffRole, setEditStaffRole] = useState<StaffRole>('penagih');
  const [editStaffBusy, setEditStaffBusy] = useState(false);
  const [editStaffErr, setEditStaffErr] = useState('');

  const [deletingStaff, setDeletingStaff] = useState<StaffUser | null>(null);
  const [deleteStaffBusy, setDeleteStaffBusy] = useState(false);
  const [deleteStaffErr, setDeleteStaffErr] = useState('');

  if (!session) return null;

  const isAdmin = canManageSettings(session.role);
  const allowUsers = canManageUsers(session.role);

  const handleScanPairedPrinters = async () => {
    setBtLoading(true);
    setBtMsg(null);
    try {
      const devices = await listPairedBluetoothPrinters();
      setPairedDevices(devices);
      if (devices.length === 0) {
        setBtMsg({
          type: 'err',
          text: 'Belum ada perangkat Bluetooth yang di-pair di HP. Pasangkan printer thermal 58mm dulu di Pengaturan Bluetooth Android (PIN biasanya 0000 atau 1234).',
        });
      }
    } catch (err) {
      setBtMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca daftar Bluetooth.',
      });
    } finally {
      setBtLoading(false);
    }
  };

  const handleSelectPrinter = (dev: BluetoothDeviceInfo) => {
    savePreferredPrinter(dev);
    setSavedPrinter(dev);
    setBtMsg({ type: 'ok', text: `Printer "${dev.name}" disimpan sebagai printer default 58mm.` });
  };

  const handleTestPrint = async () => {
    if (!savedPrinter) return;
    setBtLoading(true);
    setBtMsg(null);
    try {
      await printTestBluetooth58mm(settings, savedPrinter);
      setBtMsg({ type: 'ok', text: 'Uji cetak berhasil dikirim ke printer thermal 58mm!' });
    } catch (err) {
      setBtMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim uji cetak.',
      });
    } finally {
      setBtLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg('');
    try {
      await updateSettings({
        orgName: orgName.trim(),
        subOrgName: subOrgName.trim(),
        address: address.trim(),
        tarifPerKibik: Number(tarif) || 3000,
        biayaAdmin: Number(adminFee) || 5000,
        receiptFooter: receiptFooter.trim(),
      });
      setSettingsMsg('Pengaturan tarif & kop organisasi berhasil disimpan.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffErr('');
    setStaffNotice('');
    setSavingStaff(true);
    try {
      const created = await createStaffUser({
        name: staffName,
        email: staffEmail,
        phone: staffPhone,
        role: staffRole,
        password: staffPassword,
      });
      setAddStaffOpen(false);
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setStaffPassword('');
      setShowStaffPass(false);
      setStaffNotice(`Akun pengurus "${created.name}" berhasil dibuat dan langsung bisa login.`);
      setSelectedStaffCard(created);
    } catch (err) {
      setStaffErr(err instanceof Error ? err.message : 'Gagal menambahkan pengurus.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassTarget) return;
    setResetPassErr('');
    setStaffNotice('');
    setResetPassBusy(true);
    try {
      await resetStaffPassword(resetPassTarget.uid, newPasswordInput);
      setStaffNotice(
        `Password untuk "${resetPassTarget.name}" berhasil disimpan dan siap dipakai login.`
      );
      setResetPassTarget(null);
      setNewPasswordInput('');
      setShowResetPass(false);
    } catch (err) {
      setResetPassErr(err instanceof Error ? err.message : 'Gagal menyimpan password.');
    } finally {
      setResetPassBusy(false);
    }
  };

  const openEditStaff = (u: StaffUser) => {
    setEditingStaff(u);
    setEditStaffName(u.name);
    setEditStaffEmail(u.email);
    setEditStaffPhone(u.phone || '');
    setEditStaffRole(u.role);
    setEditStaffErr('');
  };

  const handleEditStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setEditStaffErr('');
    setStaffNotice('');
    setEditStaffBusy(true);
    try {
      const updated = await updateStaffUser({
        uid: editingStaff.uid,
        name: editStaffName,
        email: editStaffEmail,
        phone: editStaffPhone,
        role: editStaffRole,
      });
      setEditingStaff(null);
      setStaffNotice(`Data pengurus "${updated.name}" berhasil diperbarui.`);
    } catch (err) {
      setEditStaffErr(err instanceof Error ? err.message : 'Gagal memperbarui data pengurus.');
    } finally {
      setEditStaffBusy(false);
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deletingStaff) return;
    setDeleteStaffErr('');
    setStaffNotice('');
    setDeleteStaffBusy(true);
    try {
      const removedName = deletingStaff.name;
      await deleteStaffUser(deletingStaff.uid);
      setDeletingStaff(null);
      setStaffNotice(`Akun pengurus "${removedName}" telah dihapus permanen.`);
    } catch (err) {
      setDeleteStaffErr(err instanceof Error ? err.message : 'Gagal menghapus akun pengurus.');
    } finally {
      setDeleteStaffBusy(false);
    }
  };

  const handleRegenerateQr = async (uid: string) => {
    const newToken = await regenerateStaffQrToken(uid);
    if (selectedStaffCard && selectedStaffCard.uid === uid) {
      setSelectedStaffCard({ ...selectedStaffCard, qrToken: newToken });
    }
  };

  return (
    <div className="space-y-[var(--space-lg)]">
      <div>
        <h1 className="phi-h1">
          {isAdmin ? 'Pengaturan, Printer 58mm & Pengurus' : 'Pengaturan Printer Thermal 58mm'}
        </h1>
        <p className="phi-meta mt-[var(--space-2xs)]">
          Konfigurasi printer Bluetooth 58mm untuk penagihan lapangan serta pengelolaan tarif &amp;
          Kartu QR Pengurus.
        </p>
      </div>

      {/* SECTION 1: PRINTER BLUETOOTH THERMAL 58MM */}
      <section className="surface-card-padded space-y-[var(--space-md)]">
        <div className="flex flex-wrap items-start justify-between gap-[var(--space-sm)]">
          <div>
            <h2 className="phi-h2 flex items-center gap-[var(--space-xs)]">
              <Bluetooth className="h-5 w-5 text-accent" />
              Printer Thermal Bluetooth 58mm
            </h2>
            <p className="phi-meta mt-[2px]">
              Mendukung printer thermal 58mm Bluetooth Classic (VSC, Panda, Eppos, Iware, RPP02N,
              MTP-II) pada Aplikasi Android (.apk).
            </p>
          </div>
          <span
            className={`phi-overline rounded-full border px-[10px] py-[4px] ${
              isNativeAndroid()
                ? 'border-accent-border bg-accent-soft text-accent'
                : 'border-gold-border bg-gold-bg text-gold-strong'
            }`}
          >
            {isNativeAndroid() ? 'Mode APK Android Aktif' : 'Mode Browser Web'}
          </span>
        </div>

        <div className="surface-subtle p-[var(--space-md)] text-[13px]">
          <p className="phi-overline text-ink-secondary">Printer Terpilih Saat Ini</p>
          {savedPrinter ? (
            <div className="mt-[var(--space-xs)] flex flex-wrap items-center justify-between gap-[var(--space-sm)]">
              <p className="text-[16px] font-bold text-ink">
                {savedPrinter.name}{' '}
                <span className="font-mono text-[13px] font-normal text-ink-muted">
                  ({savedPrinter.address})
                </span>
              </p>
              <div className="flex gap-[var(--space-xs)]">
                <button
                  type="button"
                  disabled={btLoading}
                  onClick={() => void handleTestPrint()}
                  className="btn-phi-primary !min-h-[36px] !py-[6px]"
                >
                  <Printer className="h-4 w-4" />
                  Uji Cetak 58mm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    savePreferredPrinter(null);
                    setSavedPrinter(null);
                  }}
                  className="btn-phi-secondary !min-h-[36px] !py-[6px]"
                >
                  Lepas
                </button>
              </div>
            </div>
          ) : (
            <p className="phi-meta mt-[var(--space-2xs)]">Belum ada printer Bluetooth dipilih.</p>
          )}
        </div>

        {btMsg && (
          <div
            role="status"
            className={`flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border p-[var(--space-md)] text-[13px] ${
              btMsg.type === 'ok'
                ? 'border-accent-border bg-accent-soft text-ink'
                : 'border-gold-border bg-gold-bg text-gold-strong'
            }`}
          >
            {btMsg.type === 'ok' ? (
              <CheckCircle2 className="mt-[2px] h-4 w-4 shrink-0 text-accent" />
            ) : (
              <AlertCircle className="mt-[2px] h-4 w-4 shrink-0 text-gold" />
            )}
            <span>{btMsg.text}</span>
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={btLoading}
            onClick={() => void handleScanPairedPrinters()}
            className="btn-phi-secondary"
          >
            <RefreshCw className={`h-4 w-4 text-accent ${btLoading ? 'animate-spin' : ''}`} />
            Cari Printer Bluetooth yang Sudah Di-Pair
          </button>
        </div>

        {pairedDevices.length > 0 && (
          <ul className="divide-y divide-[var(--border-subtle)] rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)]">
            {pairedDevices.map((dev) => (
              <li
                key={dev.address}
                className="flex items-center justify-between gap-[var(--space-sm)] p-[var(--space-md)] text-[13px]"
              >
                <div>
                  <p className="font-bold text-ink">{dev.name}</p>
                  <p className="font-mono text-ink-muted">{dev.address}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectPrinter(dev)}
                  className="btn-phi-primary !min-h-[36px] !py-[6px]"
                >
                  Pilih Printer
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* SECTION 1B: UPDATE OTOMATIS APLIKASI (OTA) */}
      <section className="surface-card-padded space-y-[var(--space-md)]">
        <div className="flex flex-wrap items-start justify-between gap-[var(--space-sm)]">
          <div>
            <h2 className="phi-h2 flex items-center gap-[var(--space-xs)]">
              <Smartphone className="h-5 w-5 text-accent" />
              Versi Aplikasi &amp; Update Otomatis (OTA)
            </h2>
            <p className="phi-meta mt-[2px]">
              Pembaruan tampilan &amp; fitur diunduh langsung dari server Netlify tanpa perlu instal
              ulang file `.apk`.
            </p>
          </div>
          <span className="phi-overline rounded-full border border-accent-border bg-accent-soft px-[10px] py-[4px] text-accent">
            Versi: {otaInfo?.bundleVersion || __APP_VERSION__}
          </span>
        </div>

        {otaResult && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border p-[var(--space-md)] text-[13px] ${
              otaResult.status === 'ready'
                ? 'border-gold-border bg-gold-bg text-gold-strong'
                : otaResult.status === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-accent-border bg-accent-soft text-ink'
            }`}
          >
            <div className="flex items-start gap-[var(--space-sm)]">
              {otaResult.status === 'error' ? (
                <AlertCircle className="mt-[2px] h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="mt-[2px] h-4 w-4 shrink-0 text-accent" />
              )}
              <span>
                {otaResult.message}
                {otaResult.sizeKb ? ` (${otaResult.sizeKb} KB)` : ''}
              </span>
            </div>
            {otaResult.status === 'ready' && otaResult.bundleId && (
              <button
                type="button"
                onClick={() => void applyOtaUpdateNow(otaResult.bundleId!)}
                className="btn-phi-primary !min-h-[36px] !py-[6px]"
              >
                <Download className="h-4 w-4" />
                Mulai Ulang Sekarang
              </button>
            )}
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={otaChecking}
            onClick={() => void handleCheckOta()}
            className="btn-phi-gold"
          >
            <RefreshCw className={`h-4 w-4 ${otaChecking ? 'animate-spin' : ''}`} />
            {otaChecking ? 'Mengecek & Mengunduh Update...' : 'Cek Pembaruan OTA Sekarang'}
          </button>
        </div>
      </section>

      {/* SECTION 2: TARIF & KOP ORGANISASI (Super Admin) */}
      {isAdmin && (
        <section className="surface-card-padded">
          <h2 className="phi-h2 flex items-center gap-[var(--space-xs)]">
            <Settings2 className="h-5 w-5 text-gold" />
            Tarif Air &amp; Kop Kartu/Struk
          </h2>
          <p className="phi-meta mt-[2px] mb-[var(--space-md)]">
            Perubahan tarif berlaku untuk pencatatan tagihan bulan berikutnya (riwayat tagihan lama
            tetap aman karena memakai snapshot tarif).
          </p>

          {settingsMsg && (
            <div className="mb-[var(--space-md)] flex items-center gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft p-[var(--space-md)] text-[13px] font-semibold text-ink">
              <CheckCircle2 className="h-4 w-4 text-accent" />
              <span>{settingsMsg}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-[var(--space-md)]">
            <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
              <div>
                <label htmlFor="set-org" className="block text-[13px] font-semibold text-ink">
                  Nama Layanan (Baris 1 Kop)
                </label>
                <input
                  id="set-org"
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="phi-input mt-[var(--space-xs)]"
                />
              </div>
              <div>
                <label htmlFor="set-sub" className="block text-[13px] font-semibold text-ink">
                  Nama Musholla / Pengelola (Baris 2 Kop)
                </label>
                <input
                  id="set-sub"
                  type="text"
                  required
                  value={subOrgName}
                  onChange={(e) => setSubOrgName(e.target.value)}
                  className="phi-input mt-[var(--space-xs)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-addr" className="block text-[13px] font-semibold text-ink">
                Alamat Wilayah (Baris 3 Kop)
              </label>
              <input
                id="set-addr"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="phi-input mt-[var(--space-xs)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
              <div>
                <label htmlFor="set-tarif" className="block text-[13px] font-semibold text-ink">
                  Biaya Pakai per Kibik (Rp)
                </label>
                <input
                  id="set-tarif"
                  type="number"
                  min={0}
                  required
                  inputMode="numeric"
                  value={tarif}
                  onChange={(e) => setTarif(e.target.value)}
                  className="phi-input mt-[var(--space-xs)] font-bold tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="set-admin" className="block text-[13px] font-semibold text-ink">
                  Biaya Admin Bulanan (Rp)
                </label>
                <input
                  id="set-admin"
                  type="number"
                  min={0}
                  required
                  inputMode="numeric"
                  value={adminFee}
                  onChange={(e) => setAdminFee(e.target.value)}
                  className="phi-input mt-[var(--space-xs)] font-bold tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-footer" className="block text-[13px] font-semibold text-ink">
                Catatan Kaki Struk Pembayaran
              </label>
              <input
                id="set-footer"
                type="text"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="phi-input mt-[var(--space-xs)]"
              />
            </div>

            <button type="submit" disabled={savingSettings} className="btn-phi-primary">
              {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </form>
        </section>
      )}

      {/* SECTION 3: KELOLA PENGURUS & KARTU QR LOGIN (Super Admin) */}
      {allowUsers && (
        <section className="surface-card-padded">
          <div className="mb-[var(--space-md)] flex flex-wrap items-center justify-between gap-[var(--space-sm)]">
            <div>
              <h2 className="phi-h2 flex items-center gap-[var(--space-xs)]">
                <Users className="h-5 w-5 text-accent" />
                Kelola Pengurus &amp; Kartu QR Login
              </h2>
              <p className="phi-meta mt-[2px]">
                Cetak Kartu ID QR untuk login cepat setiap pengurus, atau cabut QR jika kartu hilang.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStaffErr('');
                setAddStaffOpen(true);
              }}
              className="btn-phi-primary"
            >
              <Plus className="h-4 w-4" />
              Tambah Pengurus
            </button>
          </div>

          <div className="space-y-[var(--space-sm)]">
            {staffNotice && (
              <div
                role="status"
                className="flex items-center gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft p-[var(--space-md)] text-[13px] font-semibold text-ink"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                <span>{staffNotice}</span>
              </div>
            )}
            {staffUsers.map((u) => (
              <div
                key={u.uid}
                className="flex flex-wrap items-center justify-between gap-[var(--space-md)] rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-canvas p-[var(--space-md)]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-[var(--space-xs)]">
                    <p className="text-[16px] font-bold text-ink">{u.name}</p>
                    <span
                      className={`phi-overline rounded-[var(--phi-radius-sm)] border px-[8px] py-[2px] ${ROLE_BADGE_CLASSES[u.role]}`}
                    >
                      {ROLE_LABELS[u.role]}
                    </span>
                    {!u.active && (
                      <span className="phi-overline rounded-[var(--phi-radius-sm)] bg-red-100 px-[8px] py-[2px] text-red-700">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <p className="phi-meta mt-[2px]">
                    {u.email} {u.phone ? `• ${u.phone}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-[var(--space-xs)]">
                  <button
                    type="button"
                    onClick={() => setSelectedStaffCard(u)}
                    className="btn-phi-gold !min-h-[36px] !px-[10px] !py-[6px]"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Kartu QR
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditStaff(u)}
                    className="btn-phi-secondary !min-h-[36px] !px-[10px] !py-[6px]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResetPassTarget(u);
                      setNewPasswordInput('');
                      setResetPassErr('');
                      setShowResetPass(false);
                    }}
                    className="btn-phi-secondary !min-h-[36px] !px-[10px] !py-[6px]"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-accent" />
                    Password
                  </button>
                  {u.uid !== session.uid && (
                    <>
                      <button
                        type="button"
                        onClick={() => void toggleStaffActive(u.uid)}
                        className="btn-phi-secondary !min-h-[36px] !px-[10px] !py-[6px]"
                      >
                        {u.active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteStaffErr('');
                          setDeletingStaff(u);
                        }}
                        aria-label={`Hapus ${u.name}`}
                        title="Hapus akun pengurus"
                        className="btn-phi-danger !min-h-[36px] !px-[10px] !py-[6px]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 4: STATUS DATABASE */}
      <section className="surface-card flex flex-wrap items-center justify-between gap-[var(--space-md)] p-[var(--space-md)] text-[13px]">
        <div className="flex items-start gap-[var(--space-sm)]">
          <ShieldCheck className="mt-[2px] h-5 w-5 shrink-0 text-accent" />
          <div>
            <p className="font-bold text-ink">
              Status Database:{' '}
              {mode === 'firebase'
                ? 'Terhubung ke Firebase Cloud Firestore (Realtime & Offline Persistence)'
                : 'Mode Demo Lokal (Browser Storage)'}
            </p>
            <p className="phi-meta mt-[2px]">
              {mode === 'firebase'
                ? 'Seluruh perubahan data di Web & Android APK tersinkron otomatis secara realtime.'
                : 'Untuk menghubungkan ke Firebase Realtime Cloud + Push Notification gratis di Netlify, ikuti panduan di README.md.'}
            </p>
          </div>
        </div>

        {mode === 'demo' && (
          <button type="button" onClick={resetDemoData} className="btn-phi-gold">
            <RotateCcw className="h-4 w-4" />
            Reset Data Demo
          </button>
        )}
      </section>

      {/* Modal Tambah Pengurus */}
      <ModalDialog
        open={addStaffOpen}
        onClose={() => setAddStaffOpen(false)}
        title="Tambah Akun Pengurus"
        subtitle="Otomatis menerbitkan Kartu ID QR Login yang dapat dicetak."
        maxWidthClass="w-[min(94vw,460px)]"
      >
        <form onSubmit={(e) => void handleCreateStaff(e)} className="space-y-[var(--space-md)]">
          {staffErr && (
            <div className="rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800">
              {staffErr}
            </div>
          )}

          <div>
            <label htmlFor="st-name" className="block text-[13px] font-semibold text-ink">
              Nama Lengkap *
            </label>
            <input
              id="st-name"
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Contoh: Bpk. Rahmat"
              className="phi-input mt-[var(--space-xs)]"
            />
          </div>

          <div>
            <label htmlFor="st-email" className="block text-[13px] font-semibold text-ink">
              Email Login *
            </label>
            <input
              id="st-email"
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="penagih2@baitulhikmah.id"
              className="phi-input mt-[var(--space-xs)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
            <div>
              <label htmlFor="st-role" className="block text-[13px] font-semibold text-ink">
                Hak Akses (Role) *
              </label>
              <select
                id="st-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                className="phi-input mt-[var(--space-xs)] font-semibold"
              >
                <option value="penagih">Penagih Bayaran</option>
                <option value="bendahara">Bendahara Musholla</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-phone" className="block text-[13px] font-semibold text-ink">
                No. HP / WA
              </label>
              <input
                id="st-phone"
                type="tel"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="phi-input mt-[var(--space-xs)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="st-pass" className="block text-[13px] font-semibold text-ink">
              Password Login *
            </label>
            <p id="st-pass-hint" className="phi-meta mt-[2px] mb-[var(--space-xs)]">
              Minimal 6 karakter. Langsung aktif untuk login Email &amp; Password sekaligus Kartu QR.
            </p>
            <div className="relative">
              <input
                id="st-pass"
                type={showStaffPass ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                aria-describedby="st-pass-hint"
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="phi-input field-input !pr-[42px]"
              />
              <button
                type="button"
                onClick={() => setShowStaffPass((v) => !v)}
                aria-label={showStaffPass ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute top-1/2 right-[6px] inline-flex h-[34px] w-[34px] -translate-y-1/2 items-center justify-center rounded-[var(--phi-radius-sm)] text-ink-secondary hover:bg-subtle"
              >
                {showStaffPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-[var(--space-sm)] pt-[var(--space-xs)]">
            <button
              type="button"
              disabled={savingStaff}
              onClick={() => setAddStaffOpen(false)}
              className="btn-phi-secondary"
            >
              Batal
            </button>
            <button type="submit" disabled={savingStaff} className="btn-phi-primary">
              {savingStaff ? 'Membuat Akun...' : 'Simpan & Buat Kartu QR'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Atur / Reset Password Pengurus */}
      <ModalDialog
        open={Boolean(resetPassTarget)}
        onClose={() => !resetPassBusy && setResetPassTarget(null)}
        title="Atur / Reset Password Pengurus"
        subtitle={
          resetPassTarget ? `${resetPassTarget.name} (${resetPassTarget.email})` : undefined
        }
        maxWidthClass="w-[min(94vw,430px)]"
      >
        {resetPassTarget && (
          <form onSubmit={(e) => void handleResetPasswordSubmit(e)} className="space-y-[var(--space-md)]">
            {resetPassErr && (
              <div
                role="alert"
                className="rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800"
              >
                {resetPassErr}
              </div>
            )}

            <div>
              <label htmlFor="reset-pass-input" className="block text-[13px] font-semibold text-ink">
                Password Baru *
              </label>
              <p id="reset-pass-hint" className="phi-meta mt-[2px] mb-[var(--space-xs)]">
                Minimal 6 karakter. Berlaku langsung untuk login Email &amp; Password.
              </p>
              <div className="relative">
                <input
                  id="reset-pass-input"
                  type={showResetPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoFocus
                  autoComplete="new-password"
                  aria-describedby="reset-pass-hint"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Masukkan password baru"
                  className="phi-input field-input !pr-[42px]"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPass((v) => !v)}
                  aria-label={showResetPass ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute top-1/2 right-[6px] inline-flex h-[34px] w-[34px] -translate-y-1/2 items-center justify-center rounded-[var(--phi-radius-sm)] text-ink-secondary hover:bg-subtle"
                >
                  {showResetPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-[var(--space-sm)]">
              <button
                type="button"
                disabled={resetPassBusy}
                onClick={() => setResetPassTarget(null)}
                className="btn-phi-secondary"
              >
                Batal
              </button>
              <button type="submit" disabled={resetPassBusy} className="btn-phi-primary">
                {resetPassBusy ? 'Menyimpan...' : 'Simpan Password'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Modal Edit Data Pengurus */}
      <ModalDialog
        open={Boolean(editingStaff)}
        onClose={() => !editStaffBusy && setEditingStaff(null)}
        title="Edit Data Pengurus"
        subtitle="Perubahan nama, email, dan hak akses langsung tersinkron ke Firebase Auth & Firestore."
        maxWidthClass="w-[min(94vw,460px)]"
      >
        {editingStaff && (
          <form onSubmit={(e) => void handleEditStaffSubmit(e)} className="space-y-[var(--space-md)]">
            {editStaffErr && (
              <div
                role="alert"
                className="rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800"
              >
                {editStaffErr}
              </div>
            )}

            <div>
              <label htmlFor="ed-st-name" className="block text-[13px] font-semibold text-ink">
                Nama Lengkap *
              </label>
              <input
                id="ed-st-name"
                type="text"
                required
                autoFocus
                value={editStaffName}
                onChange={(e) => setEditStaffName(e.target.value)}
                className="phi-input field-input mt-[var(--space-xs)]"
              />
            </div>

            <div>
              <label htmlFor="ed-st-email" className="block text-[13px] font-semibold text-ink">
                Email Login *
              </label>
              <input
                id="ed-st-email"
                type="email"
                required
                value={editStaffEmail}
                onChange={(e) => setEditStaffEmail(e.target.value)}
                className="phi-input field-input mt-[var(--space-xs)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
              <div>
                <label htmlFor="ed-st-role" className="block text-[13px] font-semibold text-ink">
                  Hak Akses (Role) *
                </label>
                <select
                  id="ed-st-role"
                  disabled={editingStaff.uid === session.uid}
                  value={editStaffRole}
                  onChange={(e) => setEditStaffRole(e.target.value as StaffRole)}
                  className="phi-input mt-[var(--space-xs)] font-semibold disabled:bg-subtle"
                >
                  <option value="penagih">Penagih Bayaran</option>
                  <option value="bendahara">Bendahara Musholla</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div>
                <label htmlFor="ed-st-phone" className="block text-[13px] font-semibold text-ink">
                  No. HP / WA
                </label>
                <input
                  id="ed-st-phone"
                  type="tel"
                  value={editStaffPhone}
                  onChange={(e) => setEditStaffPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="phi-input mt-[var(--space-xs)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-[var(--space-sm)] pt-[var(--space-xs)]">
              <button
                type="button"
                disabled={editStaffBusy}
                onClick={() => setEditingStaff(null)}
                className="btn-phi-secondary"
              >
                Batal
              </button>
              <button type="submit" disabled={editStaffBusy} className="btn-phi-primary">
                {editStaffBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Modal Konfirmasi Hapus Pengurus */}
      <ModalDialog
        open={Boolean(deletingStaff)}
        onClose={() => !deleteStaffBusy && setDeletingStaff(null)}
        title="Hapus Akun Pengurus?"
        subtitle="Akun login & Kartu QR pengurus ini akan dihapus permanen"
        maxWidthClass="w-[min(94vw,430px)]"
      >
        {deletingStaff && (
          <div className="space-y-[var(--space-md)]">
            {deleteStaffErr && (
              <div
                role="alert"
                className="rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800"
              >
                {deleteStaffErr}
              </div>
            )}

            <div className="rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px]">
              <p className="font-bold text-red-900">{deletingStaff.name}</p>
              <p className="phi-meta mt-[2px]">
                {deletingStaff.email} • {ROLE_LABELS[deletingStaff.role]}
              </p>
            </div>

            <p className="phi-meta">
              Akun akan dihapus permanen dari Firebase Authentication dan daftar pengurus sehingga
              tidak dapat login (baik lewat email maupun Scan QR). Riwayat transaksi yang pernah
              dicatat oleh pengurus ini tetap aman tersimpan di pembukuan.
            </p>

            <div className="flex justify-end gap-[var(--space-sm)]">
              <button
                type="button"
                disabled={deleteStaffBusy}
                onClick={() => void handleConfirmDeleteStaff()}
                className="inline-flex min-h-[42px] items-center gap-[var(--space-xs)] rounded-[var(--phi-radius-md)] bg-red-600 px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-55"
              >
                <Trash2 className="h-4 w-4" />
                {deleteStaffBusy ? 'Menghapus...' : 'Ya, Hapus Pengurus'}
              </button>
              <button
                type="button"
                autoFocus
                disabled={deleteStaffBusy}
                onClick={() => setDeletingStaff(null)}
                className="btn-phi-secondary"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <StaffCardModal
        open={Boolean(selectedStaffCard)}
        onClose={() => setSelectedStaffCard(null)}
        staff={selectedStaffCard}
        settings={settings}
        canResetQr={allowUsers}
        onRegenerateQr={handleRegenerateQr}
      />
    </div>
  );
}
