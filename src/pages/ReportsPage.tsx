import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, QrCode } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { exportBillingReportExcel } from '../services/excelService';
import { MONTH_NAMES_ID, formatNumber, formatRupiah, getCurrentYear } from '../utils/format';
import { CustomerCardModal } from '../components/CustomerCardModal';
import type { Customer } from '../types';

export function ReportsPage() {
  const { settings, customers, bills, payments } = useApp();
  const [year, setYear] = useState<number>(getCurrentYear());
  const [cardCustomer, setCardCustomer] = useState<Customer | null>(null);

  const yearBills = useMemo(() => bills.filter((b) => b.year === year), [bills, year]);

  const monthlySummary = useMemo(() => {
    return MONTH_NAMES_ID.map((name, idx) => {
      const m = idx + 1;
      const mBills = yearBills.filter((b) => b.month === m);
      return {
        month: m,
        name,
        houses: mBills.length,
        freeCount: mBills.filter((b) => b.isFreeFirstMonth).length,
        usage: mBills.reduce((s, b) => s + b.usage, 0),
        totalBill: mBills.reduce((s, b) => s + b.totalBill, 0),
        totalPaid: mBills.reduce((s, b) => s + b.paidAmount, 0),
        remaining: mBills.reduce((s, b) => s + b.remainingAmount, 0),
      };
    });
  }, [yearBills]);

  const grandTotals = useMemo(
    () =>
      monthlySummary.reduce(
        (acc, m) => ({
          usage: acc.usage + m.usage,
          totalBill: acc.totalBill + m.totalBill,
          totalPaid: acc.totalPaid + m.totalPaid,
          remaining: acc.remaining + m.remaining,
        }),
        { usage: 0, totalBill: 0, totalPaid: 0, remaining: 0 }
      ),
    [monthlySummary]
  );

  const handleExportExcel = () => {
    exportBillingReportExcel({
      year,
      settings,
      customers,
      bills,
      payments,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950">Laporan &amp; Export Excel</h1>
          <p className="text-xs text-slate-600">
            Format Excel (`.xlsx`) otomatis menyertakan 3 Sheet: <strong>TABEL TAGIHAN</strong>{' '}
            (format matriks spreadsheet lama), <strong>REKAP PEMBAYARAN</strong>, dan{' '}
            <strong>DAFTAR TUNGGAKAN</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih tahun laporan"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-sm font-bold text-emerald-950"
          >
            {[2024, 2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Export Excel {year} (.xlsx)
          </button>
        </div>
      </div>

      {/* Ringkasan Tahunan */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Total Pemakaian {year}</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-950 tabular-nums">
            {formatNumber(grandTotals.usage)} m³
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Total Tagihan Terbit</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(grandTotals.totalBill)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Total Terbayar</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
            {formatRupiah(grandTotals.totalPaid)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Sisa Piutang {year}</p>
          <p className="mt-1 text-xl font-extrabold text-amber-800 tabular-nums">
            {formatRupiah(grandTotals.remaining)}
          </p>
        </div>
      </div>

      {/* Rekap Bulanan */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-emerald-950">
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Rekapitulasi Bulanan Tahun {year}
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="monthly-summary-caption"
          className="table-wrapper"
        >
          <table className="responsive-data-table stack-on-narrow text-xs">
            <caption id="monthly-summary-caption" className="visually-hidden">
              Rekapitulasi pemakaian air, tagihan, dan pembayaran per bulan tahun {year}
            </caption>
            <thead>
              <tr className="bg-emerald-50 text-left font-bold text-emerald-950">
                <th className="px-3 py-2.5">Bulan</th>
                <th className="px-3 py-2.5 text-right">Rumah Tercatat</th>
                <th className="px-3 py-2.5 text-right">Total Pemakaian</th>
                <th className="px-3 py-2.5 text-right">Total Tagihan</th>
                <th className="px-3 py-2.5 text-right">Terbayar</th>
                <th className="px-3 py-2.5 text-right">Sisa Tunggakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlySummary.map((row) => (
                <tr key={row.month} className="hover:bg-emerald-50/30">
                  <th scope="row" className="bg-white px-3 py-2.5 text-left font-bold text-slate-900">
                    {row.name} {year}
                  </th>
                  <td data-label="Rumah Tercatat" className="px-3 py-2.5 text-right tabular-nums">
                    {row.houses}
                    {row.freeCount > 0 && (
                      <span className="ml-1 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                        {row.freeCount} gratis
                      </span>
                    )}
                  </td>
                  <td data-label="Pemakaian" className="px-3 py-2.5 text-right tabular-nums">
                    {formatNumber(row.usage)} m³
                  </td>
                  <td
                    data-label="Tagihan"
                    className="px-3 py-2.5 text-right font-semibold tabular-nums"
                  >
                    {formatRupiah(row.totalBill)}
                  </td>
                  <td
                    data-label="Terbayar"
                    className="px-3 py-2.5 text-right font-bold text-emerald-700 tabular-nums"
                  >
                    {formatRupiah(row.totalPaid)}
                  </td>
                  <td
                    data-label="Sisa"
                    className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                      row.remaining > 0 ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    {formatRupiah(row.remaining)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cetak Massal Kartu Pelanggan */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-sm font-extrabold text-emerald-950">
          Cetak Kartu Pelanggan Tahunan ({customers.length} Pelanggan)
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {customers.map((c) => (
            <div
              key={c.customerCode}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-emerald-950">
                  {c.customerCode} — {c.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  Tunggakan: {formatRupiah(c.totalArrears)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardCustomer(c)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
              >
                <QrCode className="h-3.5 w-3.5" />
                Kartu
              </button>
            </div>
          ))}
        </div>
      </section>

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
