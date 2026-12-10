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
      <div className="surface-card-padded py-[var(--space-xl)] text-center">
        <p className="phi-h3">Data pelanggan tidak ditemukan.</p>
      </div>
    );
  }

  const receiptBill = receiptPayment
    ? bills.find((b) => b.billId === receiptPayment.billId)
    : undefined;

  return (
    <div className="space-y-[var(--space-lg)]">
      {/* Header Kartu Pelanggan — Hero Accent #0F766E */}
      <section className="surface-hero bg-accent p-[var(--space-lg)] text-accent-contrast shadow-[0_10px_26px_rgba(15,118,110,0.16)]">
        <div className="flex flex-wrap items-start justify-between gap-[var(--space-md)]">
          <div>
            <span className="phi-overline inline-block rounded-full border border-gold-border bg-white/15 px-[10px] py-[4px] text-amber-100">
              ID PELANGGAN: {customer.customerCode}
            </span>
            <h1 className="mt-[var(--space-sm)] text-[26px] leading-[34px] font-bold tracking-[-0.02em] text-white">
              {customer.name}
            </h1>
            <p className="mt-[2px] text-[13px] text-teal-50">
              {customer.address || settings.address}
            </p>
            <div className="mt-[var(--space-sm)] flex flex-wrap items-center gap-[var(--space-xs)]">
              <p className="inline-flex items-center gap-[6px] rounded-[var(--phi-radius-md)] bg-white/15 px-[10px] py-[6px] text-[13px] font-semibold">
                <Droplets className="h-4 w-4 text-amber-200" />
                Meteran Terakhir: <strong>{formatNumber(customer.lastMeter)} m³</strong>
              </p>
              {customer.freeFirstMonth &&
                !customer.freeFirstMonthPeriod &&
                !myBills.some((b) => b.isFreeFirstMonth) && (
                  <span className="inline-flex items-center gap-[6px] rounded-[var(--phi-radius-md)] border border-gold-border bg-amber-400/20 px-[10px] py-[6px] text-[13px] font-semibold text-amber-50">
                    <Gift className="h-4 w-4" />
                    Promo Gratis 1 Bulan Pertama
                  </span>
                )}
            </div>
          </div>

          <div className="w-full rounded-[var(--phi-radius-lg)] bg-surface p-[var(--space-md)] text-ink shadow-xs sm:w-auto sm:min-w-[240px]">
            <p className="phi-overline text-ink-secondary">Status Tagihan Saat Ini</p>
            {customer.totalArrears > 0 ? (
              <>
                <p className="phi-kpi-value mt-[var(--space-xs)] flex items-center gap-[6px] text-gold-strong">
                  <AlertTriangle className="h-5 w-5 text-gold" />
                  {formatRupiah(customer.totalArrears)}
                </p>
                <p className="phi-meta mt-[2px]">Total tunggakan belum lunas</p>
              </>
            ) : (
              <>
                <p className="phi-kpi-value mt-[var(--space-xs)] flex items-center gap-[6px] text-accent">
                  <CheckCircle2 className="h-5 w-5" />
                  LUNAS
                </p>
                <p className="phi-meta mt-[2px]">Terima kasih, tidak ada tunggakan</p>
              </>
            )}
          </div>
        </div>

        <div className="mt-[var(--space-md)] flex flex-wrap gap-[var(--space-sm)]">
          <button
            type="button"
            onClick={() => setCardOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-[var(--space-xs)] rounded-[var(--phi-radius-md)] border border-gold-border bg-surface px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-bold text-ink shadow-xs transition hover:bg-gold-bg"
          >
            <QrCode className="h-4 w-4 text-accent" />
            Lihat &amp; Cetak Kartu Pelanggan QR
          </button>
          {!pushEnabled && (
            <button
              type="button"
              onClick={() => void handleEnablePush()}
              className="inline-flex min-h-[42px] items-center gap-[var(--space-xs)] rounded-[var(--phi-radius-md)] border border-white/35 bg-white/10 px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-white transition hover:bg-white/20"
            >
              <Bell className="h-4 w-4" />
              Aktifkan Notifikasi Tagihan
            </button>
          )}
        </div>
        {pushMsg && (
          <p className="mt-[var(--space-sm)] rounded-[var(--phi-radius-md)] bg-white/15 px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-medium text-teal-50">
            {pushMsg}
          </p>
        )}
      </section>

      {/* Riwayat Tagihan Bulanan */}
      <section className="surface-card-padded">
        <h2 className="phi-h2 mb-[var(--space-md)]">Riwayat Tagihan Bulanan</h2>
        {myBills.length === 0 ? (
          <p className="phi-meta py-[var(--space-xl)] text-center">Belum ada tagihan tercatat.</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="my-bills-caption"
            className="table-wrapper"
          >
            <table className="responsive-data-table stack-on-narrow text-[13px]">
              <caption id="my-bills-caption" className="visually-hidden">
                Riwayat tagihan air bulanan {customer.name}
              </caption>
              <thead>
                <tr className="bg-subtle text-left font-semibold text-ink">
                  <th className="px-[var(--space-md)] py-[var(--space-sm)]">Bulan</th>
                  <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                    Kibik (Awal → Akhir)
                  </th>
                  <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">Pemakaian</th>
                  <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                    Total Tagihan
                  </th>
                  <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                    Sudah Bayar
                  </th>
                  <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {myBills.map((b) => (
                  <tr key={b.billId} className="hover:bg-canvas">
                    <th
                      scope="row"
                      className="bg-surface px-[var(--space-md)] py-[var(--space-sm)] text-left font-semibold text-ink"
                    >
                      {formatPeriod(b.period)}
                    </th>
                    <td
                      data-label="Angka Kibik"
                      className="px-[var(--space-md)] py-[var(--space-sm)] text-right tabular-nums"
                    >
                      {b.period === OPENING_ARREARS_PERIOD
                        ? 'Saldo awal'
                        : `${b.prevMeter} → ${b.currMeter} m³`}
                    </td>
                    <td
                      data-label="Pemakaian"
                      className="px-[var(--space-md)] py-[var(--space-sm)] text-right tabular-nums"
                    >
                      {b.period === OPENING_ARREARS_PERIOD
                        ? 'Sisa tunggakan buku lama'
                        : b.isFreeFirstMonth
                          ? `${b.usage} m³ (Promo Gratis Bulan Pertama)`
                          : `${b.usage} m³ (${formatRupiah(b.usageCharge)} + Admin ${formatRupiah(b.adminFee)})`}
                    </td>
                    <td
                      data-label="Total Tagihan"
                      className="px-[var(--space-md)] py-[var(--space-sm)] text-right font-bold tabular-nums"
                    >
                      {formatRupiah(b.totalBill)}
                    </td>
                    <td
                      data-label="Sudah Bayar"
                      className="px-[var(--space-md)] py-[var(--space-sm)] text-right font-semibold text-accent tabular-nums"
                    >
                      {b.isFreeFirstMonth ? '-' : formatRupiah(b.paidAmount)}
                    </td>
                    <td data-label="Status" className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                      <span
                        className={`inline-block rounded-[var(--phi-radius-sm)] border px-[10px] py-[4px] font-semibold ${
                          b.status === 'paid'
                            ? 'border-accent-border bg-accent-soft text-accent'
                            : b.status === 'partial'
                              ? 'border-gold-border bg-gold-bg text-gold-strong'
                              : 'border-red-200 bg-red-50 text-red-700'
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
      <section className="surface-card-padded">
        <h2 className="phi-h2 mb-[var(--space-md)]">Bukti Pembayaran Saya</h2>
        {myPayments.length === 0 ? (
          <p className="phi-meta py-[var(--space-xl)] text-center">Belum ada pembayaran tercatat.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {myPayments.map((p) => (
              <li
                key={p.paymentId}
                className="flex flex-wrap items-center justify-between gap-[var(--space-sm)] py-[var(--space-sm)] text-[13px]"
              >
                <div>
                  <p className="font-bold text-ink">
                    {formatPeriod(p.period)} • {p.receiptNo}
                  </p>
                  <p className="phi-meta">
                    {formatDateTimeId(p.paidAt)} • Petugas: {p.collectorName}
                  </p>
                </div>
                <div className="flex items-center gap-[var(--space-sm)]">
                  <span className="font-bold text-accent tabular-nums">
                    {formatRupiah(p.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReceiptPayment(p)}
                    className="btn-phi-secondary !min-h-[36px] !py-[6px]"
                  >
                    <Printer className="h-3.5 w-3.5 text-accent" />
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
