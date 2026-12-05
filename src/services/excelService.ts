import * as XLSX from 'xlsx';
import type { AppSettings, Bill, Customer, Payment } from '../types';
import { MONTH_NAMES_ID, formatDateTimeId, formatPeriod } from '../utils/format';

/**
 * Export Laporan Lengkap (.xlsx) berisi 3 sheet:
 * 1. TABEL TAGIHAN (format matriks bulanan persis referensi spreadsheet PAM Baitul Hikmah)
 * 2. REKAP PEMBAYARAN (daftar pembayaran + status verifikasi setoran)
 * 3. DAFTAR TUNGGAKAN (pelanggan dengan sisa tagihan > 0)
 */
export function exportBillingReportExcel(params: {
  year: number;
  settings: AppSettings;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
}): void {
  const { year, settings, customers, bills, payments } = params;
  const wb = XLSX.utils.book_new();

  // ---- SHEET 1: TABEL TAGIHAN (Format Matriks per Pelanggan 5 Baris) ----
  const billLookup = new Map<string, Bill>();
  for (const b of bills) {
    if (b.year === year) {
      billLookup.set(`${b.customerCode}_${b.month}`, b);
    }
  }

  const sheet1Rows: Array<Array<string | number>> = [
    [`TABEL TAGIHAN PELANGGAN`],
    [`${settings.orgName} ${settings.subOrgName}`],
    [`${settings.address} — TAHUN ${year}`],
    [],
    ['NO', 'ID PELANGGAN', 'NAMA PELANGGAN', 'KETERANGAN', ...MONTH_NAMES_ID.map((m) => `${m} ${year}`), 'TOTAL'],
  ];

  const sortedCustomers = [...customers].sort((a, b) => a.customerCode.localeCompare(b.customerCode));
  sortedCustomers.forEach((cust, idx) => {
    const rowKibik: Array<string | number> = [idx + 1, cust.customerCode, cust.name, 'JUMLAH KIBIK'];
    const rowPemakaian: Array<string | number> = ['', '', '', 'PEMAKAIAN'];
    const rowTagihan: Array<string | number> = ['', '', '', 'TAGIHAN'];
    const rowAdmin: Array<string | number> = ['', '', '', 'BIAYA ADMIN'];
    const rowBayar: Array<string | number> = ['', '', '', 'PEMBAYARAN'];

    let totalUsage = 0;
    let totalUsageCharge = 0;
    let totalAdmin = 0;
    let totalPaid = 0;

    for (let m = 1; m <= 12; m += 1) {
      const b = billLookup.get(`${cust.customerCode}_${m}`);
      if (b) {
        rowKibik.push(b.currMeter);
        rowPemakaian.push(b.usage);
        rowTagihan.push(b.usageCharge);
        rowAdmin.push(b.adminFee);
        rowBayar.push(b.isFreeFirstMonth ? 'GRATIS BLN 1' : b.paidAmount);
        totalUsage += b.usage;
        totalUsageCharge += b.usageCharge;
        totalAdmin += b.adminFee;
        totalPaid += b.paidAmount;
      } else {
        rowKibik.push('');
        rowPemakaian.push('');
        rowTagihan.push('');
        rowAdmin.push('');
        rowBayar.push('');
      }
    }

    rowKibik.push(cust.lastMeter);
    rowPemakaian.push(totalUsage);
    rowTagihan.push(totalUsageCharge);
    rowAdmin.push(totalAdmin);
    rowBayar.push(totalPaid);

    sheet1Rows.push(rowKibik, rowPemakaian, rowTagihan, rowAdmin, rowBayar, []);
  });

  const wsTagihan = XLSX.utils.aoa_to_sheet(sheet1Rows);
  wsTagihan['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 24 },
    { wch: 15 },
    ...MONTH_NAMES_ID.map(() => ({ wch: 14 })),
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTagihan, 'TABEL TAGIHAN');

  // ---- SHEET 2: REKAP PEMBAYARAN ----
  const yearPayments = payments
    .filter((p) => p.period.startsWith(`${year}-`) || p.paidAt.startsWith(`${year}-`))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  const sheet2Rows: Array<Array<string | number>> = [
    ['NO', 'NO. STRUK', 'TANGGAL BAYAR', 'ID PELANGGAN', 'NAMA PELANGGAN', 'PERIODE', 'NOMINAL (Rp)', 'METODE', 'PENAGIH', 'STATUS SETORAN', 'DIVERIFIKASI OLEH', 'KETERANGAN'],
    ...yearPayments.map((p, i) => [
      i + 1,
      p.receiptNo,
      formatDateTimeId(p.paidAt),
      p.customerCode,
      p.customerName,
      formatPeriod(p.period),
      p.amount,
      p.method === 'tunai' ? 'Tunai' : 'Transfer',
      p.collectorName,
      p.depositStatus === 'verified' ? 'Terverifikasi Bendahara' : 'Menunggu Setor',
      p.verifiedByName || '-',
      p.note || '-',
    ]),
  ];

  const wsPayments = XLSX.utils.aoa_to_sheet(sheet2Rows);
  wsPayments['!cols'] = [
    { wch: 5 },
    { wch: 18 },
    { wch: 20 },
    { wch: 13 },
    { wch: 24 },
    { wch: 16 },
    { wch: 15 },
    { wch: 11 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPayments, 'REKAP PEMBAYARAN');

  // ---- SHEET 3: DAFTAR TUNGGAKAN ----
  const unpaidBillsByCustomer = new Map<string, Bill[]>();
  for (const b of bills) {
    if (b.remainingAmount > 0) {
      const list = unpaidBillsByCustomer.get(b.customerCode) || [];
      list.push(b);
      unpaidBillsByCustomer.set(b.customerCode, list);
    }
  }

  const arrearsRows: Array<Array<string | number>> = [
    ['NO', 'ID PELANGGAN', 'NAMA PELANGGAN', 'ALAMAT', 'NO. HP', 'BULAN MENUNGGAK', 'TOTAL TUNGGAKAN (Rp)'],
  ];

  let arIdx = 1;
  for (const cust of sortedCustomers) {
    const list = unpaidBillsByCustomer.get(cust.customerCode) || [];
    const total = list.reduce((sum, b) => sum + b.remainingAmount, 0);
    if (total > 0) {
      arrearsRows.push([
        arIdx++,
        cust.customerCode,
        cust.name,
        cust.address || '-',
        cust.phone || '-',
        list
          .sort((a, b) => a.period.localeCompare(b.period))
          .map((b) => `${formatPeriod(b.period)} (Rp ${b.remainingAmount.toLocaleString('id-ID')})`)
          .join('; '),
        total,
      ]);
    }
  }

  const wsArrears = XLSX.utils.aoa_to_sheet(arrearsRows);
  wsArrears['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 24 },
    { wch: 26 },
    { wch: 16 },
    { wch: 44 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsArrears, 'DAFTAR TUNGGAKAN');

  const filename = `Laporan-PAM-Baitul-Hikmah-${year}.xlsx`;
  XLSX.writeFile(wb, filename);
}
