import type { Bill, Customer, ParsedQrPayload } from '../types';

export const OPENING_ARREARS_PERIOD = '0000-00';

/**
 * Cek apakah pencatatan meteran pelanggan pada periode tertentu berhak mendapat
 * promo Gratis 1 Bulan Pertama (Pemakaian Rp 0 & Biaya Admin Rp 0).
 */
export function isBillFreeFirstMonth(
  customer: Pick<Customer, 'customerCode' | 'freeFirstMonth' | 'freeFirstMonthPeriod'>,
  bills: Pick<Bill, 'customerCode' | 'period' | 'isFreeFirstMonth' | 'paidAmount'>[],
  period: string
): boolean {
  if (!period || period === OPENING_ARREARS_PERIOD) return false;
  const monthlyBills = bills.filter(
    (b) => b.customerCode === customer.customerCode && b.period !== OPENING_ARREARS_PERIOD
  );
  const existingForPeriod = monthlyBills.find((b) => b.period === period);

  // Jika periode ini sudah tercatat sebagai bulan pertama gratis, tetap pertahankan saat diedit
  if (existingForPeriod?.isFreeFirstMonth) return true;
  if (!customer.freeFirstMonth) return false;

  // Jika promo sudah terpakai di satu periode tertentu, hanya periode itu yang gratis
  if (customer.freeFirstMonthPeriod) {
    return customer.freeFirstMonthPeriod === period;
  }
  const usedBill = monthlyBills.find((b) => b.isFreeFirstMonth);
  if (usedBill) {
    return usedBill.period === period;
  }

  // Hanya berlaku pada tagihan bulanan pertama (belum ada tagihan bulanan di periode lain)
  const otherMonthlyBills = monthlyBills.filter((b) => b.period !== period);
  if (otherMonthlyBills.length > 0) return false;

  // Jangan nol-kan tagihan yang sudah memiliki transaksi pembayaran kas
  if (existingForPeriod && existingForPeriod.paidAmount > 0) return false;

  return true;
}

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${new Intl.NumberFormat('id-ID').format(safe)}`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function formatPeriod(period: string): string {
  if (period === OPENING_ARREARS_PERIOD) return 'Tunggakan Awal';
  const [yearStr, monthStr] = period.split('-');
  const monthIdx = Number(monthStr) - 1;
  if (!yearStr || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return period || '-';
  }
  return `${MONTH_NAMES_ID[monthIdx]} ${yearStr}`;
}

export function formatDateTimeId(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateOnlyId(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getCurrentPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function generateId(prefix: string): string {
  const now = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${now}-${rand}`;
}

export function generateReceiptNo(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const seq = String(Math.floor(1000 + Math.random() * 9000));
  return `STR-${ym}-${seq}`;
}

export function generateQrToken(length = 24): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghjkmnpqrstuvwxyz';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function encodeCustomerQr(customerCode: string): string {
  return customerCode.trim().toUpperCase();
}

export function encodeStaffQr(qrToken: string): string {
  return `ASBH:STAFF:${qrToken.trim()}`;
}

export function parseQrPayload(rawText: string): ParsedQrPayload {
  const cleaned = rawText.trim();
  if (cleaned.toUpperCase().startsWith('ASBH:STAFF:')) {
    const token = cleaned.slice('ASBH:STAFF:'.length).trim();
    if (token) return { kind: 'staff', qrToken: token };
  }
  // Kompatibel mundur untuk kartu lama berawalan ASBH:CUST:
  if (cleaned.toUpperCase().startsWith('ASBH:CUST:')) {
    const code = cleaned.slice('ASBH:CUST:'.length).trim().toUpperCase();
    if (code) return { kind: 'customer', customerCode: code };
  }
  // Format utama: murni ID Pelanggan (contoh: BH-001)
  if (/^[A-Z0-9]{1,8}-\d{1,6}$/i.test(cleaned)) {
    return { kind: 'customer', customerCode: cleaned.toUpperCase() };
  }
  return { kind: 'unknown', raw: cleaned };
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function padLine58mm(left: string, right: string, width = 32): string {
  const cleanLeft = left.slice(0, Math.max(1, width - right.length - 1));
  const spaces = Math.max(1, width - cleanLeft.length - right.length);
  return `${cleanLeft}${' '.repeat(spaces)}${right}`;
}
