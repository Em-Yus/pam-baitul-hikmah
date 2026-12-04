import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, ImageUp, QrCode, RefreshCw, AlertCircle } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { encodeCustomerQr, encodeStaffQr } from '../utils/format';
import { useApp } from '../context/AppContext';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void | Promise<void>;
  title?: string;
  subtitle?: string;
  /** 'login' tampilkan opsi simulasi semua role di Mode Demo; 'customer' tampilkan pelanggan */
  contextHint?: 'login' | 'customer';
}

export function QrScannerModal({
  open,
  onClose,
  onScan,
  title = 'Scan QR Code Kartu',
  subtitle = 'Arahkan kamera ke QR pada Kartu Pelanggan atau Kartu Pengurus, atau pilih foto QR dari galeri.',
  contextHint = 'login',
}: QrScannerModalProps) {
  const { mode, staffUsers, customers } = useApp();
  const rawId = useId();
  const scannerElementId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  const handleDecoded = async (text: string) => {
    if (handledRef.current) return;
    handledRef.current = true;
    setBusy(true);
    setErrorMsg('');
    try {
      await stopCamera();
      await onScan(text);
    } catch (err) {
      handledRef.current = false;
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses kode QR.');
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    setErrorMsg('');
    handledRef.current = false;
    try {
      await stopCamera();
      const html5Qr = new Html5Qrcode(scannerElementId);
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void handleDecoded(decodedText);
        },
        () => {
          // frame scan miss: abaikan
        }
      );
      setCameraActive(true);
    } catch {
      setCameraActive(false);
      setErrorMsg(
        'Kamera tidak dapat diakses (pastikan izin kamera aktif & gunakan HTTPS/APK), atau gunakan tombol "Upload Foto QR dari Galeri" di bawah.'
      );
    }
  };

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        void startCamera();
      }, 150);
      return () => {
        clearTimeout(timer);
        void stopCamera();
      };
    } else {
      void stopCamera();
      setErrorMsg('');
      handledRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setBusy(true);
    try {
      await stopCamera();
      const reader = new Html5Qrcode(scannerElementId);
      const result = await reader.scanFile(file, true);
      reader.clear();
      await handleDecoded(result);
    } catch {
      setErrorMsg('QR Code tidak terbaca pada gambar tersebut. Pastikan gambar jelas & tidak terpotong.');
      setBusy(false);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        void stopCamera();
        onClose();
      }}
      title={title}
      subtitle={subtitle}
      maxWidthClass="w-[min(94vw,480px)]"
    >
      <div className="space-y-4">
        {/* Viewport Kamera */}
        <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-200 bg-slate-950">
          <div id={scannerElementId} className="min-h-[240px] w-full" />
          {!cameraActive && !busy && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 p-4 text-center text-white">
              <QrCode className="mb-2 h-10 w-10 text-emerald-400" />
              <p className="text-sm font-medium">Siap memindai QR Code Kartu</p>
              <p className="mt-1 text-xs text-slate-300">
                Gunakan kamera belakang atau pilih foto kartu dari galeri.
              </p>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void startCamera()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            {cameraActive ? <RefreshCw className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {cameraActive ? 'Ulangi Kamera' : 'Buka Kamera'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
          >
            <ImageUp className="h-4 w-4" />
            Upload Foto QR
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </div>

        {/* Simulasi cepat khusus Mode Demo agar mudah diuji di laptop tanpa kamera */}
        {mode === 'demo' && (
          <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-3">
            <p className="mb-2 text-xs font-semibold text-amber-900">
              Uji Cepat Scan QR (Khusus Mode Demo tanpa Kamera):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {contextHint === 'login' &&
                staffUsers
                  .filter((u) => u.active)
                  .map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDecoded(encodeStaffQr(u.qrToken))}
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-950 transition hover:bg-amber-100"
                    >
                      QR {u.name.split(' ')[0]} ({u.role.replace('_', ' ')})
                    </button>
                  ))}
              {customers.slice(0, 3).map((c) => (
                <button
                  key={c.customerCode}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDecoded(encodeCustomerQr(c.customerCode))}
                  className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-950 transition hover:bg-emerald-100"
                >
                  QR {c.customerCode} ({c.name.split(' ').slice(0, 2).join(' ')})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
