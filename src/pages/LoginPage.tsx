import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  LogIn,
  QrCode,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QrScannerModal } from '../components/QrScannerModal';

export function LoginPage() {
  const {
    mode,
    settings,
    forcedLogoutReason,
    clearForcedLogoutReason,
    loginStaffWithEmail,
    loginCustomerByCode,
    loginWithQr,
  } = useApp();

  const [tab, setTab] = useState<'pelanggan' | 'staf'>('pelanggan');
  const [customerCode, setCustomerCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [qrOpen, setQrOpen] = useState(false);

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await loginCustomerByCode(customerCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk dengan ID Pelanggan.');
    } finally {
      setLoading(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await loginStaffWithEmail(email, password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Email atau password tidak sesuai.');
    } finally {
      setLoading(false);
    }
  };

  const handleQrDecoded = async (rawText: string) => {
    setErrorMsg('');
    await loginWithQr(rawText);
    setQrOpen(false);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-br from-emerald-50 via-brand-bg to-amber-50/70 px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-18 w-18 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md ring-2 ring-amber-300/80">
            <img src="/logo.svg" alt="Logo PAM Air Satelit Baitul Hikmah" className="h-full w-full" />
          </div>
          <p className="text-xs font-extrabold tracking-[0.18em] text-amber-700">
            {settings.orgName}
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold text-emerald-950">{settings.subOrgName}</h1>
          <p className="mt-0.5 text-xs font-medium text-slate-600">{settings.address}</p>
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xl shadow-emerald-900/5">
          {/* Primary CTA: Scan QR Code Kartu untuk SEMUA Role */}
          <div className="border-b border-emerald-100 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 p-4 text-white">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-amber-300 bg-white px-4 py-3.5 text-sm font-extrabold text-emerald-950 shadow-md transition hover:bg-amber-50 active:scale-[0.99]"
            >
              <QrCode className="h-5 w-5 text-emerald-700" />
              Login Cepat via Scan QR Kartu
            </button>
            <p className="mt-2 text-center text-[11px] font-medium text-emerald-50">
              Berlaku untuk <strong>Pelanggan</strong> (Kartu Air) &amp;{' '}
              <strong>Pengurus</strong> (Kartu ID Staf)
            </p>
          </div>

          <div className="p-5 sm:p-6">
            {/* Switch Tab Pelanggan vs Staf */}
            <div
              role="tablist"
              aria-label="Jenis login"
              className="mb-5 grid grid-cols-2 rounded-xl bg-emerald-50 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'pelanggan'}
                onClick={() => {
                  setTab('pelanggan');
                  setErrorMsg('');
                  clearForcedLogoutReason();
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  tab === 'pelanggan'
                    ? 'bg-white text-emerald-900 shadow-sm ring-1 ring-emerald-200'
                    : 'text-slate-600 hover:text-emerald-800'
                }`}
              >
                <UserCheck className="h-4 w-4" />
                Pelanggan (ID Saja)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'staf'}
                onClick={() => {
                  setTab('staf');
                  setErrorMsg('');
                  clearForcedLogoutReason();
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  tab === 'staf'
                    ? 'bg-white text-emerald-900 shadow-sm ring-1 ring-emerald-200'
                    : 'text-slate-600 hover:text-emerald-800'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Pengurus / Staf
              </button>
            </div>

            {(errorMsg || forcedLogoutReason) && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMsg || forcedLogoutReason}</span>
              </div>
            )}

            {tab === 'pelanggan' ? (
              <form onSubmit={(e) => void handleCustomerSubmit(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="customer-code-input"
                    className="block text-xs font-bold text-slate-700"
                  >
                    ID / Nomor Pelanggan
                  </label>
                  <p id="customer-code-hint" className="mt-0.5 mb-1.5 text-[11px] text-slate-500">
                    Masukkan kode yang tertera di Kartu Pelanggan Anda (contoh: BH-001).
                  </p>
                  <input
                    id="customer-code-input"
                    name="customerCode"
                    type="text"
                    required
                    spellCheck={false}
                    autoCapitalize="characters"
                    enterKeyHint="done"
                    aria-describedby="customer-code-hint"
                    placeholder="Contoh: BH-001"
                    value={customerCode}
                    onChange={(e) => setCustomerCode(e.target.value.toUpperCase())}
                    className="field-input w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold tracking-wider text-emerald-950 uppercase outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                  />
                  <span className="field-error mt-1 items-center gap-1 text-xs text-red-600">
                    Masukkan ID Pelanggan yang valid.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {loading ? 'Memeriksa ID...' : 'Lihat Tagihan & Kartu Saya'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleStaffSubmit(e)} className="space-y-4">
                <div>
                  <label htmlFor="staff-email" className="block text-xs font-bold text-slate-700">
                    Email Pengurus
                  </label>
                  <p id="staff-email-hint" className="mt-0.5 mb-1.5 text-[11px] text-slate-500">
                    Untuk Super Admin, Bendahara Musholla, atau Penagih Bayaran.
                  </p>
                  <input
                    id="staff-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="username"
                    spellCheck={false}
                    enterKeyHint="next"
                    aria-describedby="staff-email-hint"
                    placeholder="nama@baitulhikmah.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="field-input w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                  />
                  <span className="field-error mt-1 items-center gap-1 text-xs text-red-600">
                    Masukkan alamat email yang valid (contoh: nama@baitulhikmah.id).
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="staff-password"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="staff-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      enterKeyHint="done"
                      placeholder="Masukkan password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="field-input w-full rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {loading ? 'Masuk...' : 'Masuk sebagai Pengurus'}
                </button>
              </form>
            )}

            {/* Quick Login Uji Coba Khusus Mode Demo Lokal */}
            {mode === 'demo' && (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-950">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                  Mode Demo Aktif — Coba Cepat Semua Role:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void loginStaffWithEmail('admin@baitulhikmah.id', 'admin123')}
                    className="rounded-xl border border-amber-300 bg-white px-2.5 py-2 text-left text-xs font-bold text-amber-950 transition hover:bg-amber-100"
                  >
                    Super Admin
                    <span className="block text-[10px] font-normal text-slate-500">
                      Ust. Ahmad Fauzi
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void loginStaffWithEmail('bendahara@baitulhikmah.id', 'bendahara123')
                    }
                    className="rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-left text-xs font-bold text-emerald-950 transition hover:bg-emerald-50"
                  >
                    Bendahara Musholla
                    <span className="block text-[10px] font-normal text-slate-500">
                      H. Dedi Mulyana
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void loginStaffWithEmail('penagih@baitulhikmah.id', 'penagih123')
                    }
                    className="rounded-xl border border-teal-300 bg-white px-2.5 py-2 text-left text-xs font-bold text-teal-950 transition hover:bg-teal-50"
                  >
                    Penagih Bayaran
                    <span className="block text-[10px] font-normal text-slate-500">
                      Kang Yosep
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void loginCustomerByCode('BH-001')}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-left text-xs font-bold text-slate-900 transition hover:bg-slate-50"
                  >
                    Pelanggan (BH-001)
                    <span className="block text-[10px] font-normal text-slate-500">
                      Ibu Awi bpk. Darkim
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScan={handleQrDecoded}
        title="Login via Scan QR Kartu"
        subtitle="Pindai QR pada Kartu Pelanggan atau Kartu Pengurus PAM Baitul Hikmah."
        contextHint="login"
      />
    </div>
  );
}
