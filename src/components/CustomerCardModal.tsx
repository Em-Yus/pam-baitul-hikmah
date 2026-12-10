import { useState } from 'react';
import { Download, Printer, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { ModalDialog } from './ModalDialog';
import { QrCodeImage } from './QrCodeImage';
import type { AppSettings, Bill, Customer } from '../types';
import {
  MONTH_NAMES_ID,
  encodeCustomerQr,
  formatNumber,
  formatRupiah,
  getCurrentYear,
} from '../utils/format';

interface CustomerCardModalProps {
  open: boolean;
  onClose: () => void;
  customer: Customer | null;
  bills: Bill[];
  settings: AppSettings;
}

export function CustomerCardModal({
  open,
  onClose,
  customer,
  bills,
  settings,
}: CustomerCardModalProps) {
  const [year, setYear] = useState<number>(getCurrentYear());
  const [downloading, setDownloading] = useState(false);

  if (!customer) return null;

  const qrValue = encodeCustomerQr(customer.customerCode);
  const yearBills = new Map<number, Bill>();
  bills
    .filter((b) => b.customerCode === customer.customerCode && b.year === year)
    .forEach((b) => yearBills.set(b.month, b));

  const handleDownloadCardPng = async () => {
    setDownloading(true);
    try {
      const qrDataUrl = await QRCode.toDataURL(qrValue, {
        width: 240,
        margin: 1,
        color: { dark: '#064e3b', light: '#ffffff' },
      });
      const qrImg = new Image();
      qrImg.src = qrDataUrl;
      await new Promise((resolve) => {
        qrImg.onload = resolve;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 1180;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Bingkai hijau & emas
      ctx.strokeStyle = '#047857';
      ctx.lineWidth = 6;
      ctx.strokeRect(20, 20, 920, 1140);
      ctx.strokeStyle = '#d4a017';
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, 900, 1120);

      // Header kop kartu (persis format spreadsheet referensi)
      ctx.textAlign = 'center';
      ctx.fillStyle = '#064e3b';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText(`KARTU PELANGGAN AIR SATELIT`, 400, 86);
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(settings.subOrgName, 400, 122);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(settings.address, 400, 154);
      ctx.fillStyle = '#926706';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(`TAHUN ${year}`, 400, 188);

      // QR Code di kanan atas
      ctx.drawImage(qrImg, 748, 52, 160, 160);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#065f46';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`SCAN QR: ${customer.customerCode}`, 828, 228);

      // Garis pembatas
      ctx.strokeStyle = '#047857';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(48, 244);
      ctx.lineTo(912, 244);
      ctx.stroke();

      // Info Pelanggan & Tarif
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`ID / Nama Pelanggan`, 52, 286);
      ctx.fillText(`: ${customer.customerCode} — ${customer.name}`, 290, 286);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(`Biaya Pakai per kibik`, 52, 320);
      ctx.fillText(`: ${formatRupiah(settings.tarifPerKibik)}`, 290, 320);
      ctx.fillText(`Biaya Admin`, 52, 352);
      ctx.fillText(`: ${formatRupiah(settings.biayaAdmin)}`, 290, 352);
      ctx.fillStyle = customer.totalArrears > 0 ? '#b45309' : '#047857';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(`Total Tunggakan`, 560, 320);
      ctx.fillText(`: ${formatRupiah(customer.totalArrears)}`, 730, 320);

      // Tabel 12 bulan
      const colX = [48, 96, 232, 358, 476, 594, 718, 912];
      const headers = ['NO', 'BULAN', 'JML KIBIK', 'PEMAKAIAN', 'TAGIHAN', 'BAYAR', 'KET.'];
      let y = 382;
      const headerH = 48;
      const rowH = 54;

      ctx.fillStyle = '#d1fae5';
      ctx.fillRect(48, y, 864, headerH);
      ctx.strokeStyle = '#065f46';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(48, y, 864, headerH);

      ctx.fillStyle = '#064e3b';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      headers.forEach((h, i) => {
        const cx = (colX[i] + colX[i + 1]) / 2;
        ctx.fillText(h, cx, y + 30);
        if (i > 0) {
          ctx.beginPath();
          ctx.moveTo(colX[i], y);
          ctx.lineTo(colX[i], y + headerH + rowH * 12);
          ctx.stroke();
        }
      });

      y += headerH;
      MONTH_NAMES_ID.forEach((monthName, idx) => {
        const bill = yearBills.get(idx + 1);
        ctx.fillStyle = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
        ctx.fillRect(48, y, 864, rowH);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(48, y, 864, rowH);

        ctx.fillStyle = '#0f172a';
        ctx.font = '16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(idx + 1), (colX[0] + colX[1]) / 2, y + 33);

        ctx.textAlign = 'left';
        ctx.fillText(monthName, colX[1] + 12, y + 33);

        if (bill) {
          ctx.textAlign = 'right';
          ctx.fillText(formatNumber(bill.currMeter), colX[3] - 12, y + 33);
          ctx.fillText(`${formatNumber(bill.usage)} m³`, colX[4] - 12, y + 33);
          ctx.fillText(formatNumber(bill.totalBill), colX[5] - 12, y + 33);
          ctx.fillText(bill.paidAmount > 0 ? formatNumber(bill.paidAmount) : '-', colX[6] - 12, y + 33);

          ctx.textAlign = 'left';
          ctx.font = '14px system-ui, sans-serif';
          const statusText = bill.isFreeFirstMonth
            ? 'Gratis Bln 1'
            : bill.status === 'paid'
              ? 'Lunas'
              : bill.status === 'partial'
                ? `Kurang ${formatNumber(bill.remainingAmount)}`
                : 'Belum bayar';
          ctx.fillStyle = bill.status === 'paid' ? '#047857' : '#b45309';
          ctx.fillText(statusText, colX[6] + 10, y + 33);
        }

        y += rowH;
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = '#475569';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(
        'Scan QR Code di kanan atas melalui aplikasi PAM Air Satelit Baitul Hikmah untuk cek tagihan atau penagihan cepat.',
        480,
        1120
      );

      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `Kartu-Pelanggan-${customer.customerCode}-${year}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Kartu Pelanggan Tahunan & QR"
      subtitle={`${customer.customerCode} • ${customer.name}`}
      maxWidthClass="w-[min(96vw,780px)]"
    >
      <div className="space-y-4">
        {/* Filter Tahun & Tombol Aksi */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
          <div className="flex items-center gap-2">
            <label htmlFor="card-year" className="text-xs font-semibold text-emerald-950">
              Tahun Kartu:
            </label>
            <select
              id="card-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-emerald-950"
            >
              {[2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadCardPng()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Menyiapkan...' : 'Unduh Kartu PNG'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" />
              Cetak Kartu
            </button>
          </div>
        </div>

        {/* Kartu Pelanggan Format Resmi (Persis Referensi MBH CARD + QR Code) */}
        <div className="print-customer-card rounded-2xl border-2 border-emerald-800 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col items-center justify-between gap-4 border-b-2 border-emerald-800 pb-4 sm:flex-row">
            <div className="text-center sm:text-left">
              <p className="text-xs font-bold tracking-widest text-amber-700">
                KARTU PELANGGAN AIR SATELIT
              </p>
              <h2 className="text-lg font-extrabold text-emerald-950">{settings.subOrgName}</h2>
              <p className="text-xs font-semibold text-slate-600">{settings.address}</p>
              <span className="mt-1.5 inline-block rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-900">
                TAHUN {year}
              </span>
            </div>

            <div className="flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50/50 p-2">
              <QrCodeImage value={qrValue} size={96} alt={`QR Kartu ${customer.customerCode}`} />
              <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-900">
                <QrCode className="h-3 w-3" />
                {customer.customerCode}
              </span>
            </div>
          </div>

          <div className="my-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex gap-2">
                <span className="w-36 text-slate-500">Nama Pelanggan</span>
                <span className="font-bold text-slate-900">: {customer.name}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 text-slate-500">ID Pelanggan</span>
                <span className="font-bold text-emerald-800">: {customer.customerCode}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 text-slate-500">Alamat</span>
                <span className="text-slate-700">: {customer.address || '-'}</span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex gap-2">
                <span className="w-36 text-slate-500">Biaya Pakai / kibik</span>
                <span className="font-semibold text-slate-900">
                  : {formatRupiah(settings.tarifPerKibik)}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 text-slate-500">Biaya Admin / bulan</span>
                <span className="font-semibold text-slate-900">
                  : {formatRupiah(settings.biayaAdmin)}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="w-36 text-slate-500">Total Tunggakan</span>
                <span
                  className={`font-bold ${
                    customer.totalArrears > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  : {formatRupiah(customer.totalArrears)}
                </span>
              </div>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label={`Tabel tagihan tahunan ${customer.name} tahun ${year}`}
            className="table-wrapper rounded-[var(--phi-radius-md)] border border-slate-300"
          >
            <table className="responsive-data-table w-full text-xs">
              <thead>
                <tr className="bg-accent-soft text-ink">
                  <th className="border border-slate-300 !bg-accent-soft px-2 py-2 text-center font-bold">
                    NO
                  </th>
                  <th className="border border-slate-300 !bg-accent-soft px-2.5 py-2 text-left font-bold">
                    BULAN
                  </th>
                  <th className="border border-slate-300 !bg-accent-soft px-2 py-2 text-right font-bold">
                    JUMLAH KIBIK
                  </th>
                  <th className="border border-slate-300 !bg-accent-soft px-2 py-2 text-right font-bold">
                    PEMAKAIAN
                  </th>
                  <th className="border border-slate-300 !bg-accent-soft px-2 py-2 text-right font-bold">
                    TAGIHAN
                  </th>
                  <th className="border border-slate-300 !bg-accent-soft px-2 py-2 text-right font-bold">
                    BAYAR
                  </th>
                  <th className="border border-slate-300 !bg-accent-soft px-2.5 py-2 text-left font-bold">
                    KET.
                  </th>
                </tr>
              </thead>
              <tbody>
                {MONTH_NAMES_ID.map((monthName, idx) => {
                  const bill = yearBills.get(idx + 1);
                  return (
                    <tr key={monthName} className={idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-medium">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-800">
                        {monthName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                        {bill ? formatNumber(bill.currMeter) : ''}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                        {bill ? `${formatNumber(bill.usage)} m³` : ''}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-medium tabular-nums">
                        {bill ? formatNumber(bill.totalBill) : ''}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-semibold tabular-nums text-emerald-800">
                        {bill
                          ? bill.isFreeFirstMonth
                            ? '-'
                            : bill.paidAmount > 0
                              ? formatNumber(bill.paidAmount)
                              : ''
                          : ''}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        {bill ? (
                          <span
                            className={`font-semibold ${
                              bill.status === 'paid'
                                ? 'text-emerald-700'
                                : bill.status === 'partial'
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                            }`}
                          >
                            {bill.isFreeFirstMonth
                              ? 'Gratis Bln 1'
                              : bill.status === 'paid'
                                ? 'Lunas'
                                : bill.status === 'partial'
                                  ? `Sisa ${formatNumber(bill.remainingAmount)}`
                                  : 'Belum bayar'}
                          </span>
                        ) : (
                          ''
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-2.5 text-center text-[11px] text-slate-500">
            Scan QR Code di sudut kanan atas untuk login cepat Pelanggan atau pencatatan meteran oleh
            Penagih.
          </p>
        </div>
      </div>
    </ModalDialog>
  );
}
