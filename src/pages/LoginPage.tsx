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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-[var(--space-md)] py-[var(--space-xl)]">
      <div className="w-full max-w-[420px] space-y-[var(--space-lg)]">
        {/* Brand Header — Single Focal Point */}
        <div className="text-center">
          <div className="mx-auto mb-[var(--space-md)] flex h-[68px] w-[68px] items-center justify-center rounded-[var(--phi-radius-lg)] border border-[var(--border-subtle)] bg-surface p-[10px] shadow-xs">
            <img src="/logo.svg" alt="Logo PAM Air Satelit Baitul Hikmah" className="h-full w-full" />
          </div>
          <p className="phi-overline text-accent">{settings.orgName}</p>
          <h1 className="phi-h1 mt-[var(--space-2xs)]">{settings.subOrgName}</h1>
          <p className="phi-meta mt-[var(--space-2xs)]">{settings.address}</p>
        </div>

        {/* Main Card — Tonal Elevation #FFFFFF */}
        <div className="surface-hero overflow-hidden bg-surface shadow-[0_10px_26px_rgba(15,23,42,0.06)]">
          {/* Primary Action Area: Scan QR Kartu */}
          <div className="border-b border-[var(--border-subtle)] bg-accent p-[var(--space-lg)] text-accent-contrast">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="flex min-h-[54px] w-full items-center justify-center gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-gold-border bg-surface px-[var(--space-lg)] py-[var(--space-md)] text-[16px] font-bold text-ink shadow-xs transition hover:bg-gold-bg active:scale-[0.99]"
            >
              <QrCode className="h-5 w-5 text-accent" />
              Login Cepat via Scan QR Kartu
            </button>
            <p className="mt-[var(--space-sm)] text-center text-[13px] leading-[21px] text-teal-50">
              Berlaku untuk <strong className="text-white">Pelanggan</strong> (Kartu Air) &amp;{' '}
              <strong className="text-white">Pengurus</strong> (Kartu ID Staf)
            </p>
          </div>

          <div className="p-[var(--space-lg)]">
            {/* Switch Tab Pelanggan vs Staf */}
            <div
              role="tablist"
              aria-label="Jenis login"
              className="mb-[var(--space-lg)] flex border-b border-[var(--border-subtle)]"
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
                className="relative flex min-h-[42px] flex-1 items-center justify-center gap-[var(--space-xs)] px-[var(--space-sm)] py-[var(--space-sm)] text-[13px] font-semibold text-ink-secondary transition hover:text-ink aria-selected:text-accent aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-accent aria-selected:after:content-['']"
              >
                <UserCheck className="h-4 w-4" />
                Pelanggan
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
                className="relative flex min-h-[42px] flex-1 items-center justify-center gap-[var(--space-xs)] px-[var(--space-sm)] py-[var(--space-sm)] text-[13px] font-semibold text-ink-secondary transition hover:text-ink aria-selected:text-accent aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-accent aria-selected:after:content-['']"
              >
                <ShieldCheck className="h-4 w-4" />
                Pengurus / Staf
              </button>
            </div>

            {(errorMsg || forcedLogoutReason) && (
              <div
                role="alert"
                className="mb-[var(--space-md)] flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] font-medium text-red-800"
              >
                <AlertCircle className="mt-[2px] h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMsg || forcedLogoutReason}</span>
              </div>
            )}

            {tab === 'pelanggan' ? (
              <form onSubmit={(e) => void handleCustomerSubmit(e)} className="space-y-[var(--space-md)]">
                <div>
                  <label
                    htmlFor="customer-code-input"
                    className="block text-[13px] font-semibold text-ink"
                  >
                    ID / Nomor Pelanggan
                  </label>
                  <p id="customer-code-hint" className="phi-meta mt-[2px] mb-[var(--space-xs)]">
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
                    className="phi-input field-input font-bold tracking-wider uppercase"
                  />
                  <span className="field-error mt-[var(--space-xs)] items-center gap-[4px] text-[13px] text-red-600">
                    Masukkan ID Pelanggan yang valid.
                  </span>
                </div>

                <button type="submit" disabled={loading} className="btn-phi-primary w-full">
                  <LogIn className="h-4 w-4" />
                  {loading ? 'Memeriksa ID...' : 'Lihat Tagihan & Kartu Saya'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleStaffSubmit(e)} className="space-y-[var(--space-md)]">
                <div>
                  <label htmlFor="staff-email" className="block text-[13px] font-semibold text-ink">
                    Email Pengurus
                  </label>
                  <p id="staff-email-hint" className="phi-meta mt-[2px] mb-[var(--space-xs)]">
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
                    className="phi-input field-input"
                  />
                  <span className="field-error mt-[var(--space-xs)] items-center gap-[4px] text-[13px] text-red-600">
                    Masukkan alamat email yang valid.
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="staff-password"
                    className="block text-[13px] font-semibold text-ink"
                  >
                    Password
                  </label>
                  <div className="relative mt-[var(--space-xs)]">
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
                      className="phi-input field-input !pr-[42px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute top-1/2 right-[6px] inline-flex h-[34px] w-[34px] -translate-y-1/2 items-center justify-center rounded-[var(--phi-radius-sm)] text-ink-secondary hover:bg-subtle hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={loading} className="btn-phi-primary w-full">
                  <LogIn className="h-4 w-4" />
                  {loading ? 'Masuk...' : 'Masuk sebagai Pengurus'}
                </button>
              </form>
            )}

            {/* Quick Login Mode Demo Lokal */}
            {mode === 'demo' && (
              <div className="mt-[var(--space-lg)] rounded-[var(--phi-radius-md)] border border-gold-border bg-gold-bg p-[var(--space-md)]">
                <p className="mb-[var(--space-sm)] flex items-center gap-[var(--space-xs)] text-[13px] font-semibold text-gold-strong">
                  <Sparkles className="h-4 w-4 text-gold" />
                  Mode Demo Aktif — Coba Cepat Semua Role:
                </p>
                <div className="grid grid-cols-2 gap-[var(--space-sm)]">
                  <button
                    type="button"
                    onClick={() => void loginStaffWithEmail('admin@baitulhikmah.id', 'admin123')}
                    className="rounded-[var(--phi-radius-md)] border border-gold-border bg-surface px-[10px] py-[10px] text-left text-[13px] font-semibold text-ink transition hover:bg-canvas"
                  >
                    Super Admin
                    <span className="block text-[11px] font-normal text-ink-muted">
                      Ust. Ahmad Fauzi
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void loginStaffWithEmail('bendahara@baitulhikmah.id', 'bendahara123')
                    }
                    className="rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-surface px-[10px] py-[10px] text-left text-[13px] font-semibold text-ink transition hover:bg-canvas"
                  >
                    Bendahara
                    <span className="block text-[11px] font-normal text-ink-muted">
                      H. Dedi Mulyana
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void loginStaffWithEmail('penagih@baitulhikmah.id', 'penagih123')
                    }
                    className="rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-surface px-[10px] py-[10px] text-left text-[13px] font-semibold text-ink transition hover:bg-canvas"
                  >
                    Penagih Bayaran
                    <span className="block text-[11px] font-normal text-ink-muted">
                      Kang Yosep
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void loginCustomerByCode('BH-001')}
                    className="rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-surface px-[10px] py-[10px] text-left text-[13px] font-semibold text-ink transition hover:bg-canvas"
                  >
                    Pelanggan (BH-001)
                    <span className="block text-[11px] font-normal text-ink-muted">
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
