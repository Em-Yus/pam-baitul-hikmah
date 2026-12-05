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
        <div className="space-y-4">
          {/* Ringkasan Pelanggan + Pintasan Cepat */}
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-amber-50/70 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-extrabold text-white">
                  {liveCustomer.customerCode}
                </span>
                <p className="mt-1 truncate text-base font-extrabold text-emerald-950">
                  {liveCustomer.name}
                </p>
                <p className="truncate text-[11px] text-slate-600">
                  {liveCustomer.address || '-'} • Meter terakhir: {liveCustomer.lastMeter} m³
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-slate-500">Total Tunggakan</p>
                <p
                  className={`text-lg font-extrabold tabular-nums ${
                    liveCustomer.totalArrears > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {formatRupiah(liveCustomer.totalArrears)}
                </p>
              </div>
            </div>

            {(onOpenMeter || onOpenCard) && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-emerald-200/70 pt-2.5">
                {onOpenMeter && (
                  <button
                    type="button"
                    onClick={() => onOpenMeter(liveCustomer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-50"
                  >
                    <Gauge className="h-3.5 w-3.5 text-emerald-700" />
                    Input Kibik
                  </button>
                )}
                {onOpenCard && (
                  <button
                    type="button"
                    onClick={() => onOpenCard(liveCustomer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-50"
                  >
                    <QrCode className="h-3.5 w-3.5 text-amber-700" />
                    Kartu Pelanggan
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Tab Bar Aksesibel: Bayar Tagihan vs Riwayat & Struk */}
          <div>
            <div
              role="tablist"
              aria-label="Pilihan tampilan pembayaran pelanggan"
              onKeyDown={handleTabKeyDown}
              className="flex border-b border-slate-200"
            >
              <button
                ref={payTabRef}
                id={payTabId}
                type="button"
                role="tab"
                aria-selected={activeTab === 'pay'}
                tabIndex={activeTab === 'pay' ? 0 : -1}
                onClick={() => setActiveTab('pay')}
                className="relative flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:text-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 aria-selected:text-emerald-900 aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-emerald-600 aria-selected:after:content-['']"
              >
                <Wallet className="h-4 w-4" />
                <span>Bayar Tagihan</span>
                {unpaidBills.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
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
                className="relative flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:text-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 aria-selected:text-emerald-900 aria-selected:after:absolute aria-selected:after:inset-x-0 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-emerald-600 aria-selected:after:content-['']"
              >
                <History className="h-4 w-4" />
                <span>Riwayat Struk ({customerPayments.length})</span>
              </button>
            </div>

            {/* Panel 1: Form Bayar Tagihan */}
            <div role="tabpanel" aria-labelledby={payTabId} hidden={activeTab !== 'pay'}>
              <div className="pt-4">
                {unpaidBills.length === 0 ? (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      <span>Seluruh tagihan pelanggan ini sudah LUNAS. Tidak ada sisa tunggakan.</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {onOpenMeter && (
                        <button
                          type="button"
                          onClick={() => onOpenMeter(liveCustomer)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <Gauge className="h-3.5 w-3.5" />
                          Catat Kibik Bulan Baru
                        </button>
                      )}
                      {customerPayments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('history')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Lihat Riwayat Struk ({customerPayments.length})
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handlePaySubmit(e)} className="space-y-4">
                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {/* Daftar Tagihan Belum Lunas */}
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-slate-600">Rincian Tagihan Belum Lunas:</p>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                        {unpaidBills.map((b) => (
                          <div
                            key={b.billId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-bold text-emerald-950">
                                {formatPeriod(b.period)}{' '}
                                <span className="font-normal text-slate-500">
                                  {b.period === OPENING_ARREARS_PERIOD
                                    ? '(Saldo buku lama)'
                                    : `(${b.prevMeter}→${b.currMeter} m³ • pakai ${b.usage} m³)`}
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-600">
                                Tagihan {formatRupiah(b.totalBill)} • Sudah bayar{' '}
                                {formatRupiah(b.paidAmount)}
                              </p>
                            </div>
                            <span className="font-extrabold text-amber-800 tabular-nums">
                              Sisa {formatRupiah(b.remainingAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Mode Alokasi */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayMode('auto_oldest');
                          setAmountInput(String(liveCustomer.totalArrears));
                        }}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          payMode === 'auto_oldest'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 text-slate-600'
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
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          payMode === 'specific'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        Pilih Bulan Tertentu
                      </button>
                    </div>

                    {payMode === 'specific' && (
                      <div>
                        <label
                          htmlFor="modal-select-bill"
                          className="block text-xs font-bold text-slate-700"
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
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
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
                        className="block text-xs font-bold text-slate-700"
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
                        className="field-input mt-1 w-full rounded-xl border-2 border-emerald-300 px-3.5 py-2.5 text-xl font-extrabold text-emerald-950 tabular-nums outline-none focus:border-emerald-600"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAmountInput(String(targetMaxAmount))}
                          className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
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
                            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                          >
                            Cicil 50%
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="modal-pay-method"
                          className="block text-xs font-bold text-slate-700"
                        >
                          Metode Pembayaran
                        </label>
                        <select
                          id="modal-pay-method"
                          name="method"
                          value={method}
                          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                        >
                          <option value="tunai">Tunai</option>
                          <option value="transfer">Transfer Bank / QRIS</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="modal-pay-note"
                          className="block text-xs font-bold text-slate-700"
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
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Printer className="h-4 w-4" />
                      {saving ? 'Menyimpan...' : 'Simpan Pembayaran & Buka Struk 58mm'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Panel 2: Riwayat Pembayaran & Cetak Ulang Struk */}
            <div role="tabpanel" aria-labelledby={historyTabId} hidden={activeTab !== 'history'}>
              <div className="pt-4">
                {customerPayments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                    Belum ada riwayat pembayaran untuk pelanggan ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {customerPayments.map((p) => (
                      <li
                        key={p.paymentId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">
                            {p.receiptNo} • {formatPeriod(p.period)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatDateTimeId(p.paidAt)} • {p.collectorName}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p className="text-xs font-extrabold text-emerald-800 tabular-nums">
                              {formatRupiah(p.amount)}
                            </p>
                            <span
                              className={`text-[10px] font-bold ${
                                p.depositStatus === 'verified'
                                  ? 'text-emerald-600'
                                  : 'text-amber-600'
                              }`}
                            >
                              {p.depositStatus === 'verified' ? 'Terverifikasi' : 'Menunggu setor'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                          >
                            <Printer className="h-3.5 w-3.5" />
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
