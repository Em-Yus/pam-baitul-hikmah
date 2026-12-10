import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { applyOtaUpdateNow, checkAndDownloadOtaUpdate } from '../services/otaService';
import { useApp } from '../context/AppContext';

interface PendingOtaState {
  bundleId: string;
  version: string;
  notes?: string;
  sizeKb?: number;
}

export function OtaUpdateModal() {
  const { isOnline } = useApp();
  const [pending, setPending] = useState<PendingOtaState | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);
  const checkingRef = useRef(false);

  const runCheck = useCallback(async () => {
    if (checkingRef.current || !navigator.onLine) return;
    checkingRef.current = true;
    try {
      const res = await checkAndDownloadOtaUpdate();
      if (res.status === 'ready' && res.bundleId && res.version) {
        setPending({
          bundleId: res.bundleId,
          version: res.version,
          notes: res.notes,
          sizeKb: res.sizeKb,
        });
      }
    } finally {
      checkingRef.current = false;
    }
  }, []);

  // Cek otomatis saat aplikasi dibuka / kembali online
  useEffect(() => {
    if (!isOnline) return;
    const timer = setTimeout(() => {
      void runCheck();
    }, 2000);
    return () => clearTimeout(timer);
  }, [isOnline, runCheck]);

  // Cek ulang saat pengguna membuka kembali aplikasi dari latar belakang atau menarik Pull-to-Refresh
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runCheck();
      }
    };
    const onManualTrigger = () => {
      void runCheck();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('asbh:check-ota', onManualTrigger);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('asbh:check-ota', onManualTrigger);
    };
  }, [runCheck]);

  const isOpen = Boolean(pending && pending.version !== dismissedVersion);

  const handleRestartNow = async () => {
    if (!pending) return;
    setRestarting(true);
    try {
      await applyOtaUpdateNow(pending.bundleId);
    } catch {
      setRestarting(false);
    }
  };

  return (
    <ModalDialog
      open={isOpen}
      onClose={() => {
        if (!restarting && pending) setDismissedVersion(pending.version);
      }}
      closeOnBackdrop={false}
      title="Pembaruan Aplikasi Tersedia"
      subtitle="Update otomatis telah selesai diunduh"
      maxWidthClass="w-[min(90vw,400px)]"
    >
      {pending && (
        <div className="space-y-[var(--space-md)] text-center">
          <div className="mx-auto flex h-[54px] w-[54px] items-center justify-center rounded-[var(--phi-radius-lg)] border border-gold-border bg-gold-bg text-gold">
            <Sparkles className="h-[26px] w-[26px]" />
          </div>

          <div className="space-y-[var(--space-xs)]">
            <span className="phi-overline inline-block rounded-full border border-accent-border bg-accent-soft px-[10px] py-[4px] text-accent">
              Versi {pending.version}
              {pending.sizeKb ? ` • ${pending.sizeKb} KB` : ''}
            </span>
            <p className="phi-meta text-ink-secondary">
              Pembaruan terbaru aplikasi <strong className="text-ink">PAM Air Satelit Baitul Hikmah</strong> sudah siap.
              Silakan <strong className="text-ink">mulai ulang aplikasi</strong> untuk langsung menggunakan versi baru.
            </p>
          </div>

          <div className="space-y-[var(--space-sm)] pt-[var(--space-xs)]">
            <button
              type="button"
              autoFocus
              disabled={restarting}
              onClick={() => void handleRestartNow()}
              className="btn-phi-primary w-full"
            >
              <RefreshCw className={`h-4 w-4 ${restarting ? 'animate-spin' : ''}`} />
              {restarting ? 'Memulai Ulang Aplikasi...' : 'Mulai Ulang Sekarang'}
            </button>

            <button
              type="button"
              disabled={restarting}
              onClick={() => setDismissedVersion(pending.version)}
              className="btn-phi-secondary w-full"
            >
              Nanti Saja (Terapkan saat buka ulang)
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
