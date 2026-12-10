import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Gauge,
  History,
  Printer,
  QrCode,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Customer, Payment, PaymentMethod } from '../types';
import {
  OPENING_ARREARS_PERIOD,
  formatDateTimeId,
  formatPeriod,
  formatRupiah,
} from '../utils/format';
import { ModalDialog } from './ModalDialog';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  customer: Customer | null;
  onOpenReceipt: (payment: Payment) => void;
  onOpenMeter?: (customer: Customer) => void;
  onOpenCard?: (customer: Customer) => void;
}

type PaymentTab = 'pay' | 'history';

export function PaymentModal({
  open,
  onClose,
  customer,
  onOpenReceipt,
  onOpenMeter,
  onOpenCard,
}: PaymentModalProps) {
  const { customers, bills, payments, recordPayment } = useApp();

  const liveCustomer = useMemo(
    () =>
      customer
        ? customers.find((c) => c.customerCode === customer.customerCode) || customer
        : null,
    [customer, customers]
  );

  const unpaidBills = useMemo(() => {
    if (!liveCustomer) return [];
    return bills
      .filter((b) => b.customerCode === liveCustomer.customerCode && b.remainingAmount > 0)
      .sort((a, b) => a.period.localeCompare(b.period));
  }, [bills, liveCustomer]);

  const customerPayments = useMemo(() => {
    if (!liveCustomer) return [];
    return payments
      .filter((p) => p.customerCode === liveCustomer.customerCode)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }, [payments, liveCustomer]);

  const [activeTab, setActiveTab] = useState<PaymentTab>('pay');
  const [payMode, setPayMode] = useState<'auto_oldest' | 'specific'>('auto_oldest');
  const [selectedBillId, setSelectedBillId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('tunai');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const payTabId = useId();
  const historyTabId = useId();
  const payTabRef = useRef<HTMLButtonElement>(null);
  const historyTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !liveCustomer) return;
    setActiveTab('pay');
    setPayMode('auto_oldest');
    setMethod('tunai');
    setNote('');
    setErrorMsg('');
    if (unpaidBills.length > 0) {
      setSelectedBillId(unpaidBills[0].billId);
      setAmountInput(String(liveCustomer.totalArrears || unpaidBills[0].remainingAmount));
    } else {
      setSelectedBillId('');
      setAmountInput('');
    }
  }, [open, liveCustomer?.customerCode, unpaidBills.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const targetMaxAmount = useMemo(() => {
    if (payMode === 'specific') {
      return unpaidBills.find((b) => b.billId === selectedBillId)?.remainingAmount || 0;
    }
    return unpaidBills.reduce((sum, b) => sum + b.remainingAmount, 0);
  }, [payMode, selectedBillId, unpaidBills]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const next: PaymentTab =
        e.key === 'Home'
          ? 'pay'
          : e.key === 'End'
            ? 'history'
            : activeTab === 'pay'
              ? 'history'
              : 'pay';
      setActiveTab(next);
      (next === 'pay' ? payTabRef.current : historyTabRef.current)?.focus();
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveCustomer) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const created = await recordPayment({
        customerCode: liveCustomer.customerCode,
        billId: payMode === 'specific' ? selectedBillId : undefined,
        amount: Number(amountInput),
        method,
        note,
        allocateOldest: payMode === 'auto_oldest',
      });
      setNote('');
      if (created.length > 0) {
        onOpenReceipt(created[created.length - 1]);
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open && Boolean(liveCustomer)}
      onClose={onClose}
      title="Pembayaran & Struk"
      subtitle={
        liveCustomer ? `${liveCustomer.customerCode} • ${liveCustomer.name}` : undefined
      }
      maxWidthClass="w-[min(94vw,560px)]"
    >
      {liveCustomer && (
        <div className="space-y-[var(--space-md)]">
          {/* Ringkasan Pelanggan + Pintasan Cepat */}
          <div className="surface-subtle p-[var(--space-md)]">
            <div className="flex flex-wrap items-start justify-between gap-[var(--space-md)]">
              <div className="min-w-0">
                <span className="phi-overline rounded-[var(--phi-radius-sm)] bg-accent px-[10px] py-[4px] text-accent-contrast">
                  {liveCustomer.customerCode}
                </span>
                <p className="mt-[var(--space-xs)] truncate text-[16px] leading-[22px] font-bold text-ink">
                  {liveCustomer.name}
                </p>
                <p className="phi-meta truncate">
                  {liveCustomer.address || '-'} • Meter terakhir: {liveCustomer.lastMeter} m³
                </p>
              </div>
              <div className="text-right">
                <p className="phi-overline text-ink-secondary">Total Tunggakan</p>
                <p
                  className={`mt-[var(--space-2xs)] text-[20px] leading-[26px] font-bold tabular-nums ${
                    liveCustomer.totalArrears > 0 ? 'text-gold-strong' : 'text-accent'
                  }`}
                >
                  {formatRupiah(liveCustomer.totalArrears)}
                </p>
              </div>
            </div>

            {(onOpenMeter || onOpenCard) && (
              <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-xs)] border-t border-[var(--border-subtle)] pt-[var(--space-sm)]">
                {onOpenMeter && (
                  <button
                    type="button"
                    onClick={() => onOpenMeter(liveCustomer)}
                    className="btn-phi-secondary !min-h-[36px] !py-[6px]"
                  >
                    <Gauge className="h-4 w-4 text-accent" />
                    Input Kibik
                  </button>
                )}
                {onOpenCard && (
                  <button
                    type="button"
                    onClick={() => onOpenCard(liveCustomer)}
                    className="btn-phi-gold !min-h-[36px] !py-[6px]"
                  >
                    <QrCode className="h-4 w-4" />
                    Kartu Pelanggan
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Tab Bar Aksesibel */}
          <div>
            <div
              role="tablist"
              aria-label="Pilihan tampilan pembayaran pelanggan"
              onKeyDown={handleTabKeyDown}
              className="flex border-b border-[var(--border-subtle)]"
            >
              <button
                ref={payTabRef}
                id={payTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === 'pay'}
                tabIndex={activeTab === 'pay' ? 0 : -1}
                onClick={() => setActiveTab('pay')}
                className="relative flex min-h-[42px] flex-1 items-center justify-center gap-[var(--space-xs)] px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-ink-secondary transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent aria-selected:text-accent aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-accent aria-selected:after:content-['']"
              >
                <Wallet className="h-4 w-4" />
                <span>Bayar Tagihan</span>
                {unpaidBills.length > 0 && (
                  <span className="phi-overline rounded-full border border-gold-border bg-gold-bg px-[6px] py-[2px] text-gold-strong">
                    {unpaidBills.length}
                  </span>
                )}
              </button>

              <button
                ref={historyTabRef}
                id={historyTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === 'history'}
                tabIndex={activeTab === 'history' ? 0 : -1}
                onClick={() => setActiveTab('history')}
                className="relative flex min-h-[42px] flex-1 items-center justify-center gap-[var(--space-xs)] px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-ink-secondary transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent aria-selected:text-accent aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-accent aria-selected:after:content-['']"
              >
                <History className="h-4 w-4" />
                <span>Riwayat Struk ({customerPayments.length})</span>
              </button>
            </div>

            {/* Panel 1: Form Bayar Tagihan */}
            <div role="tabpanel" aria-labelledby={payTabId} hidden={activeTab !== 'pay'}>
              <div className="pt-[var(--space-md)]">
                {unpaidBills.length === 0 ? (
                  <div className="space-y-[var(--space-md)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft p-[var(--space-md)] text-[13px] text-ink">
                    <div className="flex items-center gap-[var(--space-sm)] font-semibold">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" />
                      <span>Seluruh tagihan pelanggan ini sudah LUNAS. Tidak ada sisa tunggakan.</span>
                    </div>
                    <div className="flex flex-wrap gap-[var(--space-sm)]">
                      {onOpenMeter && (
                        <button
                          type="button"
                          onClick={() => onOpenMeter(liveCustomer)}
                          className="btn-phi-primary"
                        >
                          <Gauge className="h-4 w-4" />
                          Catat Kibik Bulan Baru
                        </button>
                      )}
                      {customerPayments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('history')}
                          className="btn-phi-secondary"
                        >
                          <Printer className="h-4 w-4" />
                          Lihat Riwayat Struk ({customerPayments.length})
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handlePaySubmit(e)} className="space-y-[var(--space-md)]">
                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800"
                      >
                        <AlertCircle className="mt-[2px] h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {/* Daftar Tagihan Belum Lunas */}
                    <div className="space-y-[var(--space-xs)]">
                      <p className="phi-overline text-ink-secondary">Rincian Tagihan Belum Lunas</p>
                      <div className="max-h-40 space-y-[var(--space-xs)] overflow-y-auto pr-[4px]">
                        {unpaidBills.map((b) => (
                          <div
                            key={b.billId}
                            className="flex flex-wrap items-center justify-between gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-gold-border bg-gold-bg px-[var(--space-md)] py-[var(--space-sm)] text-[13px]"
                          >
                            <div>
                              <p className="font-semibold text-ink">
                                {formatPeriod(b.period)}{' '}
                                <span className="font-normal text-ink-secondary">
                                  {b.period === OPENING_ARREARS_PERIOD
                                    ? '(Saldo buku lama)'
                                    : `(${b.prevMeter}→${b.currMeter} m³ • pakai ${b.usage} m³)`}
                                </span>
                              </p>
                              <p className="text-[13px] text-ink-secondary">
                                Tagihan {formatRupiah(b.totalBill)} • Sudah bayar{' '}
                                {formatRupiah(b.paidAmount)}
                              </p>
                            </div>
                            <span className="font-bold text-gold-strong tabular-nums">
                              Sisa {formatRupiah(b.remainingAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Mode Alokasi */}
                    <div className="grid grid-cols-2 gap-[var(--space-sm)]">
                      <button
                        type="button"
                        onClick={() => {
                          setPayMode('auto_oldest');
                          setAmountInput(String(liveCustomer.totalArrears));
                        }}
                        className={`min-h-[42px] rounded-[var(--phi-radius-md)] border px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold transition ${
                          payMode === 'auto_oldest'
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-[var(--border-subtle)] bg-surface text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        Otomatis dari Tertua
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPayMode('specific');
                          const target =
                            unpaidBills.find((b) => b.billId === selectedBillId) || unpaidBills[0];
                          if (target) {
                            setSelectedBillId(target.billId);
                            setAmountInput(String(target.remainingAmount));
                          }
                        }}
                        className={`min-h-[42px] rounded-[var(--phi-radius-md)] border px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold transition ${
                          payMode === 'specific'
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-[var(--border-subtle)] bg-surface text-ink-secondary hover:bg-subtle'
                        }`}
                      >
                        Pilih Bulan Tertentu
                      </button>
                    </div>

                    {payMode === 'specific' && (
                      <div>
                        <label
                          htmlFor="modal-select-bill"
                          className="block text-[13px] font-semibold text-ink"
                        >
                          Pilih Bulan Tagihan
                        </label>
                        <select
                          id="modal-select-bill"
                          name="billId"
                          value={selectedBillId}
                          onChange={(e) => {
                            setSelectedBillId(e.target.value);
                            const found = unpaidBills.find((b) => b.billId === e.target.value);
                            if (found) setAmountInput(String(found.remainingAmount));
                          }}
                          className="phi-input mt-[var(--space-xs)] font-semibold"
                        >
                          {unpaidBills.map((b) => (
                            <option key={b.billId} value={b.billId}>
                              {formatPeriod(b.period)} — Sisa {formatRupiah(b.remainingAmount)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Nominal Bayar */}
                    <div>
                      <label
                        htmlFor="modal-pay-amount"
                        className="block text-[13px] font-semibold text-ink"
                      >
                        Nominal Bayar (Rp) — Boleh Cicil / Sebagian *
                      </label>
                      <input
                        id="modal-pay-amount"
                        name="amount"
                        type="number"
                        min={1}
                        max={targetMaxAmount}
                        required
                        autoFocus
                        inputMode="numeric"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="phi-input field-input mt-[var(--space-xs)] !text-[20px] font-bold tabular-nums"
                      />
                      <div className="mt-[var(--space-sm)] flex flex-wrap gap-[var(--space-xs)]">
                        <button
                          type="button"
                          onClick={() => setAmountInput(String(targetMaxAmount))}
                          className="btn-phi-chip border border-accent-border bg-accent-soft text-accent hover:bg-teal-100"
                        >
                          Lunasi ({formatRupiah(targetMaxAmount)})
                        </button>
                        {targetMaxAmount >= 10000 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAmountInput(
                                String(Math.round(targetMaxAmount / 2 / 1000) * 1000)
                              )
                            }
                            className="btn-phi-chip border border-gold-border bg-gold-bg text-gold-strong hover:bg-amber-100"
                          >
                            Cicil 50%
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-pay-method"
                          className="block text-[13px] font-semibold text-ink"
                        >
                          Metode Pembayaran
                        </label>
                        <select
                          id="modal-pay-method"
                          name="method"
                          value={method}
                          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                          className="phi-input mt-[var(--space-xs)] font-semibold"
                        >
                          <option value="tunai">Tunai</option>
                          <option value="transfer">Transfer Bank / QRIS</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="modal-pay-note"
                          className="block text-[13px] font-semibold text-ink"
                        >
                          Catatan (Opsional)
                        </label>
                        <input
                          id="modal-pay-note"
                          name="note"
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Contoh: Cicil tahap 1"
                          className="phi-input mt-[var(--space-xs)]"
                        />
                      </div>
                    </div>

                    <button type="submit" disabled={saving} className="btn-phi-primary w-full">
                      <Printer className="h-4 w-4" />
                      {saving ? 'Menyimpan...' : 'Simpan Pembayaran & Buka Struk 58mm'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Panel 2: Riwayat Pembayaran & Cetak Ulang Struk */}
            <div role="tabpanel" aria-labelledby={historyTabId} hidden={activeTab !== 'history'}>
              <div className="pt-[var(--space-md)]">
                {customerPayments.length === 0 ? (
                  <p className="phi-meta rounded-[var(--phi-radius-md)] border border-dashed border-[var(--border-control)] py-[var(--space-xl)] text-center">
                    Belum ada riwayat pembayaran untuk pelanggan ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {customerPayments.map((p) => (
                      <li
                        key={p.paymentId}
                        className="flex flex-wrap items-center justify-between gap-[var(--space-sm)] py-[var(--space-sm)]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-ink">
                            {p.receiptNo} • {formatPeriod(p.period)}
                          </p>
                          <p className="phi-meta">
                            {formatDateTimeId(p.paidAt)} • {p.collectorName}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-[var(--space-sm)]">
                          <div className="text-right">
                            <p className="text-[13px] font-bold text-accent tabular-nums">
                              {formatRupiah(p.amount)}
                            </p>
                            <span
                              className={`phi-overline ${
                                p.depositStatus === 'verified' ? 'text-accent' : 'text-gold'
                              }`}
                            >
                              {p.depositStatus === 'verified' ? 'Terverifikasi' : 'Menunggu setor'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(p)}
                            className="btn-phi-secondary !min-h-[36px] !py-[6px]"
                          >
                            <Printer className="h-3.5 w-3.5 text-accent" />
                            Struk
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
