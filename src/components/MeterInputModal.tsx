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
          className="space-y-[var(--space-md)]"
        >
          {/* Header Pelanggan & Pemilih Periode */}
          <div className="surface-subtle flex flex-wrap items-center justify-between gap-[var(--space-md)] p-[var(--space-md)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-[var(--space-xs)]">
                <span className="phi-overline rounded-[var(--phi-radius-sm)] bg-accent px-[10px] py-[4px] text-accent-contrast">
                  {liveCustomer.customerCode}
                </span>
                {existingBill && (
                  <span className="phi-overline rounded-[var(--phi-radius-sm)] border border-gold-border bg-gold-bg px-[10px] py-[4px] text-gold-strong">
                    Mode Edit
                  </span>
                )}
              </div>
              <p className="mt-[var(--space-xs)] truncate text-[16px] leading-[22px] font-bold text-ink">
                {liveCustomer.name}
              </p>
              <p className="phi-meta truncate">{liveCustomer.address || '-'}</p>
            </div>

            <div className="shrink-0">
              <label
                htmlFor="modal-meter-period"
                className="phi-overline block text-ink-secondary"
              >
                Periode Bulan
              </label>
              <input
                id="modal-meter-period"
                name="period"
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="phi-input mt-[var(--space-xs)] !w-auto !text-[13px] font-semibold"
              />
            </div>
          </div>

          {isFreeMonth && (
            <div className="flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft p-[var(--space-md)] text-[13px] text-ink">
              <Gift className="mt-[2px] h-4 w-4 shrink-0 text-accent" />
              <div>
                <p className="font-bold text-accent">Promo Gratis 1 Bulan Pertama Aktif</p>
                <p className="phi-meta mt-[var(--space-2xs)]">
                  Angka kibik tetap dicatat sebagai patokan meteran bulan ke-2, namun{' '}
                  <strong className="text-ink">pemakaian air &amp; biaya admin otomatis Rp 0 (Lunas)</strong>.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] font-medium text-red-800"
            >
              <AlertCircle className="mt-[2px] h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Meteran Lalu vs Bulan Ini */}
          <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
            <div className="surface-subtle p-[var(--space-md)]">
              <p className="phi-overline text-ink-secondary">Kibik Bulan Lalu</p>
              <p className="phi-kpi-value mt-[var(--space-xs)] text-ink">
                {formatNumber(prevMeter)}{' '}
                <span className="text-[13px] font-semibold text-ink-secondary">m³</span>
              </p>
            </div>

            <div>
              <label htmlFor="modal-curr-meter" className="block text-[13px] font-semibold text-ink">
                Jumlah Kibik Bulan Ini (m³) *
              </label>
              <p id="modal-curr-meter-hint" className="mt-[2px] mb-[var(--space-xs)] text-[13px] text-ink-muted">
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
                className="phi-input field-input !text-[20px] font-bold tabular-nums"
              />
            </div>
          </div>

          {/* Rincian Perhitungan Otomatis */}
          <div
            className={`rounded-[var(--phi-radius-md)] border p-[var(--space-md)] ${
              isFreeMonth
                ? 'border-accent-border bg-accent-soft'
                : 'border-[var(--border-subtle)] bg-canvas'
            }`}
          >
            <p
              className={`phi-overline mb-[var(--space-sm)] ${
                isFreeMonth ? 'text-accent' : 'text-ink-secondary'
              }`}
            >
              Rincian Perhitungan Otomatis{isFreeMonth ? ' • Promo Gratis Bln 1' : ''}
            </p>
            <div className="space-y-[var(--space-xs)] text-[13px]">
              <div className="flex justify-between gap-[var(--space-sm)]">
                <span className="text-ink-secondary">Pemakaian Bulan Ini</span>
                <span
                  className={`font-bold tabular-nums ${
                    usagePreview !== null && usagePreview < 0 ? 'text-red-700' : 'text-ink'
                  }`}
                >
                  {usagePreview === null
                    ? '-'
                    : usagePreview < 0
                      ? 'Angka meteran lebih kecil!'
                      : `${formatNumber(usagePreview)} m³`}
                </span>
              </div>
              <div className="flex justify-between gap-[var(--space-sm)]">
                <span className="text-ink-secondary">
                  {isFreeMonth
                    ? 'Tagihan Pakai (Gratis Bulan Pertama)'
                    : `Tagihan Pakai (${usagePreview && usagePreview > 0 ? usagePreview : 0} m³ × ${formatRupiah(tarifUsed)})`}
                </span>
                <span className="font-semibold text-ink tabular-nums">
                  {isFreeMonth ? (
                    <span className="font-bold text-accent">Rp 0 (Gratis)</span>
                  ) : (
                    formatRupiah(usageChargePreview)
                  )}
                </span>
              </div>
              <div className="flex justify-between gap-[var(--space-sm)]">
                <span className="text-ink-secondary">
                  {isFreeMonth ? 'Biaya Admin Bulanan (Gratis)' : 'Biaya Admin Bulanan (wajib)'}
                </span>
                <span className="font-semibold text-ink tabular-nums">
                  {isFreeMonth ? (
                    <span className="font-bold text-accent">Rp 0 (Gratis)</span>
                  ) : (
                    formatRupiah(adminUsed)
                  )}
                </span>
              </div>
              <div className="flex justify-between gap-[var(--space-sm)] border-t border-[var(--border-subtle)] pt-[var(--space-sm)] text-[16px] font-bold text-ink">
                <span>Total Tagihan {formatPeriod(period)}</span>
                <span className="text-accent tabular-nums">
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
            <label htmlFor="modal-meter-note" className="block text-[13px] font-semibold text-ink">
              Keterangan (Opsional — muncul di kolom KET. Kartu)
            </label>
            <input
              id="modal-meter-note"
              name="notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Rumah kosong / meteran lancar"
              className="phi-input mt-[var(--space-xs)]"
            />
          </div>

          <div
            className={`grid grid-cols-1 gap-[var(--space-sm)] pt-[var(--space-xs)] ${
              !onSavedAndPay || (isFreeMonth && liveCustomer.totalArrears === 0)
                ? ''
                : 'sm:grid-cols-2'
            }`}
          >
            <button type="submit" disabled={saving || deleting} className="btn-phi-primary w-full">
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
                className="btn-phi-gold w-full"
              >
                <Wallet className="h-4 w-4" />
                Simpan &amp; Langsung Bayar
              </button>
            )}
          </div>

          {/* Batalkan / Hapus Tagihan (Khusus Super Admin & Bendahara pada Mode Edit) */}
          {existingBill && canCancelBill && (
            <div className="border-t border-[var(--border-subtle)] pt-[var(--space-md)]">
              {existingBill.paidAmount > 0 || hasRelatedPayments ? (
                <p className="surface-subtle px-[var(--space-md)] py-[var(--space-sm)] text-[13px] text-ink-secondary">
                  Tagihan {formatPeriod(period)} sudah memiliki catatan pembayaran (
                  <strong className="text-ink">{formatRupiah(existingBill.paidAmount)}</strong>)
                  sehingga tidak dapat dibatalkan.
                </p>
              ) : newerBill ? (
                <p className="surface-subtle px-[var(--space-md)] py-[var(--space-sm)] text-[13px] text-ink-secondary">
                  Tagihan {formatPeriod(period)} tidak dapat dibatalkan karena sudah ada pencatatan
                  bulan yang lebih baru (
                  <strong className="text-ink">{formatPeriod(newerBill.period)}</strong>). Hapus
                  dari bulan terbaru terlebih dahulu.
                </p>
              ) : !confirmDeleteOpen ? (
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="btn-phi-danger w-full"
                >
                  <Trash2 className="h-4 w-4" />
                  Batalkan / Hapus Tagihan {formatPeriod(period)}
                </button>
              ) : (
                <div className="space-y-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)]">
                  <div className="flex items-start gap-[var(--space-sm)] text-[13px] text-red-900">
                    <AlertTriangle className="mt-[2px] h-4 w-4 shrink-0 text-red-600" />
                    <div>
                      <p className="font-bold">
                        Batalkan &amp; hapus tagihan {formatPeriod(period)}?
                      </p>
                      <p className="mt-[var(--space-2xs)] leading-[21px] text-red-800">
                        Data tagihan akan dihapus permanen dan meteran terakhir pelanggan otomatis
                        dikembalikan ke <strong>{formatNumber(prevMeter)} m³</strong> beserta
                        penyesuaian total tunggakan.
                        {existingBill.isFreeFirstMonth
                          ? ' Hak promo Gratis 1 Bulan Pertama juga akan dikembalikan.'
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-[var(--space-sm)]">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteBill()}
                      className="inline-flex min-h-[42px] items-center gap-[var(--space-xs)] rounded-[var(--phi-radius-md)] bg-red-600 px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-55"
                    >
                      <Trash2 className="h-4 w-4" />
                      {deleting ? 'Menghapus...' : 'Ya, Hapus Tagihan'}
                    </button>
                    <button
                      type="button"
                      autoFocus
                      disabled={deleting}
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="btn-phi-secondary"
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
