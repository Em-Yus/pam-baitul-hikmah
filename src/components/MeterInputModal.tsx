import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Gift, Trash2, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canDeleteBill } from '../utils/permissions';
import type { Bill, Customer } from '../types';
import {
  OPENING_ARREARS_PERIOD,
  formatNumber,
  formatPeriod,
  formatRupiah,
  getCurrentPeriod,
  isBillFreeFirstMonth,
} from '../utils/format';
import { ModalDialog } from './ModalDialog';

interface MeterInputModalProps {
  open: boolean;
  onClose: () => void;
  customer: Customer | null;
  initialPeriod?: string;
  onSaved?: (bill: Bill, customer: Customer) => void;
  onSavedAndPay?: (customer: Customer) => void;
  onDeleted?: (bill: Bill, customer: Customer) => void;
}

export function MeterInputModal({
  open,
  onClose,
  customer,
  initialPeriod,
  onSaved,
  onSavedAndPay,
  onDeleted,
}: MeterInputModalProps) {
  const { session, settings, customers, bills, payments, recordMeterReading, deleteBill } = useApp();

  const liveCustomer = useMemo(
    () =>
      customer
        ? customers.find((c) => c.customerCode === customer.customerCode) || customer
        : null,
    [customer, customers]
  );

  const [period, setPeriod] = useState<string>(initialPeriod || getCurrentPeriod());
  const [currMeterInput, setCurrMeterInput] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Sinkronkan periode awal setiap kali modal baru dibuka untuk pelanggan
  useEffect(() => {
    if (open) {
      setPeriod(initialPeriod || getCurrentPeriod());
      setConfirmDeleteOpen(false);
      setErrorMsg('');
    }
  }, [open, initialPeriod, liveCustomer?.customerCode]);

  const existingBill = useMemo(() => {
    if (!liveCustomer) return undefined;
    return bills.find(
      (b) => b.customerCode === liveCustomer.customerCode && b.period === period
    );
  }, [bills, liveCustomer, period]);

  const canCancelBill = session ? canDeleteBill(session.role) : false;

  const hasRelatedPayments = useMemo(
    () => (existingBill ? payments.some((p) => p.billId === existingBill.billId) : false),
    [existingBill, payments]
  );

  const newerBill = useMemo(() => {
    if (!existingBill || !liveCustomer) return undefined;
    return bills
      .filter(
        (b) =>
          b.customerCode === liveCustomer.customerCode &&
          b.period !== OPENING_ARREARS_PERIOD &&
          b.period > existingBill.period
      )
      .sort((a, b) => b.period.localeCompare(a.period))[0];
  }, [bills, existingBill, liveCustomer]);

  const prevMeter = useMemo(() => {
    if (!liveCustomer) return 0;
    const earlier = bills
      .filter(
        (b) =>
          b.customerCode === liveCustomer.customerCode &&
          b.period !== OPENING_ARREARS_PERIOD &&
          b.period < period
      )
      .sort((a, b) => b.period.localeCompare(a.period));
    if (earlier.length > 0) return earlier[0].currMeter;
    if (existingBill) return existingBill.prevMeter;
    return liveCustomer.initialMeter;
  }, [bills, existingBill, liveCustomer, period]);

  const isFreeMonth = useMemo(
    () => (liveCustomer ? isBillFreeFirstMonth(liveCustomer, bills, period) : false),
    [bills, liveCustomer, period]
  );

  useEffect(() => {
    if (!open || !liveCustomer) return;
    if (existingBill) {
      setCurrMeterInput(String(existingBill.currMeter));
      setNotes(existingBill.notes || '');
    } else {
      setCurrMeterInput('');
      setNotes('');
    }
    setConfirmDeleteOpen(false);
    setErrorMsg('');
  }, [open, liveCustomer?.customerCode, period, existingBill?.billId]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsedCurr = currMeterInput === '' ? null : Number(currMeterInput);
  const usagePreview =
    parsedCurr !== null && !Number.isNaN(parsedCurr) ? parsedCurr - prevMeter : null;
  const tarifUsed = isFreeMonth
    ? 0
    : existingBill && !existingBill.isFreeFirstMonth
      ? existingBill.tarifPerKibik
      : settings.tarifPerKibik;
  const adminUsed = isFreeMonth
    ? 0
    : existingBill && !existingBill.isFreeFirstMonth
      ? existingBill.adminFee
      : settings.biayaAdmin;
  const usageChargePreview =
    usagePreview !== null && usagePreview >= 0 ? (isFreeMonth ? 0 : usagePreview * tarifUsed) : 0;
  const totalBillPreview =
    usagePreview !== null && usagePreview >= 0 ? (isFreeMonth ? 0 : usageChargePreview + adminUsed) : 0;

  const handleSave = async (goToPayment = false) => {
    if (!liveCustomer) return;
    setErrorMsg('');
    if (currMeterInput.trim() === '') {
      setErrorMsg('Masukkan angka kibik meteran bulan ini terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const savedBill = await recordMeterReading({
        customerCode: liveCustomer.customerCode,
        period,
        currMeter: Number(currMeterInput),
        notes,
      });
      onSaved?.(savedBill, liveCustomer);
      if (goToPayment && onSavedAndPay) {
        onSavedAndPay(liveCustomer);
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pencatatan meteran.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBill = async () => {
    if (!existingBill || !liveCustomer) return;
    setErrorMsg('');
    setDeleting(true);
    try {
      await deleteBill(existingBill.billId);
      setConfirmDeleteOpen(false);
      onDeleted?.(existingBill, liveCustomer);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membatalkan tagihan.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open && Boolean(liveCustomer)}
      onClose={onClose}
      title="Input Angka Kibik (Meteran)"
      subtitle={
        liveCustomer ? `${liveCustomer.customerCode} • ${liveCustomer.name}` : undefined
      }
      maxWidthClass="w-[min(94vw,540px)]"
    >
      {liveCustomer && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave(false);
          }}
          className="space-y-4"
        >
          {/* Header Ringkas Pelanggan & Pilihan Periode */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-amber-50/70 p-3.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-extrabold text-white">
                  {liveCustomer.customerCode}
                </span>
                {existingBill && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    Mode Edit Tagihan
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-sm font-extrabold text-emerald-950">
                {liveCustomer.name}
              </p>
              <p className="truncate text-[11px] text-slate-600">{liveCustomer.address || '-'}</p>
            </div>

            <div className="shrink-0">
              <label
                htmlFor="modal-meter-period"
                className="block text-[11px] font-bold text-emerald-900"
              >
                Periode Bulan
              </label>
              <input
                id="modal-meter-period"
                name="period"
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="mt-1 rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-950 shadow-xs"
              />
            </div>
          </div>

          {isFreeMonth && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-teal-300 bg-teal-50 p-3 text-xs text-teal-950">
              <Gift className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-700" />
              <div>
                <p className="font-extrabold">Promo Gratis 1 Bulan Pertama Aktif</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-teal-900/90">
                  Angka kibik tetap dicatat sebagai patokan meteran bulan ke-2, namun{' '}
                  <strong>pemakaian air &amp; biaya admin otomatis Rp 0 (Lunas)</strong>.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Input Meteran Sebelumnya vs Bulan Ini */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-semibold text-slate-500">Jumlah Kibik Bulan Lalu</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatNumber(prevMeter)} <span className="text-sm font-semibold">m³</span>
              </p>
            </div>

            <div>
              <label htmlFor="modal-curr-meter" className="block text-xs font-bold text-emerald-950">
                Jumlah Kibik Bulan Ini (m³) *
              </label>
              <p id="modal-curr-meter-hint" className="mb-1 text-[11px] text-slate-500">
                Minimal {prevMeter} m³ (tidak dipakai = {prevMeter}).
              </p>
              <input
                id="modal-curr-meter"
                name="currMeter"
                type="number"
                min={prevMeter}
                required
                autoFocus
                inputMode="numeric"
                aria-describedby="modal-curr-meter-hint"
                value={currMeterInput}
                onChange={(e) => setCurrMeterInput(e.target.value)}
                placeholder={`>= ${prevMeter}`}
                className="field-input w-full rounded-xl border-2 border-emerald-300 bg-white px-3.5 py-2.5 text-xl font-extrabold text-emerald-950 tabular-nums outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          {/* Kalkulasi Otomatis */}
          <div
            className={`rounded-2xl border p-3.5 ${
              isFreeMonth
                ? 'border-teal-200 bg-teal-50/60'
                : 'border-amber-200 bg-amber-50/60'
            }`}
          >
            <p
              className={`mb-2 text-[11px] font-extrabold tracking-wide uppercase ${
                isFreeMonth ? 'text-teal-900' : 'text-amber-900'
              }`}
            >
              Rincian Perhitungan Otomatis{isFreeMonth ? ' • Promo Gratis Bln 1' : ''}
            </p>
            <div className="space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Pemakaian Bulan Ini</span>
                <span
                  className={`font-bold tabular-nums ${
                    usagePreview !== null && usagePreview < 0
                      ? 'text-red-600'
                      : 'text-emerald-950'
                  }`}
                >
                  {usagePreview === null
                    ? '-'
                    : usagePreview < 0
                      ? 'Angka meteran lebih kecil!'
                      : `${formatNumber(usagePreview)} m³`}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">
                  {isFreeMonth
                    ? 'Tagihan Pakai (Gratis Bulan Pertama)'
                    : `Tagihan Pakai (${usagePreview && usagePreview > 0 ? usagePreview : 0} m³ × ${formatRupiah(tarifUsed)})`}
                </span>
                <span className="font-semibold tabular-nums">
                  {isFreeMonth ? (
                    <span className="font-bold text-teal-800">Rp 0 (Gratis)</span>
                  ) : (
                    formatRupiah(usageChargePreview)
                  )}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">
                  {isFreeMonth ? 'Biaya Admin Bulanan (Gratis)' : 'Biaya Admin Bulanan (wajib)'}
                </span>
                <span className="font-semibold tabular-nums">
                  {isFreeMonth ? (
                    <span className="font-bold text-teal-800">Rp 0 (Gratis)</span>
                  ) : (
                    formatRupiah(adminUsed)
                  )}
                </span>
              </div>
              <div
                className={`flex justify-between gap-2 border-t pt-2 text-sm font-extrabold text-emerald-950 sm:text-base ${
                  isFreeMonth ? 'border-teal-300' : 'border-amber-300'
                }`}
              >
                <span>Total Tagihan {formatPeriod(period)}</span>
                <span className="tabular-nums">
                  {usagePreview !== null && usagePreview >= 0
                    ? isFreeMonth
                      ? 'Rp 0 (Lunas)'
                      : formatRupiah(totalBillPreview)
                    : '-'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="modal-meter-note" className="block text-xs font-bold text-slate-700">
              Keterangan (Opsional — muncul di kolom KET. Kartu)
            </label>
            <input
              id="modal-meter-note"
              name="notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Rumah kosong / meteran lancar"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div
            className={`grid grid-cols-1 gap-2 pt-1 ${
              !onSavedAndPay || (isFreeMonth && liveCustomer.totalArrears === 0)
                ? ''
                : 'sm:grid-cols-2'
            }`}
          >
            <button
              type="submit"
              disabled={saving || deleting}
              className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving
                ? 'Menyimpan...'
                : isFreeMonth
                  ? 'Simpan Meteran (Gratis Rp 0 • Lunas)'
                  : 'Simpan Tagihan'}
            </button>

            {onSavedAndPay && (!isFreeMonth || liveCustomer.totalArrears > 0) && (
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => void handleSave(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm font-extrabold text-amber-950 transition hover:bg-amber-100 disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                Simpan &amp; Langsung Bayar
              </button>
            )}
          </div>

          {/* Batalkan / Hapus Tagihan (Khusus Super Admin & Bendahara pada Mode Edit) */}
          {existingBill && canCancelBill && (
            <div className="border-t border-slate-200 pt-3">
              {existingBill.paidAmount > 0 || hasRelatedPayments ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Tagihan {formatPeriod(period)} sudah memiliki catatan pembayaran (
                  <strong>{formatRupiah(existingBill.paidAmount)}</strong>) sehingga tidak dapat
                  dibatalkan.
                </p>
              ) : newerBill ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Tagihan {formatPeriod(period)} tidak dapat dibatalkan karena sudah ada pencatatan
                  bulan yang lebih baru (<strong>{formatPeriod(newerBill.period)}</strong>). Hapus
                  dari bulan terbaru terlebih dahulu.
                </p>
              ) : !confirmDeleteOpen ? (
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Batalkan / Hapus Tagihan {formatPeriod(period)}
                </button>
              ) : (
                <div className="space-y-3 rounded-xl border border-red-300 bg-red-50 p-3.5">
                  <div className="flex items-start gap-2 text-xs text-red-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <div>
                      <p className="font-extrabold">
                        Batalkan &amp; hapus tagihan {formatPeriod(period)}?
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-red-800/90">
                        Data tagihan akan dihapus permanen dan meteran terakhir pelanggan otomatis
                        dikembalikan ke <strong>{formatNumber(prevMeter)} m³</strong> beserta
                        penyesuaian total tunggakan.
                        {existingBill.isFreeFirstMonth
                          ? ' Hak promo Gratis 1 Bulan Pertama juga akan dikembalikan.'
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteBill()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deleting ? 'Menghapus...' : 'Ya, Hapus Tagihan'}
                    </button>
                    <button
                      type="button"
                      autoFocus
                      disabled={deleting}
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </ModalDialog>
  );
}
