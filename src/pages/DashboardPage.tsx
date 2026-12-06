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
    <div className="space-y-6">
      {/* Hero Pencarian Instan + Scan QR Lapangan */}
      <section className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-600 p-5 text-white shadow-md">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold tracking-wider text-amber-200 uppercase">
              Assalamu&apos;alaikum, {session.name}
            </p>
            <h1 className="mt-0.5 text-xl font-extrabold sm:text-2xl">
              Pencarian &amp; Penagihan Cepat
            </h1>
            <p className="mt-0.5 text-xs text-emerald-50">
              Ketik nama/ID pelanggan atau pindai QR kartu langsung di lapangan — tetap lancar saat
              offline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-white px-4 py-3 text-sm font-extrabold text-emerald-950 shadow-sm transition hover:bg-amber-50"
          >
            <QrCode className="h-5 w-5 text-emerald-700" />
            Scan QR Pelanggan
          </button>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-emerald-700" />
          <input
            type="search"
            enterKeyHint="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Cari cepat nama warga, ID (BH-001), atau blok rumah..."
            className="w-full rounded-2xl border-0 bg-white py-3.5 pr-4 pl-11 text-sm font-medium text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-amber-300"
          />

          {quickResults.length > 0 && (
            <div className="mt-2 divide-y divide-emerald-100 overflow-hidden rounded-2xl border border-emerald-200 bg-white text-slate-800 shadow-lg">
              {quickResults.map((c) => (
                <div
                  key={c.customerCode}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-emerald-50/50"
                >
                  <div>
                    <p className="text-sm font-bold text-emerald-950">
                      <span className="mr-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-900">
                        {c.customerCode}
                      </span>
                      {c.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Meter terakhir: <strong>{c.lastMeter} m³</strong> • Tunggakan:{' '}
                      <strong className={c.totalArrears > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                        {formatRupiah(c.totalArrears)}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMeterCustomer(c)}
                      className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-200"
                    >
                      Input Kibik
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayCustomer(c)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Bayar
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardCustomer(c)}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                    >
                      Kartu QR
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
          className="flex items-start justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950 shadow-xs"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast('')}
            aria-label="Tutup pemberitahuan"
            className="rounded-lg p-0.5 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Ringkasan KPI */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pelanggan Aktif</span>
            <Users className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-950">{stats.activeCustomers}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Dicatat {formatPeriod(currentPeriod)}: {stats.thisMonthRecorded} rumah
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Tunggakan</span>
            <AlertTriangle className="h-4.5 w-4.5 text-amber-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-amber-800 sm:text-2xl">
            {formatRupiah(stats.totalArrears)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Dari {stats.arrearsCount} pelanggan belum lunas
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Kas Terverifikasi</span>
            <Wallet className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-emerald-800 sm:text-2xl">
            {formatRupiah(stats.verifiedCash)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Sudah masuk pembukuan bendahara</p>
        </div>

        <div className="rounded-2xl border border-teal-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Setoran Pending</span>
            <CheckCheck className="h-4.5 w-4.5 text-teal-600" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-teal-900 sm:text-2xl">
            {formatRupiah(stats.pendingDepositTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {stats.pendingDepositCount} transaksi di penagih
          </p>
        </div>
      </section>

      {/* Pintasan Cepat */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          to="/customers"
          className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-3.5 transition hover:border-emerald-400 hover:bg-emerald-50/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-emerald-950">Data Pelanggan</p>
            <p className="text-[11px] text-slate-500">Kibik, bayar &amp; kartu QR</p>
          </div>
        </Link>

        <Link
          to="/customers?filter=unrecorded"
          className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-3.5 transition hover:border-emerald-400 hover:bg-emerald-50/40"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Gauge className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-emerald-950">Belum Catat</p>
            <p className="text-[11px] text-slate-500">
              {Math.max(0, stats.activeCustomers - stats.thisMonthRecorded)} rumah bulan ini
            </p>
          </div>
        </Link>

        {canVerifyDeposit(session.role) && (
          <Link
            to="/deposits"
            className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-3.5 transition hover:border-emerald-400 hover:bg-emerald-50/40"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
              <CheckCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-emerald-950">Setoran Penagih</p>
              <p className="text-[11px] text-slate-500">{stats.pendingDepositCount} menunggu</p>
            </div>
          </Link>
        )}

        {canExportReports(session.role) && (
          <Link
            to="/reports"
            className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-3.5 transition hover:border-emerald-400 hover:bg-emerald-50/40"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-emerald-950">Export Excel</p>
              <p className="text-[11px] text-slate-500">Tabel &amp; tunggakan</p>
            </div>
          </Link>
        )}
      </section>

      {/* Dua Kolom: Daftar Tunggakan & Pembayaran Terbaru */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Pelanggan Menunggak */}
        <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-emerald-950">Pelanggan Menunggak</h2>
            <Link
              to="/customers"
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
            >
              Semua <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {topArrearsCustomers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Alhamdulillah, tidak ada tunggakan saat ini.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {topArrearsCustomers.map((c) => (
                <li key={c.customerCode} className="flex items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      <span className="mr-1.5 text-xs font-extrabold text-emerald-700">
                        {c.customerCode}
                      </span>
                      {c.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Meter terakhir: {c.lastMeter} m³ ({c.lastPeriod ? formatPeriod(c.lastPeriod) : 'Baru'})
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-800">
                      {formatRupiah(c.totalArrears)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPayCustomer(c)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Tagih
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Pembayaran Terbaru */}
        <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-emerald-950">Pembayaran Terbaru</h2>
            <Link
              to="/customers"
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
            >
              Pelanggan <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentPayments.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Belum ada pembayaran tercatat.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentPayments.map((p) => (
                <li key={p.paymentId} className="flex items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{p.customerName}</p>
                    <p className="text-xs text-slate-500">
                      {formatPeriod(p.period)} • {formatDateTimeId(p.paidAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-emerald-800">
                        {formatRupiah(p.amount)}
                      </p>
                      <span
                        className={`text-[10px] font-bold ${
                          p.depositStatus === 'verified' ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {p.depositStatus === 'verified' ? 'Terverifikasi' : 'Menunggu setor'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptPayment(p)}
                      title="Cetak / Kirim Struk"
                      aria-label={`Cetak struk ${p.customerName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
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
