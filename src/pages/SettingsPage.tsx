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
import { canManageSettings, canManageUsers, ROLE_BADGE_CLASSES, ROLE_LABELS } from '../utils/permissions';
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

  // State Printer Bluetooth 58mm
  const [savedPrinter, setSavedPrinter] = useState<BluetoothDeviceInfo | null>(() =>
    getSavedPrinter()
  );
  const [pairedDevices, setPairedDevices] = useState<BluetoothDeviceInfo[]>([]);
  const [btLoading, setBtLoading] = useState(false);
  const [btMsg, setBtMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // State Update Otomatis (OTA)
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

  // State Pengaturan Tarif & Profil (Super Admin)
  const [orgName, setOrgName] = useState(settings.orgName);
  const [subOrgName, setSubOrgName] = useState(settings.subOrgName);
  const [address, setAddress] = useState(settings.address);
  const [tarif, setTarif] = useState(String(settings.tarifPerKibik));
  const [adminFee, setAdminFee] = useState(String(settings.biayaAdmin));
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');

  // State Kelola Staf & Kartu QR Pengurus (Super Admin)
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

  // State Reset / Atur Password Pengurus
  const [resetPassTarget, setResetPassTarget] = useState<StaffUser | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [resetPassBusy, setResetPassBusy] = useState(false);
  const [resetPassErr, setResetPassErr] = useState('');
  const [staffNotice, setStaffNotice] = useState('');

  // State Edit & Hapus Pengurus (CRUD lengkap)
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
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-emerald-950">
          {isAdmin ? 'Pengaturan, Printer 58mm & Pengurus' : 'Pengaturan Printer Thermal 58mm'}
        </h1>
        <p className="text-xs text-slate-600">
          Konfigurasi printer Bluetooth 58mm untuk penagihan lapangan serta pengelolaan tarif &amp;
          Kartu QR Pengurus.
        </p>
      </div>

      {/* SECTION 1: PRINTER BLUETOOTH THERMAL 58MM (Untuk semua staf termasuk Penagih) */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-emerald-950">
              <Bluetooth className="h-5 w-5 text-emerald-600" />
              Printer Thermal Bluetooth 58mm
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Mendukung printer thermal 58mm Bluetooth Classic (VSC, Panda, Eppos, Iware, RPP02N,
              MTP-II) pada Aplikasi Android (.apk).
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
              isNativeAndroid()
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {isNativeAndroid() ? 'Mode APK Android Aktif' : 'Mode Browser Web (Fallback Print 58mm)'}
          </span>
        </div>

        <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5 text-xs">
          <p className="font-semibold text-slate-600">Printer Terpilih Saat Ini:</p>
          {savedPrinter ? (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-emerald-950">
                {savedPrinter.name}{' '}
                <span className="font-mono text-xs font-normal text-slate-500">
                  ({savedPrinter.address})
                </span>
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={btLoading}
                  onClick={() => void handleTestPrint()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Uji Cetak 58mm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    savePreferredPrinter(null);
                    setSavedPrinter(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Lepas
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-slate-500">Belum ada printer Bluetooth dipilih.</p>
          )}
        </div>

        {btMsg && (
          <div
            role="status"
            className={`mt-3 flex items-start gap-2 rounded-xl border p-3 text-xs ${
              btMsg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            {btMsg.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            )}
            <span>{btMsg.text}</span>
          </div>
        )}

        <div className="mt-3">
          <button
            type="button"
            disabled={btLoading}
            onClick={() => void handleScanPairedPrinters()}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${btLoading ? 'animate-spin' : ''}`} />
            Cari Printer Bluetooth yang Sudah Di-Pair
          </button>
        </div>

        {pairedDevices.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {pairedDevices.map((dev) => (
              <li key={dev.address} className="flex items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900">{dev.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">{dev.address}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectPrinter(dev)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                >
                  Pilih Printer
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* SECTION 1B: UPDATE OTOMATIS APLIKASI (OTA SELF-HOSTED) */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-emerald-950">
              <Smartphone className="h-5 w-5 text-emerald-600" />
              Versi Aplikasi &amp; Update Otomatis (OTA)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pembaruan tampilan &amp; fitur diunduh langsung dari server Netlify tanpa perlu instal
              ulang file `.apk`.
            </p>
          </div>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">
            Versi: {otaInfo?.bundleVersion || __APP_VERSION__}
          </span>
        </div>

        {otaResult && (
          <div
            role="status"
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
              otaResult.status === 'ready'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : otaResult.status === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {otaResult.status === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                Mulai Ulang Sekarang
              </button>
            )}
          </div>
        )}

        <div className="mt-3">
          <button
            type="button"
            disabled={otaChecking}
            onClick={() => void handleCheckOta()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${otaChecking ? 'animate-spin' : ''}`} />
            {otaChecking ? 'Mengecek & Mengunduh Update...' : 'Cek Pembaruan OTA Sekarang'}
          </button>
        </div>
      </section>

      {/* SECTION 2: TARIF & KOP ORGANISASI (Super Admin) */}
      {isAdmin && (
        <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-xs">
          <h2 className="mb-1 flex items-center gap-2 text-base font-extrabold text-emerald-950">
            <Settings2 className="h-5 w-5 text-amber-600" />
            Tarif Air &amp; Kop Kartu/Struk
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Perubahan tarif berlaku untuk pencatatan tagihan bulan berikutnya (riwayat tagihan lama
            tetap aman karena memakai snapshot tarif).
          </p>

          {settingsMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>{settingsMsg}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="set-org" className="block text-xs font-bold text-slate-700">
                  Nama Layanan (Baris 1 Kop)
                </label>
                <input
                  id="set-org"
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-sub" className="block text-xs font-bold text-slate-700">
                  Nama Musholla / Pengelola (Baris 2 Kop)
                </label>
                <input
                  id="set-sub"
                  type="text"
                  required
                  value={subOrgName}
                  onChange={(e) => setSubOrgName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-addr" className="block text-xs font-bold text-slate-700">
                Alamat Wilayah (Baris 3 Kop)
              </label>
              <input
                id="set-addr"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="set-tarif" className="block text-xs font-bold text-slate-700">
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
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div>
                <label htmlFor="set-admin" className="block text-xs font-bold text-slate-700">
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
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-footer" className="block text-xs font-bold text-slate-700">
                Catatan Kaki Struk Pembayaran
              </label>
              <input
                id="set-footer"
                type="text"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </form>
        </section>
      )}

      {/* SECTION 3: KELOLA PENGURUS & KARTU QR LOGIN (Super Admin) */}
      {allowUsers && (
        <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-emerald-950">
                <Users className="h-5 w-5 text-emerald-600" />
                Kelola Pengurus &amp; Kartu QR Login
              </h2>
              <p className="text-xs text-slate-500">
                Cetak Kartu ID QR untuk login cepat setiap pengurus, atau cabut QR jika kartu hilang.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStaffErr('');
                setAddStaffOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Pengurus
            </button>
          </div>

          <div className="space-y-2.5">
            {staffNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{staffNotice}</span>
              </div>
            )}
            {staffUsers.map((u) => (
              <div
                key={u.uid}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-extrabold text-emerald-950">{u.name}</p>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${ROLE_BADGE_CLASSES[u.role]}`}
                    >
                      {ROLE_LABELS[u.role]}
                    </span>
                    {!u.active && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {u.email} {u.phone ? `• ${u.phone}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedStaffCard(u)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Kartu QR
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditStaff(u)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-900"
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
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Password
                  </button>
                  {u.uid !== session.uid && (
                    <>
                      <button
                        type="button"
                        onClick={() => void toggleStaffActive(u.uid)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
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

      {/* SECTION 4: STATUS MODE DEMO / FIREBASE */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-xs text-amber-950">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="font-extrabold">
                Status Database:{' '}
                {mode === 'firebase'
                  ? 'Terhubung ke Firebase Cloud Firestore (Realtime & Offline Persistence)'
                  : 'Mode Demo Lokal (Browser Storage)'}
              </p>
              <p className="mt-0.5 text-amber-900/80">
                {mode === 'firebase'
                  ? 'Seluruh perubahan data di Web & Android APK tersinkron otomatis secara realtime.'
                  : 'Untuk menghubungkan ke Firebase Realtime Cloud + Push Notification gratis di Netlify, ikuti panduan singkat di file README.md.'}
              </p>
            </div>
          </div>

          {mode === 'demo' && (
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Data Demo
            </button>
          )}
        </div>
      </section>

      {/* Modal Tambah Pengurus */}
      <ModalDialog
        open={addStaffOpen}
        onClose={() => setAddStaffOpen(false)}
        title="Tambah Akun Pengurus"
        subtitle="Otomatis menerbitkan Kartu ID QR Login yang dapat dicetak."
        maxWidthClass="w-[min(94vw,460px)]"
      >
        <form onSubmit={(e) => void handleCreateStaff(e)} className="space-y-3.5">
          {staffErr && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {staffErr}
            </div>
          )}

          <div>
            <label htmlFor="st-name" className="block text-xs font-bold text-slate-700">
              Nama Lengkap *
            </label>
            <input
              id="st-name"
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Contoh: Bpk. Rahmat"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="st-email" className="block text-xs font-bold text-slate-700">
              Email Login *
            </label>
            <input
              id="st-email"
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="penagih2@baitulhikmah.id"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="st-role" className="block text-xs font-bold text-slate-700">
                Hak Akses (Role) *
              </label>
              <select
                id="st-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
              >
                <option value="penagih">Penagih Bayaran</option>
                <option value="bendahara">Bendahara Musholla</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-phone" className="block text-xs font-bold text-slate-700">
                No. HP / WA
              </label>
              <input
                id="st-phone"
                type="tel"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="st-pass" className="block text-xs font-bold text-slate-700">
              Password Login *
            </label>
            <p id="st-pass-hint" className="mt-0.5 mb-1 text-[11px] text-slate-500">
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
                className="field-input w-full rounded-xl border border-slate-300 py-2.5 pr-11 pl-3.5 text-sm outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowStaffPass((v) => !v)}
                aria-label={showStaffPass ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                {showStaffPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={savingStaff}
              onClick={() => setAddStaffOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingStaff}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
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
          <form onSubmit={(e) => void handleResetPasswordSubmit(e)} className="space-y-4">
            {resetPassErr && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                {resetPassErr}
              </div>
            )}

            <div>
              <label htmlFor="reset-pass-input" className="block text-xs font-bold text-slate-700">
                Password Baru *
              </label>
              <p id="reset-pass-hint" className="mt-0.5 mb-1 text-[11px] text-slate-500">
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
                  className="field-input w-full rounded-xl border border-slate-300 py-2.5 pr-11 pl-3.5 text-sm outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPass((v) => !v)}
                  aria-label={showResetPass ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  {showResetPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetPassBusy}
                onClick={() => setResetPassTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={resetPassBusy}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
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
          <form onSubmit={(e) => void handleEditStaffSubmit(e)} className="space-y-3.5">
            {editStaffErr && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                {editStaffErr}
              </div>
            )}

            <div>
              <label htmlFor="ed-st-name" className="block text-xs font-bold text-slate-700">
                Nama Lengkap *
              </label>
              <input
                id="ed-st-name"
                type="text"
                required
                autoFocus
                value={editStaffName}
                onChange={(e) => setEditStaffName(e.target.value)}
                className="field-input mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ed-st-email" className="block text-xs font-bold text-slate-700">
                Email Login *
              </label>
              <input
                id="ed-st-email"
                type="email"
                required
                value={editStaffEmail}
                onChange={(e) => setEditStaffEmail(e.target.value)}
                className="field-input mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ed-st-role" className="block text-xs font-bold text-slate-700">
                  Hak Akses (Role) *
                </label>
                <select
                  id="ed-st-role"
                  disabled={editingStaff.uid === session.uid}
                  value={editStaffRole}
                  onChange={(e) => setEditStaffRole(e.target.value as StaffRole)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold disabled:bg-slate-100"
                >
                  <option value="penagih">Penagih Bayaran</option>
                  <option value="bendahara">Bendahara Musholla</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div>
                <label htmlFor="ed-st-phone" className="block text-xs font-bold text-slate-700">
                  No. HP / WA
                </label>
                <input
                  id="ed-st-phone"
                  type="tel"
                  value={editStaffPhone}
                  onChange={(e) => setEditStaffPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={editStaffBusy}
                onClick={() => setEditingStaff(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={editStaffBusy}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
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
          <div className="space-y-4">
            {deleteStaffErr && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                {deleteStaffErr}
              </div>
            )}

            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs">
              <p className="font-extrabold text-red-900">{deletingStaff.name}</p>
              <p className="mt-0.5 text-slate-600">
                {deletingStaff.email} • {ROLE_LABELS[deletingStaff.role]}
              </p>
            </div>

            <p className="text-xs leading-relaxed text-slate-600">
              Akun akan dihapus permanen dari Firebase Authentication dan daftar pengurus sehingga
              tidak dapat login (baik lewat email maupun Scan QR). Riwayat transaksi yang pernah
              dicatat oleh pengurus ini tetap aman tersimpan di pembukuan.
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleteStaffBusy}
                onClick={() => void handleConfirmDeleteStaff()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleteStaffBusy ? 'Menghapus...' : 'Ya, Hapus Pengurus'}
              </button>
              <button
                type="button"
                autoFocus
                disabled={deleteStaffBusy}
                onClick={() => setDeletingStaff(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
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
