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
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-emerald-50 to-amber-50 text-emerald-700 shadow-xs">
            <Sparkles className="h-7 w-7 text-amber-600" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-extrabold text-emerald-900">
              Versi {pending.version}
              {pending.sizeKb ? ` • ${pending.sizeKb} KB` : ''}
            </span>
            <p className="text-sm leading-relaxed text-slate-700">
              Pembaruan terbaru aplikasi <strong>PAM Air Satelit Baitul Hikmah</strong> sudah siap.
              Silakan <strong>mulai ulang aplikasi</strong> untuk langsung menggunakan versi baru.
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              autoFocus
              disabled={restarting}
              onClick={() => void handleRestartNow()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${restarting ? 'animate-spin' : ''}`} />
              {restarting ? 'Memulai Ulang Aplikasi...' : 'Mulai Ulang Sekarang'}
            </button>

            <button
              type="button"
              disabled={restarting}
              onClick={() => setDismissedVersion(pending.version)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              Nanti Saja (Terapkan saat buka ulang)
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
