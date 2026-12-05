export type StaffRole = 'super_admin' | 'bendahara' | 'penagih';
export type UserRole = StaffRole | 'pelanggan';

export interface StaffUser {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  qrToken: string;
  active: boolean;
  fcmTokens: string[];
  createdAt: string;
  /** Hanya dipakai pada Mode Demo Lokal (tidak pernah disimpan di Firestore production) */
  demoPassword?: string;
}

export interface Customer {
  customerCode: string; // Primary ID, contoh: BH-001
  name: string;
  address: string;
  phone: string;
  initialMeter: number;
  lastMeter: number;
  lastPeriod: string; // YYYY-MM atau ''
  totalArrears: number;
  /** Promo gratis 1 bulan pertama khusus pelanggan baru (Pemakaian Rp 0 & Biaya Admin Rp 0) */
  freeFirstMonth?: boolean;
  /** Periode (YYYY-MM) saat promo gratis bulan pertama telah digunakan */
  freeFirstMonthPeriod?: string;
  active: boolean;
  fcmTokens: string[];
  createdAt: string;
  updatedAt: string;
}

export type BillStatus = 'unpaid' | 'partial' | 'paid';

export interface Bill {
  billId: string; // Deterministic: `${customerCode}_${period}`
  customerCode: string;
  customerName: string;
  period: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  prevMeter: number;
  currMeter: number;
  usage: number;
  tarifPerKibik: number;
  usageCharge: number;
  adminFee: number;
  totalBill: number;
  paidAmount: number;
  remainingAmount: number;
  status: BillStatus;
  /** True jika tagihan bulan pertama gratis (pelanggan baru) */
  isFreeFirstMonth?: boolean;
  notes: string;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: string;
  updatedAt: string;
}

export type PaymentMethod = 'tunai' | 'transfer';
export type DepositStatus = 'pending' | 'verified';

export interface Payment {
  paymentId: string;
  receiptNo: string;
  customerCode: string;
  customerName: string;
  billId: string;
  period: string;
  amount: number;
  method: PaymentMethod;
  note: string;
  collectorUid: string;
  collectorName: string;
  collectorRole: StaffRole;
  depositStatus: DepositStatus;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  paidAt: string;
}

export interface AppSettings {
  orgName: string;
  subOrgName: string;
  address: string;
  tarifPerKibik: number;
  biayaAdmin: number;
  receiptFooter: string;
  updatedAt: string;
  updatedBy: string;
}

export type NotificationType = 'bill_created' | 'payment_recorded' | 'deposit_verified';

export interface AppNotification {
  notifId: string;
  targetType: 'customer' | 'role';
  targetId: string; // customerCode atau role ('bendahara' | 'super_admin')
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
}

export interface AuthSession {
  role: UserRole;
  uid: string;
  name: string;
  email?: string;
  customerCode?: string;
  qrToken?: string;
}

export type ParsedQrPayload =
  | { kind: 'customer'; customerCode: string }
  | { kind: 'staff'; qrToken: string }
  | { kind: 'unknown'; raw: string };

export interface BluetoothDeviceInfo {
  name: string;
  address: string;
}
