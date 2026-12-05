import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  QrCode,
  Search,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Payment, PaymentMethod } from '../types';
import {
  OPENING_ARREARS_PERIOD,
  formatDateTimeId,
  formatPeriod,
  formatRupiah,
  parseQrPayload,
} from '../utils/format';
import { QrScannerModal } from '../components/QrScannerModal';
import { ReceiptModal } from '../components/ReceiptModal';
import { CustomerCardModal } from '../components/CustomerCardModal';

export function PaymentsPage() {
  const { settings, customers, bills, payments, recordPayment } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>(searchParams.get('customer') || '');
  const [payMode, setPayMode] = useState<'auto_oldest' | 'specific'>('auto_oldest');
  const [selectedBillId, setSelectedBillId] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [method, setMethod] = useState<PaymentMethod>('tunai');
  const [note, setNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<Payment | null>(null);
  const [cardOpen, setCardOpen] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.customerCode.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalArrears - a.totalArrears);
  }, [customers, query]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.customerCode === selectedCode) || null,
    [customers, selectedCode]
  );

  const unpaidBills = useMemo(() => {
    if (!selectedCustomer) return [];
    return bills
      .filter((b) => b.customerCode === selectedCustomer.customerCode && b.remainingAmount > 0)
      .sort((a, b) => a.period.localeCompare(b.period));
  }, [bills, selectedCustomer]);

  const customerPayments = useMemo(() => {
    if (!selectedCustomer) return [];
    return payments
      .filter((p) => p.customerCode === selectedCustomer.customerCode)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }, [payments, selectedCustomer]);

  useEffect(() => {
    if (unpaidBills.length > 0) {
      setSelectedBillId(unpaidBills[0].billId);
      setAmountInput(String(selectedCustomer?.totalArrears || unpaidBills[0].remainingAmount));
    } else {
      setSelectedBillId('');
      setAmountInput('');
    }
    setErrorMsg('');
    setNote('');
  }, [selectedCode, unpaidBills.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const targetMaxAmount = useMemo(() => {
    if (payMode === 'specific') {
      return unpaidBills.find((b) => b.billId === selectedBillId)?.remainingAmount || 0;
    }
    return unpaidBills.reduce((sum, b) => sum + b.remainingAmount, 0);
  }, [payMode, selectedBillId, unpaidBills]);

  const selectCustomer = (code: string) => {
    setSelectedCode(code);
    setSearchParams({ customer: code });
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const created = await recordPayment({
        customerCode: selectedCustomer.customerCode,
        billId: payMode === 'specific' ? selectedBillId : undefined,
        amount: Number(amountInput),
        method,
        note,
        allocateOldest: payMode === 'auto_oldest',
      });
      if (created.length > 0) {
        setActiveReceipt(created[created.length - 1]);
      }
      setNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleScanQr = (raw: string) => {
    const parsed = parseQrPayload(raw);
    if (parsed.kind === 'customer') {
      const found = customers.find((c) => c.customerCode === parsed.customerCode);
      if (!found) throw new Error(`Pelanggan ${parsed.customerCode} tidak ditemukan.`);
      selectCustomer(found.customerCode);
      setQrOpen(false);
      return;
    }
    throw new Error('Pindai QR pada Kartu Pelanggan untuk langsung mencatat pembayaran.');
  };

  const receiptCustomer = activeReceipt
    ? customers.find((c) => c.customerCode === activeReceipt.customerCode) || null
    : null;
  const receiptBill = activeReceipt
    ? bills.find((b) => b.billId === activeReceipt.billId)
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950">Pembayaran &amp; Cetak Struk</h1>
          <p className="text-xs text-slate-600">
            Mendukung bayar lunas, cicil sebagian, pelunasan tunggakan otomatis, struk Bluetooth
            58mm, dan cetak Kartu Pelanggan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
        >
          <QrCode className="h-4 w-4" />
          Scan Kartu QR Pelanggan
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Kiri: Pilih Pelanggan */}
        <section className="space-y-3 rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs lg:col-span-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-emerald-600" />
            <input
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama / ID pelanggan..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div className="max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
            {filteredCustomers.map((c) => {
              const selected = c.customerCode === selectedCode;
              return (
                <button
                  key={c.customerCode}
                  type="button"
                  onClick={() => selectCustomer(c.customerCode)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                    selected
                      ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                      : 'border-slate-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-emerald-950">
                      <span className="mr-1.5 text-xs text-emerald-700">{c.customerCode}</span>
                      {c.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{c.address || '-'}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-1 text-xs font-extrabold ${
                      c.totalArrears > 0
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {c.totalArrears > 0 ? formatRupiah(c.totalArrears) : 'Lunas'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Kanan: Detail Tagihan, Form Bayar, Riwayat & Cetak */}
        <section className="space-y-4 lg:col-span-7">
          {!selectedCustomer ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-200/80 bg-white py-16 text-center shadow-xs">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                <Wallet className="h-7 w-7" />
              </div>
              <h2 className="text-base font-bold text-emerald-950">
                Pilih Pelanggan untuk Mencatat Pembayaran
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Ketik nama di daftar sebelah kiri atau pindai QR pada Kartu Pelanggan untuk langsung
                menagih dan mencetak struk 58mm.
              </p>
            </div>
          ) : (
            <>
              {/* Header Pelanggan + Total Tunggakan + Cetak Kartu QR */}
              <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-extrabold text-white">
                      {selectedCustomer.customerCode}
                    </span>
                    <h2 className="mt-1 text-lg font-extrabold text-emerald-950">
                      {selectedCustomer.name}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {selectedCustomer.address || '-'} • Meter terakhir: {selectedCustomer.lastMeter}{' '}
                      m³
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="text-right">
                      <p className="text-[11px] font-semibold text-slate-500">Total Tunggakan</p>
                      <p
                        className={`text-xl font-extrabold tabular-nums ${
                          selectedCustomer.totalArrears > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatRupiah(selectedCustomer.totalArrears)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCardOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Cetak Kartu Pelanggan
                    </button>
                  </div>
                </div>
              </div>

              {/* Form Pembayaran */}
              <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
                <h3 className="mb-3 text-sm font-extrabold text-emerald-950">
                  Catat Pembayaran Baru
                </h3>

                {unpaidBills.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Seluruh tagihan pelanggan ini sudah LUNAS. Tidak ada sisa tunggakan.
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

                    {/* Mode Alokasi */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayMode('auto_oldest');
                          setAmountInput(String(selectedCustomer.totalArrears));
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
                        <label htmlFor="select-bill" className="block text-xs font-bold text-slate-700">
                          Pilih Bulan Tagihan
                        </label>
                        <select
                          id="select-bill"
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

                    {/* Nominal Pembayaran + Tombol Cepat */}
                    <div>
                      <label htmlFor="pay-amount" className="block text-xs font-bold text-slate-700">
                        Nominal Bayar (Rp) — Boleh Cicil / Sebagian *
                      </label>
                      <input
                        id="pay-amount"
                        type="number"
                        min={1}
                        max={targetMaxAmount}
                        required
                        inputMode="numeric"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="field-input mt-1 w-full rounded-xl border-2 border-emerald-300 px-4 py-2.5 text-xl font-extrabold text-emerald-950 tabular-nums outline-none focus:border-emerald-600"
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
                              setAmountInput(String(Math.round(targetMaxAmount / 2 / 1000) * 1000))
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
                        <label htmlFor="pay-method" className="block text-xs font-bold text-slate-700">
                          Metode Pembayaran
                        </label>
                        <select
                          id="pay-method"
                          value={method}
                          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                        >
                          <option value="tunai">Tunai</option>
                          <option value="transfer">Transfer Bank / QRIS</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="pay-note" className="block text-xs font-bold text-slate-700">
                          Catatan (Opsional)
                        </label>
                        <input
                          id="pay-note"
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Contoh: Cicil tahap 1"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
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

              {/* Riwayat Pembayaran Pelanggan */}
              <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
                <h3 className="mb-3 text-sm font-extrabold text-emerald-950">
                  Riwayat Pembayaran ({customerPayments.length})
                </h3>
                {customerPayments.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Belum ada riwayat pembayaran untuk pelanggan ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {customerPayments.map((p) => (
                      <li
                        key={p.paymentId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {p.receiptNo} • {formatPeriod(p.period)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatDateTimeId(p.paidAt)} • Penagih: {p.collectorName}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-emerald-800">
                            {formatRupiah(p.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(p)}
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
            </>
          )}
        </section>
      </div>

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScan={handleScanQr}
        title="Scan QR Kartu Pelanggan"
        contextHint="customer"
      />

      <ReceiptModal
        open={Boolean(activeReceipt && receiptCustomer)}
        onClose={() => setActiveReceipt(null)}
        data={
          activeReceipt && receiptCustomer
            ? {
                settings,
                customer: receiptCustomer,
                bill: receiptBill,
                payment: activeReceipt,
                remainingTotalArrears: receiptCustomer.totalArrears,
              }
            : null
        }
      />

      <CustomerCardModal
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        customer={selectedCustomer}
        bills={bills}
        settings={settings}
      />
    </div>
  );
}
