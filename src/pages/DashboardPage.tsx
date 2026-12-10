import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  FileSpreadsheet,
  Gauge,
  Printer,
  QrCode,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatDateTimeId,
  formatPeriod,
  formatRupiah,
  getCurrentPeriod,
  parseQrPayload,
} from '../utils/format';
import { canExportReports, canVerifyDeposit } from '../utils/permissions';
import { QrScannerModal } from '../components/QrScannerModal';
import { ReceiptModal } from '../components/ReceiptModal';
import { CustomerCardModal } from '../components/CustomerCardModal';
import { MeterInputModal } from '../components/MeterInputModal';
import { PaymentModal } from '../components/PaymentModal';
import type { Customer, Payment } from '../types';

export function DashboardPage() {
  const { session, settings, customers, bills, payments } = useApp();

  const [quickQuery, setQuickQuery] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [meterCustomer, setMeterCustomer] = useState<Customer | null>(null);
  const [payCustomer, setPayCustomer] = useState<Customer | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [cardCustomer, setCardCustomer] = useState<Customer | null>(null);
  const [actionToast, setActionToast] = useState('');

  const currentPeriod = getCurrentPeriod();

  const stats = useMemo(() => {
    const activeCustomers = customers.filter((c) => c.active);
    const totalArrears = customers.reduce((sum, c) => sum + Math.max(0, c.totalArrears), 0);
    const arrearsCount = customers.filter((c) => c.totalArrears > 0).length;

    const verifiedCash = payments
      .filter((p) => p.depositStatus === 'verified')
      .reduce((sum, p) => sum + p.amount, 0);

    const pendingDeposits = payments.filter((p) => p.depositStatus === 'pending');
    const pendingDepositTotal = pendingDeposits.reduce((sum, p) => sum + p.amount, 0);

    const thisMonthBills = bills.filter((b) => b.period === currentPeriod);
    const thisMonthUsage = thisMonthBills.reduce((sum, b) => sum + b.usage, 0);

    return {
      activeCustomers: activeCustomers.length,
      totalArrears,
      arrearsCount,
      verifiedCash,
      pendingDepositCount: pendingDeposits.length,
      pendingDepositTotal,
      thisMonthRecorded: thisMonthBills.length,
      thisMonthUsage,
    };
  }, [bills, currentPeriod, customers, payments]);

  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.customerCode.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [customers, quickQuery]);

  const topArrearsCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.totalArrears > 0)
        .sort((a, b) => b.totalArrears - a.totalArrears)
        .slice(0, 5),
    [customers]
  );

  const recentPayments = useMemo(
    () => [...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt)).slice(0, 5),
    [payments]
  );

  const handleScanCustomerQr = (raw: string) => {
    const parsed = parseQrPayload(raw);
    if (parsed.kind === 'customer') {
      const exists = customers.find((c) => c.customerCode === parsed.customerCode);
      if (!exists) {
        throw new Error(`Pelanggan dengan kode ${parsed.customerCode} tidak ditemukan.`);
      }
      setQrOpen(false);
      setPayCustomer(exists);
      return;
    }
    throw new Error('Pindai QR pada Kartu Pelanggan untuk langsung membuka tagihan.');
  };

  if (!session) return null;

  const receiptCustomer = receiptPayment
    ? customers.find((c) => c.customerCode === receiptPayment.customerCode) || null
    : null;
  const receiptBill = receiptPayment
    ? bills.find((b) => b.billId === receiptPayment.billId)
    : undefined;

  return (
    <div className="space-y-[var(--space-lg)]">
      {/* Hero Fokus Utama — 1 Single Focal Point dengan Aksen #0F766E (14.6% Layar) */}
      <section className="surface-hero bg-accent p-[var(--space-lg)] text-accent-contrast shadow-[0_10px_26px_rgba(15,118,110,0.16)]">
        <div className="flex flex-col justify-between gap-[var(--space-md)] sm:flex-row sm:items-center">
          <div>
            <p className="phi-overline text-amber-200">
              Assalamu&apos;alaikum, {session.name}
            </p>
            <h1 className="mt-[var(--space-2xs)] text-[26px] leading-[34px] font-bold tracking-[-0.02em] text-white sm:text-[32px] sm:leading-[40px]">
              Pencarian &amp; Penagihan Cepat
            </h1>
            <p className="mt-[var(--space-xs)] max-w-[68ch] text-[13px] leading-[21px] text-teal-50">
              Ketik nama atau ID pelanggan, atau pindai QR kartu langsung di lapangan — tetap lancar
              saat offline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-gold-border bg-surface px-[var(--space-lg)] py-[var(--space-sm)] text-[13px] font-bold text-ink shadow-xs transition hover:bg-gold-bg"
          >
            <QrCode className="h-4 w-4 text-accent" />
            Scan QR Pelanggan
          </button>
        </div>

        <div className="relative mt-[var(--space-md)]">
          <Search className="pointer-events-none absolute top-1/2 left-[16px] h-4 w-4 -translate-y-1/2 text-accent" />
          <input
            type="search"
            enterKeyHint="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Cari cepat nama warga, ID (BH-001), atau blok rumah..."
            className="min-h-[42px] w-full rounded-[var(--phi-radius-md)] border-0 bg-surface py-[var(--space-sm)] pr-[var(--space-md)] pl-[42px] text-[16px] text-ink shadow-xs outline-none placeholder:text-ink-muted focus:ring-2 focus:ring-gold-border"
          />

          {quickResults.length > 0 && (
            <div className="mt-[var(--space-sm)] divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[var(--phi-radius-lg)] border border-[var(--border-subtle)] bg-surface text-ink shadow-lg">
              {quickResults.map((c) => (
                <div
                  key={c.customerCode}
                  className="flex flex-wrap items-center justify-between gap-[var(--space-sm)] p-[var(--space-md)] transition hover:bg-canvas"
                >
                  <div>
                    <p className="text-[16px] leading-[22px] font-semibold text-ink">
                      <span className="phi-overline mr-[var(--space-xs)] rounded-[var(--phi-radius-sm)] bg-accent-soft px-[6px] py-[2px] text-accent">
                        {c.customerCode}
                      </span>
                      {c.name}
                    </p>
                    <p className="phi-meta mt-[2px]">
                      Meter terakhir: <strong className="text-ink">{c.lastMeter} m³</strong> •
                      Tunggakan:{' '}
                      <strong className={c.totalArrears > 0 ? 'text-gold-strong' : 'text-accent'}>
                        {formatRupiah(c.totalArrears)}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-[var(--space-xs)]">
                    <button
                      type="button"
                      onClick={() => setMeterCustomer(c)}
                      className="btn-phi-secondary !min-h-[36px] !py-[6px]"
                    >
                      Kibik
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayCustomer(c)}
                      className="btn-phi-primary !min-h-[36px] !py-[6px]"
                    >
                      Bayar
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardCustomer(c)}
                      className="btn-phi-gold !min-h-[36px] !py-[6px]"
                    >
                      Kartu
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {actionToast && (
        <div
          role="status"
          className="flex items-start justify-between gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-ink"
        >
          <div className="flex items-start gap-[var(--space-sm)]">
            <CheckCircle2 className="mt-[2px] h-4 w-4 shrink-0 text-accent" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast('')}
            aria-label="Tutup pemberitahuan"
            className="rounded-[var(--phi-radius-sm)] p-[4px] text-accent hover:bg-teal-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Ringkasan KPI — Tonal Surface #FFFFFF + Gap 16px/26px */}
      <section className="grid grid-cols-2 gap-[var(--space-md)] lg:grid-cols-4 lg:gap-[var(--space-lg)]">
        <div className="surface-card p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <div className="flex items-center justify-between gap-[var(--space-xs)]">
            <span className="phi-overline text-ink-secondary">Pelanggan Aktif</span>
            <Users className="h-4 w-4 shrink-0 text-accent" />
          </div>
          <p className="phi-kpi-value mt-[var(--space-sm)] text-ink">{stats.activeCustomers}</p>
          <p className="phi-meta mt-[var(--space-2xs)]">
            {formatPeriod(currentPeriod)}: {stats.thisMonthRecorded} tercatat
          </p>
        </div>

        <div className="surface-card border-gold-border bg-surface p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <div className="flex items-center justify-between gap-[var(--space-xs)]">
            <span className="phi-overline text-gold-strong">Total Tunggakan</span>
            <AlertTriangle className="h-4 w-4 shrink-0 text-gold" />
          </div>
          <p className="mt-[var(--space-sm)] text-[20px] leading-[26px] font-bold tracking-[-0.02em] text-gold-strong tabular-nums sm:text-[26px] sm:leading-[34px]">
            {formatRupiah(stats.totalArrears)}
          </p>
          <p className="phi-meta mt-[var(--space-2xs)]">
            {stats.arrearsCount} pelanggan belum lunas
          </p>
        </div>

        <div className="surface-card p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <div className="flex items-center justify-between gap-[var(--space-xs)]">
            <span className="phi-overline text-ink-secondary">Kas Terverifikasi</span>
            <Wallet className="h-4 w-4 shrink-0 text-accent" />
          </div>
          <p className="mt-[var(--space-sm)] text-[20px] leading-[26px] font-bold tracking-[-0.02em] text-accent tabular-nums sm:text-[26px] sm:leading-[34px]">
            {formatRupiah(stats.verifiedCash)}
          </p>
          <p className="phi-meta mt-[var(--space-2xs)]">Masuk kas bendahara</p>
        </div>

        <div className="surface-card p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <div className="flex items-center justify-between gap-[var(--space-xs)]">
            <span className="phi-overline text-ink-secondary">Setoran Pending</span>
            <CheckCheck className="h-4 w-4 shrink-0 text-accent" />
          </div>
          <p className="mt-[var(--space-sm)] text-[20px] leading-[26px] font-bold tracking-[-0.02em] text-ink tabular-nums sm:text-[26px] sm:leading-[34px]">
            {formatRupiah(stats.pendingDepositTotal)}
          </p>
          <p className="phi-meta mt-[var(--space-2xs)]">
            {stats.pendingDepositCount} transaksi di penagih
          </p>
        </div>
      </section>

      {/* Pintasan Cepat */}
      <section className="grid grid-cols-2 gap-[var(--space-md)] sm:grid-cols-4">
        <Link
          to="/customers"
          className="surface-card flex items-center gap-[var(--space-sm)] p-[var(--space-md)] transition hover:border-accent-border hover:bg-accent-soft/40"
        >
          <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[var(--phi-radius-md)] bg-accent-soft text-accent">
            <Users className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">Data Pelanggan</p>
            <p className="phi-meta truncate">Kibik, bayar &amp; kartu</p>
          </div>
        </Link>

        <Link
          to="/customers?filter=unrecorded"
          className="surface-card flex items-center gap-[var(--space-sm)] p-[var(--space-md)] transition hover:border-gold-border hover:bg-gold-bg/50"
        >
          <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[var(--phi-radius-md)] bg-gold-bg text-gold">
            <Gauge className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">Belum Catat</p>
            <p className="phi-meta truncate">
              {Math.max(0, stats.activeCustomers - stats.thisMonthRecorded)} rumah bulan ini
            </p>
          </div>
        </Link>

        {canVerifyDeposit(session.role) && (
          <Link
            to="/deposits"
            className="surface-card flex items-center gap-[var(--space-sm)] p-[var(--space-md)] transition hover:border-accent-border hover:bg-accent-soft/40"
          >
            <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[var(--phi-radius-md)] bg-subtle text-ink">
              <CheckCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-ink">Setoran Penagih</p>
              <p className="phi-meta truncate">{stats.pendingDepositCount} menunggu</p>
            </div>
          </Link>
        )}

        {canExportReports(session.role) && (
          <Link
            to="/reports"
            className="surface-card flex items-center gap-[var(--space-sm)] p-[var(--space-md)] transition hover:border-accent-border hover:bg-accent-soft/40"
          >
            <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[var(--phi-radius-md)] bg-accent-soft text-accent">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-ink">Export Excel</p>
              <p className="phi-meta truncate">Tabel &amp; tunggakan</p>
            </div>
          </Link>
        )}
      </section>

      {/* Golden Ratio Desktop Grid (61.8% Kolom Utama : 38.2% Kolom Pendukung, gap 26px) */}
      <div className="phi-grid-golden">
        {/* Kolom Utama 61.8%: Pelanggan Menunggak */}
        <section className="surface-card-padded">
          <div className="mb-[var(--space-md)] flex items-center justify-between gap-[var(--space-sm)]">
            <h2 className="phi-h2">Pelanggan Menunggak</h2>
            <Link
              to="/customers?filter=arrears"
              className="btn-phi-ghost !min-h-[34px] !px-[10px] !py-[6px]"
            >
              Semua <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {topArrearsCustomers.length === 0 ? (
            <p className="phi-meta py-[var(--space-xl)] text-center">
              Alhamdulillah, tidak ada tunggakan saat ini.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {topArrearsCustomers.map((c) => (
                <li
                  key={c.customerCode}
                  className="flex items-center justify-between gap-[var(--space-sm)] py-[var(--space-sm)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[16px] leading-[22px] font-semibold text-ink">
                      <span className="phi-overline mr-[var(--space-xs)] rounded-[var(--phi-radius-sm)] bg-accent-soft px-[6px] py-[2px] text-accent">
                        {c.customerCode}
                      </span>
                      {c.name}
                    </p>
                    <p className="phi-meta mt-[2px]">
                      Meter terakhir: {c.lastMeter} m³ (
                      {c.lastPeriod ? formatPeriod(c.lastPeriod) : 'Meter awal'})
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-[var(--space-sm)]">
                    <span className="rounded-[var(--phi-radius-sm)] border border-gold-border bg-gold-bg px-[10px] py-[4px] text-[13px] font-bold text-gold-strong tabular-nums">
                      {formatRupiah(c.totalArrears)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPayCustomer(c)}
                      className="btn-phi-primary !min-h-[36px] !py-[6px]"
                    >
                      Tagih
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Kolom Pendukung 38.2%: Pembayaran Terbaru */}
        <section className="surface-card-padded">
          <div className="mb-[var(--space-md)] flex items-center justify-between gap-[var(--space-sm)]">
            <h2 className="phi-h2">Pembayaran Terbaru</h2>
            <Link
              to="/customers"
              className="btn-phi-ghost !min-h-[34px] !px-[10px] !py-[6px]"
            >
              Pelanggan <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentPayments.length === 0 ? (
            <p className="phi-meta py-[var(--space-xl)] text-center">
              Belum ada pembayaran tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {recentPayments.map((p) => (
                <li
                  key={p.paymentId}
                  className="flex items-center justify-between gap-[var(--space-sm)] py-[var(--space-sm)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-ink">{p.customerName}</p>
                    <p className="phi-meta truncate">
                      {formatPeriod(p.period)} • {formatDateTimeId(p.paidAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-[var(--space-xs)]">
                    <div className="text-right">
                      <p className="text-[13px] font-bold text-accent tabular-nums">
                        {formatRupiah(p.amount)}
                      </p>
                      <span
                        className={`phi-overline ${
                          p.depositStatus === 'verified' ? 'text-accent' : 'text-gold'
                        }`}
                      >
                        {p.depositStatus === 'verified' ? 'Verifikasi' : 'Pending'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptPayment(p)}
                      title="Cetak / Kirim Struk"
                      aria-label={`Cetak struk ${p.customerName}`}
                      className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-subtle text-ink-secondary transition hover:bg-accent-soft hover:text-accent"
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <MeterInputModal
        open={Boolean(meterCustomer)}
        onClose={() => setMeterCustomer(null)}
        customer={meterCustomer}
        onSaved={(savedBill, cust) => {
          setActionToast(
            savedBill.isFreeFirstMonth
              ? `Meteran ${cust.name} (${formatPeriod(savedBill.period)}) tersimpan: ${savedBill.usage} m³ — Tagihan Rp 0 (Lunas, Gratis 1 Bulan Pertama).`
              : `Tagihan ${cust.name} (${formatPeriod(savedBill.period)}) tersimpan: pemakaian ${savedBill.usage} m³, total ${formatRupiah(savedBill.totalBill)}.`
          );
        }}
        onSavedAndPay={(cust) => {
          setMeterCustomer(null);
          setPayCustomer(cust);
        }}
        onDeleted={(deletedBill, cust) => {
          setActionToast(
            `Tagihan ${cust.name} (${formatPeriod(deletedBill.period)}) dibatalkan. Meteran & tunggakan pelanggan sudah dirapikan otomatis.`
          );
        }}
      />

      <PaymentModal
        open={Boolean(payCustomer)}
        onClose={() => setPayCustomer(null)}
        customer={payCustomer}
        onOpenReceipt={(payment) => {
          setPayCustomer(null);
          setReceiptPayment(payment);
        }}
        onOpenMeter={(cust) => {
          setPayCustomer(null);
          setMeterCustomer(cust);
        }}
        onOpenCard={(cust) => {
          setPayCustomer(null);
          setCardCustomer(cust);
        }}
      />

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScan={handleScanCustomerQr}
        title="Scan QR Kartu Pelanggan"
        subtitle="Arahkan ke QR di kartu pelanggan untuk langsung membuka popup tagihan & pembayaran."
        contextHint="customer"
      />

      <ReceiptModal
        open={Boolean(receiptPayment && receiptCustomer)}
        onClose={() => setReceiptPayment(null)}
        data={
          receiptPayment && receiptCustomer
            ? {
                settings,
                customer: receiptCustomer,
                bill: receiptBill,
                payment: receiptPayment,
                remainingTotalArrears: receiptCustomer.totalArrears,
              }
            : null
        }
      />

      <CustomerCardModal
        open={Boolean(cardCustomer)}
        onClose={() => setCardCustomer(null)}
        customer={cardCustomer}
        bills={bills}
        settings={settings}
      />
    </div>
  );
}
