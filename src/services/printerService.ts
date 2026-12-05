import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { AppSettings, Bill, BluetoothDeviceInfo, Customer, Payment } from '../types';
import {
  OPENING_ARREARS_PERIOD,
  formatDateTimeId,
  formatNumber,
  formatPeriod,
  formatRupiah,
  normalizePhoneForWhatsApp,
  padLine58mm,
} from '../utils/format';

interface ThermalPrinterNativePlugin {
  listPairedDevices(): Promise<{ devices: BluetoothDeviceInfo[] }>;
  printRawText(options: { address: string; lines: string[]; cut?: boolean }): Promise<{ ok: boolean }>;
  checkPermissions(): Promise<{ granted: boolean }>;
  requestPermissions(): Promise<{ granted: boolean }>;
}

const ThermalPrinterNative = registerPlugin<ThermalPrinterNativePlugin>('ThermalPrinter');

const SAVED_PRINTER_KEY = 'asbh_saved_bt_printer_v1';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getSavedPrinter(): BluetoothDeviceInfo | null {
  try {
    const raw = localStorage.getItem(SAVED_PRINTER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BluetoothDeviceInfo;
  } catch {
    return null;
  }
}

export function savePreferredPrinter(device: BluetoothDeviceInfo | null): void {
  if (!device) {
    localStorage.removeItem(SAVED_PRINTER_KEY);
    return;
  }
  localStorage.setItem(SAVED_PRINTER_KEY, JSON.stringify(device));
}

export async function listPairedBluetoothPrinters(): Promise<BluetoothDeviceInfo[]> {
  if (!isNativeAndroid()) {
    throw new Error(
      'Pencarian printer Bluetooth Classic 58mm hanya tersedia di Aplikasi Android (.apk). Di browser, gunakan tombol Cetak Browser atau Bagikan Struk Digital.'
    );
  }
  const perm = await ThermalPrinterNative.requestPermissions();
  if (!perm.granted) {
    throw new Error('Izin Bluetooth ditolak. Aktifkan izin Perangkat Sekitar / Bluetooth di pengaturan HP.');
  }
  const res = await ThermalPrinterNative.listPairedDevices();
  return res.devices || [];
}

export interface ReceiptPayload {
  settings: AppSettings;
  customer: Customer;
  bill?: Bill;
  payment: Payment;
  remainingTotalArrears: number;
}

export function buildReceipt58mmLines(data: ReceiptPayload): string[] {
  const { settings, customer, bill, payment, remainingTotalArrears } = data;
  const divider = '--------------------------------';
  const lines: string[] = [
    `[C][B]${settings.orgName}`,
    `[C][B]${settings.subOrgName}`,
    `[C]${settings.address}`,
    divider,
    `[C][B]STRUK PEMBAYARAN AIR`,
    divider,
    padLine58mm('No. Struk', payment.receiptNo),
    padLine58mm('Tanggal', formatDateTimeId(payment.paidAt)),
    padLine58mm('ID Plg', customer.customerCode),
    `Nama: ${customer.name.slice(0, 26)}`,
    padLine58mm('Periode', formatPeriod(payment.period)),
    divider,
  ];

  if (bill) {
    if (bill.period === OPENING_ARREARS_PERIOD) {
      lines.push(padLine58mm('Tunggakan Awal', formatRupiah(bill.totalBill)), divider);
    } else {
      lines.push(
        padLine58mm('Meteran', `${bill.prevMeter} -> ${bill.currMeter} m3`),
        padLine58mm(`Pakai ${bill.usage} m3`, formatRupiah(bill.usageCharge)),
        padLine58mm('Biaya Admin', formatRupiah(bill.adminFee)),
        padLine58mm('Tagihan Bln', formatRupiah(bill.totalBill)),
        divider
      );
    }
  }

  lines.push(
    `[B]${padLine58mm('BAYAR SEKARANG', formatRupiah(payment.amount))}`,
    padLine58mm('Metode', payment.method === 'tunai' ? 'TUNAI' : 'TRANSFER'),
    padLine58mm(
      'Status Bln',
      bill
        ? bill.status === 'paid'
          ? 'LUNAS'
          : `CICIL (Sisa ${formatNumber(bill.remainingAmount)})`
        : 'TERCATAT'
    ),
    padLine58mm('Total Tunggakan', formatRupiah(remainingTotalArrears)),
    divider,
    padLine58mm('Petugas', payment.collectorName.slice(0, 20)),
    ...(payment.note ? [`Ket: ${payment.note.slice(0, 27)}`] : []),
    divider,
    `[C]${settings.receiptFooter}`,
    '',
    ''
  );

  return lines;
}

export async function printReceiptBluetooth58mm(
  data: ReceiptPayload,
  device?: BluetoothDeviceInfo | null
): Promise<void> {
  const target = device || getSavedPrinter();
  if (!isNativeAndroid()) {
    // Fallback web: buka dialog print browser yang sudah diformat 58mm
    window.print();
    return;
  }
  if (!target?.address) {
    throw new Error('Belum ada printer Bluetooth 58mm yang dipilih. Buka menu Pengaturan > Printer Thermal 58mm.');
  }
  const lines = buildReceipt58mmLines(data);
  await ThermalPrinterNative.printRawText({
    address: target.address,
    lines,
    cut: false,
  });
}

export async function printTestBluetooth58mm(
  settings: AppSettings,
  device: BluetoothDeviceInfo
): Promise<void> {
  if (!isNativeAndroid()) {
    throw new Error('Uji cetak Bluetooth langsung hanya tersedia di Aplikasi Android (.apk).');
  }
  const lines = [
    `[C][B]${settings.orgName}`,
    `[C]${settings.subOrgName}`,
    `[C]${settings.address}`,
    '--------------------------------',
    '[C][B]UJI CETAK BERHASIL',
    '[C]Printer Thermal 58mm Siap!',
    '--------------------------------',
    padLine58mm('Printer', device.name.slice(0, 22)),
    padLine58mm('Waktu', formatDateTimeId(new Date().toISOString())),
    '--------------------------------',
    '',
    '',
  ];
  await ThermalPrinterNative.printRawText({ address: device.address, lines, cut: false });
}

/**
 * Render Struk Digital resolusi tinggi langsung ke HTML5 Canvas (PNG).
 * Jauh lebih stabil daripada html2canvas di Tailwind v4 & WebView Android.
 */
export function renderReceiptToPngDataUrl(data: ReceiptPayload): string {
  const { settings, customer, bill, payment, remainingTotalArrears } = data;
  const width = 640;
  const padX = 36;
  const lineH = 34;

  const rows: Array<{ left: string; right: string; bold?: boolean; highlight?: boolean }> = [
    { left: 'No. Struk', right: payment.receiptNo },
    { left: 'Tanggal', right: formatDateTimeId(payment.paidAt) },
    { left: 'ID Pelanggan', right: customer.customerCode, bold: true },
    { left: 'Nama', right: customer.name },
    { left: 'Periode Tagihan', right: formatPeriod(payment.period), bold: true },
  ];

  if (bill) {
    if (bill.period === OPENING_ARREARS_PERIOD) {
      rows.push({ left: 'Tunggakan Awal (Buku Lama)', right: formatRupiah(bill.totalBill), bold: true });
    } else {
      rows.push(
        { left: 'Angka Kibik', right: `${bill.prevMeter} -> ${bill.currMeter} m³` },
        {
          left: `Pemakaian (${bill.usage} m³ x ${formatNumber(bill.tarifPerKibik)})`,
          right: formatRupiah(bill.usageCharge),
        },
        { left: 'Biaya Admin', right: formatRupiah(bill.adminFee) },
        { left: 'Total Tagihan Bulan Ini', right: formatRupiah(bill.totalBill), bold: true }
      );
    }
  }

  rows.push(
    { left: 'NOMINAL DIBAYAR', right: formatRupiah(payment.amount), bold: true, highlight: true },
    { left: 'Metode', right: payment.method === 'tunai' ? 'Tunai' : 'Transfer' },
    {
      left: 'Status Bulan Ini',
      right: bill
        ? bill.status === 'paid'
          ? 'LUNAS'
          : `CICIL (Sisa ${formatRupiah(bill.remainingAmount)})`
        : 'TERCATAT',
      bold: true,
    },
    { left: 'Total Sisa Tunggakan', right: formatRupiah(remainingTotalArrears), bold: true },
    { left: 'Petugas Penagih', right: payment.collectorName }
  );

  if (payment.note) {
    rows.push({ left: 'Keterangan', right: payment.note });
  }

  const height = 220 + rows.length * lineH + 110;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Header band (Hijau muda + border emas)
  const grad = ctx.createLinearGradient(0, 0, width, 160);
  grad.addColorStop(0, '#059669');
  grad.addColorStop(1, '#10b981');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 160);

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 160, width, 6);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(settings.orgName, width / 2, 52);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(settings.subOrgName, width / 2, 90);

  ctx.fillStyle = '#d1fae5';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(settings.address, width / 2, 122);

  // Pill title
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('BUKTI PEMBAYARAN TAGIHAN AIR', width / 2, 204);

  // Rows
  let y = 248;
  for (const row of rows) {
    if (row.highlight) {
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(padX - 10, y - 24, width - (padX - 10) * 2, 38);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(padX - 10, y - 24, width - (padX - 10) * 2, 38);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = row.highlight ? '#065f46' : '#475569';
    ctx.font = row.bold ? 'bold 17px system-ui, sans-serif' : '16px system-ui, sans-serif';
    ctx.fillText(row.left, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.highlight ? '#047857' : '#0f172a';
    ctx.font = row.bold ? 'bold 18px system-ui, sans-serif' : '16px system-ui, sans-serif';
    ctx.fillText(row.right, width - padX, y);

    y += lineH;
  }

  // Footer
  ctx.strokeStyle = '#e2e8f0';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(padX, y + 10);
  ctx.lineTo(width - padX, y + 10);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(settings.receiptFooter.slice(0, 68), width / 2, y + 48);

  return canvas.toDataURL('image/png');
}

export async function downloadOrShareReceiptPng(data: ReceiptPayload): Promise<void> {
  const dataUrl = renderReceiptToPngDataUrl(data);
  if (!dataUrl) throw new Error('Gagal membuat gambar struk digital.');
  const filename = `Struk-${data.payment.receiptNo}-${data.customer.customerCode}.png`;

  if (isNativeAndroid()) {
    const base64Data = dataUrl.split(',')[1];
    const saved = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: `Struk Pembayaran ${data.customer.name}`,
      text: `Bukti pembayaran air ${formatPeriod(data.payment.period)} sebesar ${formatRupiah(data.payment.amount)}.`,
      url: saved.uri,
      dialogTitle: 'Bagikan Struk ke WhatsApp',
    });
    return;
  }

  // Web Share API dengan file jika didukung HP browser
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `Struk ${data.customer.name}`,
        text: `Struk pembayaran PAM Air Satelit Musholla Baitul Hikmah (${formatPeriod(data.payment.period)})`,
        files: [file],
      });
      return;
    }
  } catch {
    // Fallback download langsung
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function buildWhatsAppReceiptUrl(data: ReceiptPayload): string {
  const { settings, customer, bill, payment, remainingTotalArrears } = data;
  const phone = normalizePhoneForWhatsApp(customer.phone);
  const textLines = [
    `*${settings.orgName} - ${settings.subOrgName}*`,
    `${settings.address}`,
    `--------------------------------`,
    `*STRUK PEMBAYARAN AIR*`,
    `No. Struk: ${payment.receiptNo}`,
    `Pelanggan: *${customer.name}* (${customer.customerCode})`,
    `Periode: ${formatPeriod(payment.period)}`,
    ...(bill
      ? bill.period === OPENING_ARREARS_PERIOD
        ? [`Tunggakan Awal: ${formatRupiah(bill.totalBill)}`]
        : [
            `Meteran: ${bill.prevMeter} → ${bill.currMeter} m³ (${bill.usage} m³)`,
            `Tagihan Air: ${formatRupiah(bill.usageCharge)}`,
            `Biaya Admin: ${formatRupiah(bill.adminFee)}`,
            `Total Bulan Ini: ${formatRupiah(bill.totalBill)}`,
          ]
      : []),
    `*Dibayar: ${formatRupiah(payment.amount)}* (${payment.method === 'tunai' ? 'Tunai' : 'Transfer'})`,
    `Sisa Total Tunggakan: *${formatRupiah(remainingTotalArrears)}*`,
    `Petugas: ${payment.collectorName}`,
    `Tanggal: ${formatDateTimeId(payment.paidAt)}`,
    `--------------------------------`,
    settings.receiptFooter,
  ].join('\n');

  const encoded = encodeURIComponent(textLines);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
