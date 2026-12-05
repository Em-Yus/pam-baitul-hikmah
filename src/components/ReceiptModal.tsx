import { useState } from 'react';
import { Bluetooth, CheckCircle2, Download, MessageCircle, Printer, AlertCircle } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  buildWhatsAppReceiptUrl,
  downloadOrShareReceiptPng,
  getSavedPrinter,
  isNativeAndroid,
  printReceiptBluetooth58mm,
  type ReceiptPayload,
} from '../services/printerService';
import {
  OPENING_ARREARS_PERIOD,
  formatDateTimeId,
  formatNumber,
  formatPeriod,
  formatRupiah,
} from '../utils/format';

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  data: ReceiptPayload | null;
}

export function ReceiptModal({ open, onClose, data }: ReceiptModalProps) {
  const [printing, setPrinting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!data) return null;

  const { settings, customer, bill, payment, remainingTotalArrears } = data;
  const savedPrinter = getSavedPrinter();

  const handlePrintThermal = async () => {
    setPrinting(true);
    setFeedback(null);
    try {
      await printReceiptBluetooth58mm(data);
      setFeedback({
        type: 'ok',
        text: isNativeAndroid()
          ? `Struk berhasil dikirim ke printer ${savedPrinter?.name || 'Bluetooth 58mm'}.`
          : 'Dialog cetak browser dibuka (format kertas 58mm).',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mencetak ke printer thermal 58mm.',
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadPng = async () => {
    setFeedback(null);
    try {
      await downloadOrShareReceiptPng(data);
      setFeedback({ type: 'ok', text: 'Struk digital PNG berhasil disiapkan.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat struk gambar.',
      });
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Struk Pembayaran Air"
      subtitle={`No. ${payment.receiptNo} • Siap cetak Thermal 58mm atau kirim WhatsApp`}
      maxWidthClass="w-[min(94vw,440px)]"
    >
      <div className="space-y-4">
        {/* Preview Struk Kertas 58mm */}
        <div className="print-thermal-58 mx-auto max-w-[300px] rounded-xl border border-dashed border-slate-300 bg-[#fffef9] p-4 font-mono text-xs text-slate-900 shadow-inner">
          <div className="text-center">
            <p className="text-sm font-bold tracking-wide text-emerald-900">{settings.orgName}</p>
            <p className="font-bold text-slate-900">{settings.subOrgName}</p>
            <p className="text-[11px] text-slate-600">{settings.address}</p>
          </div>

          <div className="my-2.5 border-t border-dashed border-slate-400" />
          <p className="text-center font-bold tracking-wider">STRUK PEMBAYARAN AIR</p>
          <div className="my-2.5 border-t border-dashed border-slate-400" />

          <div className="space-y-1">
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">No. Struk</span>
              <span className="font-semibold">{payment.receiptNo}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Tanggal</span>
              <span>{formatDateTimeId(payment.paidAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">ID Pelanggan</span>
              <span className="font-bold">{customer.customerCode}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Nama</span>
              <span className="text-right font-semibold">{customer.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Periode</span>
              <span className="font-semibold">{formatPeriod(payment.period)}</span>
            </div>
          </div>

          {bill && (
            <>
              <div className="my-2.5 border-t border-dashed border-slate-400" />
              <div className="space-y-1">
                {bill.period === OPENING_ARREARS_PERIOD ? (
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>Tunggakan Awal</span>
                    <span>{formatRupiah(bill.totalBill)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">Meteran</span>
                      <span>
                        {bill.prevMeter} → {bill.currMeter} m³
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">
                        Pakai {bill.usage} m³ × {formatNumber(bill.tarifPerKibik)}
                      </span>
                      <span>{formatRupiah(bill.usageCharge)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">Biaya Admin</span>
                      <span>{formatRupiah(bill.adminFee)}</span>
                    </div>
                    <div className="flex justify-between gap-2 font-semibold">
                      <span>Tagihan Bulan Ini</span>
                      <span>{formatRupiah(bill.totalBill)}</span>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          <div className="my-2.5 border-t border-dashed border-slate-400" />

          <div className="space-y-1.5">
            <div className="flex justify-between gap-2 rounded bg-emerald-100/80 px-2 py-1 text-sm font-bold text-emerald-950">
              <span>DIBAYAR</span>
              <span>{formatRupiah(payment.amount)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Metode</span>
              <span className="uppercase">{payment.method}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Status Bulan</span>
              <span className="font-bold">
                {bill
                  ? bill.status === 'paid'
                    ? 'LUNAS'
                    : `CICIL (Sisa ${formatRupiah(bill.remainingAmount)})`
                  : 'TERCATAT'}
              </span>
            </div>
            <div className="flex justify-between gap-2 font-semibold">
              <span>Sisa Tunggakan</span>
              <span className={remainingTotalArrears > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {formatRupiah(remainingTotalArrears)}
              </span>
            </div>
          </div>

          <div className="my-2.5 border-t border-dashed border-slate-400" />
          <div className="space-y-0.5 text-[11px] text-slate-600">
            <div className="flex justify-between gap-2">
              <span>Petugas</span>
              <span>{payment.collectorName}</span>
            </div>
            {payment.note && <p>Ket: {payment.note}</p>}
          </div>

          <div className="my-2.5 border-t border-dashed border-slate-400" />
          <p className="text-center text-[11px] text-slate-600">{settings.receiptFooter}</p>
        </div>

        {feedback && (
          <div
            role="status"
            className={`no-print flex items-start gap-2 rounded-xl border p-3 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Tombol Aksi Cetak & Bagikan */}
        <div className="no-print space-y-2">
          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrintThermal()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {isNativeAndroid() ? <Bluetooth className="h-4 w-4" /> : <Printer className="h-4 w-4" />}
            {printing
              ? 'Mencetak ke Printer 58mm...'
              : isNativeAndroid()
                ? `Cetak Thermal 58mm (${savedPrinter?.name || 'Bluetooth'})`
                : 'Cetak Struk 58mm (Print / PDF)'}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
            >
              <Download className="h-4 w-4" />
              {isNativeAndroid() ? 'Bagikan Gambar' : 'Unduh Struk PNG'}
            </button>

            <a
              href={buildWhatsAppReceiptUrl(data)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-950 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              Kirim via WhatsApp
            </a>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
