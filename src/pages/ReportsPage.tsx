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
    <div className="space-y-[var(--space-lg)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
        <div>
          <h1 className="phi-h1">Laporan &amp; Export Excel</h1>
          <p className="phi-meta mt-[var(--space-2xs)]">
            Format Excel (.xlsx) menyertakan 3 Sheet: <strong className="text-ink">TABEL TAGIHAN</strong>,{' '}
            <strong className="text-ink">REKAP PEMBAYARAN</strong>, dan{' '}
            <strong className="text-ink">DAFTAR TUNGGAKAN</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
          <select
            aria-label="Pilih tahun laporan"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="phi-input !w-auto font-semibold"
          >
            {[2024, 2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          <button type="button" onClick={handleExportExcel} className="btn-phi-primary">
            <Download className="h-4 w-4" />
            Export Excel {year} (.xlsx)
          </button>
        </div>
      </div>

      {/* Ringkasan Tahunan */}
      <div className="grid grid-cols-2 gap-[var(--space-md)] lg:grid-cols-4 lg:gap-[var(--space-lg)]">
        <div className="surface-card p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <p className="phi-overline text-ink-secondary">Total Pemakaian {year}</p>
          <p className="phi-kpi-value mt-[var(--space-sm)] text-ink">
            {formatNumber(grandTotals.usage)}{' '}
            <span className="text-[13px] font-semibold text-ink-secondary">m³</span>
          </p>
        </div>
        <div className="surface-card p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <p className="phi-overline text-ink-secondary">Total Tagihan Terbit</p>
          <p className="mt-[var(--space-sm)] text-[20px] leading-[26px] font-bold text-ink tabular-nums sm:text-[26px] sm:leading-[34px]">
            {formatRupiah(grandTotals.totalBill)}
          </p>
        </div>
        <div className="surface-card p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <p className="phi-overline text-ink-secondary">Total Terbayar</p>
          <p className="mt-[var(--space-sm)] text-[20px] leading-[26px] font-bold text-accent tabular-nums sm:text-[26px] sm:leading-[34px]">
            {formatRupiah(grandTotals.totalPaid)}
          </p>
        </div>
        <div className="surface-card border-gold-border p-[var(--space-md)] sm:p-[var(--space-lg)]">
          <p className="phi-overline text-gold-strong">Sisa Piutang {year}</p>
          <p className="mt-[var(--space-sm)] text-[20px] leading-[26px] font-bold text-gold-strong tabular-nums sm:text-[26px] sm:leading-[34px]">
            {formatRupiah(grandTotals.remaining)}
          </p>
        </div>
      </div>

      {/* Rekap Bulanan */}
      <section className="surface-card-padded">
        <h2 className="phi-h2 mb-[var(--space-md)] flex items-center gap-[var(--space-xs)]">
          <FileSpreadsheet className="h-4 w-4 text-accent" />
          Rekapitulasi Bulanan Tahun {year}
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="monthly-summary-caption"
          className="table-wrapper"
        >
          <table className="responsive-data-table stack-on-narrow text-[13px]">
            <caption id="monthly-summary-caption" className="visually-hidden">
              Rekapitulasi pemakaian air, tagihan, dan pembayaran per bulan tahun {year}
            </caption>
            <thead>
              <tr className="bg-subtle text-left text-[13px] font-semibold text-ink">
                <th className="px-[var(--space-md)] py-[var(--space-sm)]">Bulan</th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                  Rumah Tercatat
                </th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                  Total Pemakaian
                </th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                  Total Tagihan
                </th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">Terbayar</th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">
                  Sisa Tunggakan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {monthlySummary.map((row) => (
                <tr key={row.month} className="hover:bg-canvas">
                  <th
                    scope="row"
                    className="bg-surface px-[var(--space-md)] py-[var(--space-sm)] text-left font-semibold text-ink"
                  >
                    {row.name} {year}
                  </th>
                  <td
                    data-label="Rumah Tercatat"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-right tabular-nums"
                  >
                    {row.houses}
                    {row.freeCount > 0 && (
                      <span className="phi-overline ml-[6px] rounded-[var(--phi-radius-sm)] bg-accent-soft px-[6px] py-[2px] text-accent">
                        {row.freeCount} gratis
                      </span>
                    )}
                  </td>
                  <td
                    data-label="Pemakaian"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-right tabular-nums"
                  >
                    {formatNumber(row.usage)} m³
                  </td>
                  <td
                    data-label="Tagihan"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-right font-semibold tabular-nums"
                  >
                    {formatRupiah(row.totalBill)}
                  </td>
                  <td
                    data-label="Terbayar"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-right font-bold text-accent tabular-nums"
                  >
                    {formatRupiah(row.totalPaid)}
                  </td>
                  <td
                    data-label="Sisa"
                    className={`px-[var(--space-md)] py-[var(--space-sm)] text-right font-bold tabular-nums ${
                      row.remaining > 0 ? 'text-gold-strong' : 'text-ink-muted'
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

      {/* Cetak Kartu Pelanggan Tahunan */}
      <section className="surface-card-padded">
        <h2 className="phi-h2 mb-[var(--space-md)]">
          Cetak Kartu Pelanggan Tahunan ({customers.length} Pelanggan)
        </h2>
        <div className="grid grid-cols-1 gap-[var(--space-sm)] sm:grid-cols-2 lg:grid-cols-3">
          {customers.map((c) => (
            <div
              key={c.customerCode}
              className="flex items-center justify-between gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-canvas p-[var(--space-md)]"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-ink">
                  {c.customerCode} — {c.name}
                </p>
                <p className="phi-meta">Tunggakan: {formatRupiah(c.totalArrears)}</p>
              </div>
              <button
                type="button"
                onClick={() => setCardCustomer(c)}
                className="btn-phi-gold !min-h-[36px] shrink-0 !py-[6px]"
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
