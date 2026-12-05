import { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Droplets, Gift, Printer, QrCode, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Payment } from '../types';
import {
  OPENING_ARREARS_PERIOD,
  formatDateTimeId,
  formatNumber,
  formatPeriod,
  formatRupiah,
} from '../utils/format';
import { CustomerCardModal } from '../components/CustomerCardModal';
import { ReceiptModal } from '../components/ReceiptModal';

export function CustomerPortalPage() {
  const {
    session,
    settings,
    customers,
    bills,
    payments,
    pushEnabled,
    enablePushNotifications,
  } = useApp();

  const [cardOpen, setCardOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [pushMsg, setPushMsg] = useState<string>('');

  const handleEnablePush = async () => {
    const res = await enablePushNotifications();
    setPushMsg(res.message);
  };

  const customer = useMemo(
    () => customers.find((c) => c.customerCode === session?.customerCode) || null,
    [customers, session?.customerCode]
  );

  const myBills = useMemo(() => {
    if (!customer) return [];
    return bills
      .filter((b) => b.customerCode === customer.customerCode)
      .sort((a, b) => b.period.localeCompare(a.period));
  }, [bills, customer]);

  const myPayments = useMemo(() => {
    if (!customer) return [];
    return payments
      .filter((p) => p.customerCode === customer.customerCode)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }, [customer, payments]);

  if (!customer) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center">
        <p className="text-sm font-bold text-slate-800">Data pelanggan tidak ditemukan.</p>
      </div>
    );
  }

  const receiptBill = receiptPayment
    ? bills.find((b) => b.billId === receiptPayment.billId)
    : undefined;

  return (
    <div className="space-y-5">
      {/* Header Kartu Pelanggan */}
      <section className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-600 p-5 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full border border-amber-300 bg-amber-400/20 px-3 py-0.5 text-xs font-extrabold tracking-wider text-amber-100">
              ID PELANGGAN: {customer.customerCode}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold">{customer.name}</h1>
            <p className="text-xs text-emerald-50">{customer.address || settings.address}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1 text-xs font-semibold">
                <Droplets className="h-4 w-4 text-amber-200" />
                Meteran Terakhir: <strong>{formatNumber(customer.lastMeter)} m³</strong>
              </p>
              {customer.freeFirstMonth &&
                !customer.freeFirstMonthPeriod &&
                !myBills.some((b) => b.isFreeFirstMonth) && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-400/25 px-3 py-1 text-xs font-bold text-amber-50">
                    <Gift className="h-3.5 w-3.5" />
                    Promo Gratis 1 Bulan Pertama
                  </span>
                )}
            </div>
          </div>

          <div className="w-full rounded-2xl bg-white p-4 text-slate-900 shadow-sm sm:w-auto sm:min-w-[230px]">
            <p className="text-xs font-semibold text-slate-500">Status Tagihan Saat Ini</p>
            {customer.totalArrears > 0 ? (
              <>
                <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">
                  <AlertTriangle className="h-5 w-5" />
                  {formatRupiah(customer.totalArrears)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                  Total tunggakan belum lunas
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                  LUNAS
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-emerald-800">
                  Terima kasih, tidak ada tunggakan
                </p>
              </>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCardOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-300 bg-white px-4 py-2.5 text-xs font-extrabold text-emerald-950 shadow-xs hover:bg-amber-50"
          >
            <QrCode className="h-4 w-4 text-emerald-700" />
            Lihat &amp; Cetak Kartu Pelanggan QR
          </button>
          {!pushEnabled && (
            <button
              type="button"
              onClick={() => void handleEnablePush()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-emerald-700/60 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Bell className="h-4 w-4" />
              Aktifkan Notifikasi Tagihan
            </button>
          )}
        </div>
        {pushMsg && (
          <p className="mt-2.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-medium text-emerald-50">
            {pushMsg}
          </p>
        )}
      </section>

      {/* Riwayat Tagihan Bulanan */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-base font-extrabold text-emerald-950">Riwayat Tagihan Bulanan</h2>
        {myBills.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">Belum ada tagihan tercatat.</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="my-bills-caption"
            className="table-wrapper"
          >
            <table className="responsive-data-table stack-on-narrow text-xs">
              <caption id="my-bills-caption" className="visually-hidden">
                Riwayat tagihan air bulanan {customer.name}
              </caption>
              <thead>
                <tr className="bg-emerald-50 text-left font-bold text-emerald-950">
                  <th className="px-3 py-2.5">Bulan</th>
                  <th className="px-3 py-2.5 text-right">Kibik (Awal → Akhir)</th>
                  <th className="px-3 py-2.5 text-right">Pemakaian</th>
                  <th className="px-3 py-2.5 text-right">Total Tagihan</th>
                  <th className="px-3 py-2.5 text-right">Sudah Bayar</th>
                  <th className="px-3 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myBills.map((b) => (
                  <tr key={b.billId}>
                    <th scope="row" className="bg-white px-3 py-2.5 text-left font-bold text-emerald-950">
                      {formatPeriod(b.period)}
                    </th>
                    <td data-label="Angka Kibik" className="px-3 py-2.5 text-right tabular-nums">
                      {b.period === OPENING_ARREARS_PERIOD
                        ? 'Saldo awal'
                        : `${b.prevMeter} → ${b.currMeter} m³`}
                    </td>
                    <td data-label="Pemakaian" className="px-3 py-2.5 text-right tabular-nums">
                      {b.period === OPENING_ARREARS_PERIOD
                        ? 'Sisa tunggakan buku lama'
                        : b.isFreeFirstMonth
                          ? `${b.usage} m³ (Promo Gratis Bulan Pertama)`
                          : `${b.usage} m³ (${formatRupiah(b.usageCharge)} + Admin ${formatRupiah(b.adminFee)})`}
                    </td>
                    <td
                      data-label="Total Tagihan"
                      className="px-3 py-2.5 text-right font-bold tabular-nums"
                    >
                      {formatRupiah(b.totalBill)}
                    </td>
                    <td
                      data-label="Sudah Bayar"
                      className="px-3 py-2.5 text-right font-semibold text-emerald-700 tabular-nums"
                    >
                      {b.isFreeFirstMonth ? '-' : formatRupiah(b.paidAmount)}
                    </td>
                    <td data-label="Status" className="px-3 py-2.5 text-right">
                      <span
                        className={`inline-block rounded-lg px-2 py-1 text-[11px] font-extrabold ${
                          b.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'partial'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {b.isFreeFirstMonth
                          ? 'Lunas (Gratis Bln 1)'
                          : b.status === 'paid'
                            ? 'Lunas'
                            : b.status === 'partial'
                              ? `Cicil (Sisa ${formatRupiah(b.remainingAmount)})`
                              : 'Belum Bayar'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Riwayat Bukti Pembayaran */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-base font-extrabold text-emerald-950">Bukti Pembayaran Saya</h2>
        {myPayments.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">Belum ada pembayaran tercatat.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {myPayments.map((p) => (
              <li
                key={p.paymentId}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {formatPeriod(p.period)} • {p.receiptNo}
                  </p>
                  <p className="text-slate-500">
                    {formatDateTimeId(p.paidAt)} • Petugas: {p.collectorName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-emerald-800 tabular-nums">
                    {formatRupiah(p.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReceiptPayment(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Lihat Struk
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CustomerCardModal
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        customer={customer}
        bills={bills}
        settings={settings}
      />

      <ReceiptModal
        open={Boolean(receiptPayment)}
        onClose={() => setReceiptPayment(null)}
        data={
          receiptPayment
            ? {
                settings,
                customer,
                bill: receiptBill,
                payment: receiptPayment,
                remainingTotalArrears: customer.totalArrears,
              }
            : null
        }
      />
    </div>
  );
}
