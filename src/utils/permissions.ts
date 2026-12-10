import type { UserRole } from '../types';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  bendahara: 'Bendahara Musholla',
  penagih: 'Penagih Bayaran',
  pelanggan: 'Pelanggan',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  super_admin: 'Admin',
  bendahara: 'Bendahara',
  penagih: 'Penagih',
  pelanggan: 'Pelanggan',
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  super_admin: 'bg-gold-bg text-gold-strong border-gold-border',
  bendahara: 'bg-accent-soft text-accent border-accent-border',
  penagih: 'bg-subtle text-ink-secondary border-[var(--border-subtle)]',
  pelanggan: 'bg-subtle text-ink-secondary border-[var(--border-subtle)]',
};

export function isStaffRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara' || role === 'penagih';
}

export function canManageUsers(role: UserRole): boolean {
  return role === 'super_admin';
}

export function canManageSettings(role: UserRole): boolean {
  return role === 'super_admin';
}

export function canManageCustomers(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara';
}

export function canDeleteCustomer(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara';
}

export function canDeleteBill(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara';
}

export function canRecordMeter(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara' || role === 'penagih';
}

export function canRecordPayment(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara' || role === 'penagih';
}

export function canPrintReceipt(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara' || role === 'penagih';
}

export function canPrintCustomerCard(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara' || role === 'penagih' || role === 'pelanggan';
}

export function canVerifyDeposit(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara';
}

export function canExportReports(role: UserRole): boolean {
  return role === 'super_admin' || role === 'bendahara';
}
