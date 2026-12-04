import { useState } from 'react';
import { Download, Printer, RefreshCw, ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import { ModalDialog } from './ModalDialog';
import { QrCodeImage } from './QrCodeImage';
import type { AppSettings, StaffUser } from '../types';
import { encodeStaffQr } from '../utils/format';
import { ROLE_LABELS } from '../utils/permissions';

interface StaffCardModalProps {
  open: boolean;
  onClose: () => void;
  staff: StaffUser | null;
  settings: AppSettings;
  canResetQr?: boolean;
  onRegenerateQr?: (uid: string) => Promise<void>;
}

export function StaffCardModal({
  open,
  onClose,
  staff,
  settings,
  canResetQr = false,
  onRegenerateQr,
}: StaffCardModalProps) {
  const [resetting, setResetting] = useState(false);

  if (!staff) return null;

  const qrValue = encodeStaffQr(staff.qrToken);

  const handleDownloadPng = async () => {
    const qrDataUrl = await QRCode.toDataURL(qrValue, {
      width: 300,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    });
    const qrImg = new Image();
    qrImg.src = qrDataUrl;
    await new Promise((resolve) => {
      qrImg.onload = resolve;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background putih + header hijau-emas
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 640, 960);

    const grad = ctx.createLinearGradient(0, 0, 640, 260);
    grad.addColorStop(0, '#047857');
    grad.addColorStop(1, '#10b981');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 250);

    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 250, 640, 10);

    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 632, 952);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('KARTU PENGURUS & LOGIN QR', 320, 74);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(settings.orgName, 320, 126);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(settings.subOrgName, 320, 166);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(settings.address, 320, 206);

    // Nama & Jabatan
    ctx.fillStyle = '#064e3b';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText(staff.name, 320, 326);

    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(150, 350, 340, 48);
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 2;
    ctx.strokeRect(150, 350, 340, 48);
    ctx.fillStyle = '#926706';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(ROLE_LABELS[staff.role].toUpperCase(), 320, 382);

    // QR Code
    ctx.drawImage(qrImg, 170, 435, 300, 300);

    ctx.fillStyle = '#334155';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(staff.email, 320, 784);
    if (staff.phone) {
      ctx.fillText(staff.phone, 320, 816);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Jaga kerahasiaan kartu ini. Scan QR di layar Login aplikasi.', 320, 888);
    ctx.fillText('Jika kartu hilang, segera lapor Super Admin untuk reset QR.', 320, 914);

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `Kartu-Pengurus-${staff.name.replace(/\s+/g, '-')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReset = async () => {
    if (!onRegenerateQr) return;
    setResetting(true);
    try {
      await onRegenerateQr(staff.uid);
    } finally {
      setResetting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Kartu Pengurus (QR Login)"
      subtitle="Scan QR ini pada halaman Login untuk masuk cepat tanpa mengetik password"
      maxWidthClass="w-[min(94vw,430px)]"
    >
      <div className="space-y-4">
        {/* Visual ID Card Pengurus */}
        <div className="print-staff-card mx-auto max-w-[340px] overflow-hidden rounded-2xl border-2 border-emerald-700 bg-white shadow-lg">
          <div className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-emerald-500 px-5 py-5 text-center text-white">
            <p className="text-[11px] font-bold tracking-[0.2em] text-amber-200">
              KARTU PENGURUS RESMI
            </p>
            <h2 className="mt-1 text-base font-extrabold">{settings.orgName}</h2>
            <p className="text-xs font-semibold text-emerald-50">{settings.subOrgName}</p>
            <p className="mt-0.5 text-[10px] text-emerald-100">{settings.address}</p>
          </div>
          <div className="h-1.5 bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300" />

          <div className="flex flex-col items-center px-5 py-5 text-center">
            <p className="text-lg font-extrabold text-emerald-950">{staff.name}</p>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-900">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ROLE_LABELS[staff.role]}
            </span>

            <div className="my-4 rounded-2xl border-2 border-emerald-100 bg-emerald-50/40 p-3">
              <QrCodeImage value={qrValue} size={172} alt={`QR Login ${staff.name}`} />
            </div>

            <p className="text-xs font-medium text-slate-600">{staff.email}</p>
            {staff.phone && <p className="text-xs text-slate-500">{staff.phone}</p>}
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              Kartu ini memuat token login rahasia (bukan password). Jika hilang, Super Admin dapat
              mencabut & menerbitkan QR baru seketika.
            </p>
          </div>
        </div>

        {/* Aksi */}
        <div className="no-print space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
            >
              <Download className="h-4 w-4" />
              Unduh Kartu PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" />
              Cetak ID Card
            </button>
          </div>

          {canResetQr && onRegenerateQr && (
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleReset()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-800 transition hover:bg-red-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${resetting ? 'animate-spin' : ''}`} />
              {resetting ? 'Menerbitkan QR Baru...' : 'Cabut QR Lama & Terbitkan QR Baru'}
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
