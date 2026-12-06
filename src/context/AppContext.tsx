import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  AppNotification,
  AppSettings,
  AuthSession,
  Bill,
  Customer,
  Payment,
  PaymentMethod,
  StaffRole,
  StaffUser,
} from '../types';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import {
  DEFAULT_SETTINGS,
  SEED_BILLS,
  SEED_CUSTOMERS,
  SEED_NOTIFICATIONS,
  SEED_PAYMENTS,
  SEED_STAFF_USERS,
} from '../data/seedData';
import {
  OPENING_ARREARS_PERIOD,
  formatPeriod,
  formatRupiah,
  generateId,
  generateQrToken,
  generateReceiptNo,
  isBillFreeFirstMonth,
  parseQrPayload,
} from '../utils/format';
import { requestAndGetPushToken, triggerPushNotification } from '../services/pushService';
import { getApiUrl } from '../lib/api';

const DEMO_STORAGE_KEY = 'asbh_demo_db_v1';
const SESSION_STORAGE_KEY = 'asbh_session_v1';

interface LocalDbSnapshot {
  settings: AppSettings;
  staffUsers: StaffUser[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  notifications: AppNotification[];
}

function getDefaultSnapshot(): LocalDbSnapshot {
  return {
    settings: DEFAULT_SETTINGS,
    staffUsers: SEED_STAFF_USERS,
    customers: SEED_CUSTOMERS,
    bills: SEED_BILLS,
    payments: SEED_PAYMENTS,
    notifications: SEED_NOTIFICATIONS,
  };
}

function loadDemoDb(): LocalDbSnapshot {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const initial = getDefaultSnapshot();
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDbSnapshot>;
    return {
      settings: parsed.settings || DEFAULT_SETTINGS,
      staffUsers: parsed.staffUsers || SEED_STAFF_USERS,
      customers: parsed.customers || SEED_CUSTOMERS,
      bills: parsed.bills || SEED_BILLS,
      payments: parsed.payments || SEED_PAYMENTS,
      notifications: parsed.notifications || SEED_NOTIFICATIONS,
    };
  } catch {
    return getDefaultSnapshot();
  }
}

function saveDemoDb(snapshot: LocalDbSnapshot): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot));
}

function computeCustomerArrears(customerCode: string, bills: Bill[]): number {
  return bills
    .filter((b) => b.customerCode === customerCode && b.remainingAmount > 0)
    .reduce((sum, b) => sum + b.remainingAmount, 0);
}

export interface SaveCustomerInput {
  customerCode?: string;
  name: string;
  address: string;
  phone: string;
  initialMeter: number;
  openingArrears?: number;
  freeFirstMonth?: boolean;
  active?: boolean;
}

export interface RecordMeterInput {
  customerCode: string;
  period: string; // YYYY-MM
  currMeter: number;
  notes?: string;
}

export interface RecordPaymentInput {
  customerCode: string;
  billId?: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
  allocateOldest?: boolean;
}

export interface CreateStaffInput {
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  password: string;
}

export interface UpdateStaffInput {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
}

interface AppContextValue {
  mode: 'firebase' | 'demo';
  loading: boolean;
  isOnline: boolean;
  hasPendingSync: boolean;
  session: AuthSession | null;
  forcedLogoutReason: string;
  clearForcedLogoutReason: () => void;
  settings: AppSettings;
  staffUsers: StaffUser[];
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  notifications: AppNotification[];
  myNotifications: AppNotification[];
  unreadNotificationsCount: number;
  pushEnabled: boolean;
  loginStaffWithEmail: (email: string, password: string) => Promise<void>;
  loginCustomerByCode: (customerCode: string) => Promise<void>;
  loginWithQr: (rawQrText: string) => Promise<{ role: AuthSession['role']; name: string }>;
  logout: () => Promise<void>;
  enablePushNotifications: () => Promise<{ ok: boolean; message: string }>;
  saveCustomer: (input: SaveCustomerInput, isEdit?: boolean) => Promise<Customer>;
  deleteCustomer: (customerCode: string) => Promise<void>;
  recordMeterReading: (input: RecordMeterInput) => Promise<Bill>;
  deleteBill: (billId: string) => Promise<void>;
  recordPayment: (input: RecordPaymentInput) => Promise<Payment[]>;
  verifyDeposits: (paymentIds: string[]) => Promise<void>;
  updateSettings: (updates: Partial<AppSettings>) => Promise<void>;
  createStaffUser: (input: CreateStaffInput) => Promise<StaffUser>;
  updateStaffUser: (input: UpdateStaffInput) => Promise<StaffUser>;
  deleteStaffUser: (uid: string) => Promise<void>;
  resetStaffPassword: (uid: string, newPassword: string) => Promise<void>;
  toggleStaffActive: (uid: string) => Promise<void>;
  regenerateStaffQrToken: (uid: string) => Promise<string>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshData: () => Promise<void>;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const mode: 'firebase' | 'demo' = isFirebaseConfigured ? 'firebase' : 'demo';

  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [forcedLogoutReason, setForcedLogoutReason] = useState('');

  const clearForcedLogoutReason = useCallback(() => {
    setForcedLogoutReason('');
  }, []);

  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as AuthSession) : null;
    } catch {
      return null;
    }
  });

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Pantau status online/offline perangkat
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Simpan sesi lokal agar tidak perlu login ulang setiap buka aplikasi
  const persistSession = useCallback((next: AuthSession | null) => {
    setSession(next);
    if (next) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }, []);

  // Helper mutasi untuk Mode Demo Lokal + sinkron antar tab
  const mutateDemoDb = useCallback((updater: (prev: LocalDbSnapshot) => LocalDbSnapshot) => {
    const next = updater(loadDemoDb());
    saveDemoDb(next);
    setSettings(next.settings);
    setStaffUsers(next.staffUsers);
    setCustomers(next.customers);
    setBills(next.bills);
    setPayments(next.payments);
    setNotifications(next.notifications);
    return next;
  }, []);

  // Inisialisasi data: Demo Mode vs Firebase Firestore Realtime + Offline Persistence
  useEffect(() => {
    if (mode === 'demo') {
      const snap = loadDemoDb();
      setSettings(snap.settings);
      setStaffUsers(snap.staffUsers);
      setCustomers(snap.customers);
      setBills(snap.bills);
      setPayments(snap.payments);
      setNotifications(snap.notifications);
      setLoading(false);

      // Realtime sync lintas tab browser di Mode Demo
      const onStorage = (e: StorageEvent) => {
        if (e.key === DEMO_STORAGE_KEY) {
          const fresh = loadDemoDb();
          setSettings(fresh.settings);
          setStaffUsers(fresh.staffUsers);
          setCustomers(fresh.customers);
          setBills(fresh.bills);
          setPayments(fresh.payments);
          setNotifications(fresh.notifications);
        }
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }

    if (!db || !auth) {
      setLoading(false);
      return;
    }

    const unsubs: Array<() => void> = [];

    // Auth listener untuk staf (Firebase Auth)
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && db) {
        try {
          const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
          if (userSnap.exists()) {
            const data = userSnap.data() as StaffUser;
            if (data.active === false) {
              setForcedLogoutReason(
                'Akun Anda telah dinonaktifkan oleh Super Admin. Hubungi pengurus untuk informasi lebih lanjut.'
              );
              persistSession(null);
              await signOut(auth!).catch(() => undefined);
            } else {
              persistSession({
                role: data.role,
                uid: fbUser.uid,
                name: data.name,
                email: data.email,
                qrToken: data.qrToken,
              });
            }
          } else {
            setForcedLogoutReason('Akun pengurus Anda tidak terdaftar atau telah dihapus.');
            persistSession(null);
            await signOut(auth!).catch(() => undefined);
          }
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          if (code === 'permission-denied') {
            setForcedLogoutReason(
              'Akun Anda telah dinonaktifkan oleh Super Admin. Hubungi pengurus untuk informasi lebih lanjut.'
            );
            persistSession(null);
            await signOut(auth!).catch(() => undefined);
          }
          // Saat benar-benar offline (unavailable), pertahankan session lokal
        }
      }
      setLoading(false);
    });
    unsubs.push(unsubAuth);

    // Realtime Firestore listeners (includeMetadataChanges untuk indikator sinkronisasi offline)
    unsubs.push(
      onSnapshot(doc(db, 'settings', 'app'), (snap) => {
        if (snap.exists()) {
          setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AppSettings>) });
        }
      })
    );

    unsubs.push(
      onSnapshot(collection(db, 'users'), { includeMetadataChanges: true }, (snap) => {
        setStaffUsers(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<StaffUser, 'uid'>) })));
        if (snap.metadata.hasPendingWrites) setHasPendingSync(true);
      })
    );

    unsubs.push(
      onSnapshot(collection(db, 'customers'), { includeMetadataChanges: true }, (snap) => {
        setCustomers(
          snap.docs
            .map((d) => ({ customerCode: d.id, ...(d.data() as Omit<Customer, 'customerCode'>) }))
            .sort((a, b) => a.customerCode.localeCompare(b.customerCode))
        );
        setHasPendingSync(snap.metadata.hasPendingWrites);
      })
    );

    unsubs.push(
      onSnapshot(collection(db, 'bills'), { includeMetadataChanges: true }, (snap) => {
        setBills(
          snap.docs
            .map((d) => ({ billId: d.id, ...(d.data() as Omit<Bill, 'billId'>) }))
            .sort((a, b) => b.period.localeCompare(a.period))
        );
        if (snap.metadata.hasPendingWrites) setHasPendingSync(true);
      })
    );

    unsubs.push(
      onSnapshot(collection(db, 'payments'), { includeMetadataChanges: true }, (snap) => {
        setPayments(
          snap.docs
            .map((d) => ({ paymentId: d.id, ...(d.data() as Omit<Payment, 'paymentId'>) }))
            .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
        );
        if (snap.metadata.hasPendingWrites) setHasPendingSync(true);
      })
    );

    unsubs.push(
      onSnapshot(collection(db, 'notifications'), (snap) => {
        setNotifications(
          snap.docs
            .map((d) => ({ notifId: d.id, ...(d.data() as Omit<AppNotification, 'notifId'>) }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      })
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [mode, persistSession]);

  // --- REALTIME SESSION WATCHDOG (MODE DEMO) ---
  useEffect(() => {
    if (mode !== 'demo' || !session) return;

    if (session.role === 'pelanggan') {
      const cust = customers.find((c) => c.customerCode === session.customerCode);
      if (customers.length > 0 && (!cust || cust.active === false)) {
        setForcedLogoutReason('Akses akun pelanggan ini sedang tidak aktif atau telah dihapus.');
        persistSession(null);
      }
      return;
    }

    const staff = staffUsers.find((u) => u.uid === session.uid);
    if (staffUsers.length > 0 && (!staff || staff.active === false)) {
      setForcedLogoutReason(
        'Akun Anda telah dinonaktifkan atau dihapus oleh Super Admin. Anda otomatis dikeluarkan.'
      );
      persistSession(null);
    } else if (staff && (staff.role !== session.role || staff.name !== session.name)) {
      persistSession({
        ...session,
        role: staff.role,
        name: staff.name,
        email: staff.email,
        qrToken: staff.qrToken,
      });
    }
  }, [customers, mode, persistSession, session, staffUsers]);

  // --- REALTIME SESSION WATCHDOG (FIREBASE): OTOMATIS LOGOUT SEKETIKA SAAT DINONAKTIFKAN / DIHAPUS ---
  useEffect(() => {
    if (mode !== 'firebase' || !db || !session) return;

    const forceSignOut = (reason: string) => {
      setForcedLogoutReason(reason);
      persistSession(null);
      if (auth?.currentUser) {
        void signOut(auth).catch(() => undefined);
      }
    };

    if (session.role === 'pelanggan' && session.customerCode) {
      const unsubCust = onSnapshot(
        doc(db, 'customers', session.customerCode),
        (snap) => {
          if (!snap.exists() && !snap.metadata.fromCache) {
            forceSignOut('Data pelanggan Anda telah dihapus oleh pengurus.');
            return;
          }
          if (snap.exists()) {
            const data = snap.data() as Customer;
            if (data.active === false) {
              forceSignOut('Status pelanggan Anda sedang dinonaktifkan oleh pengurus.');
            }
          }
        },
        () => undefined
      );
      return () => unsubCust();
    }

    const activeUid = session.uid;
    const unsubSelf = onSnapshot(
      doc(db, 'users', activeUid),
      (snap) => {
        if (!snap.exists() && !snap.metadata.fromCache) {
          forceSignOut(
            'Akun pengurus Anda telah dihapus oleh Super Admin. Anda otomatis dikeluarkan.'
          );
          return;
        }
        if (snap.exists()) {
          const data = snap.data() as StaffUser;
          if (data.active === false) {
            forceSignOut(
              'Akun Anda telah dinonaktifkan oleh Super Admin. Anda otomatis dikeluarkan.'
            );
            return;
          }
          setSession((prev) => {
            if (!prev || prev.uid !== activeUid) return prev;
            if (
              data.role === prev.role &&
              data.name === prev.name &&
              data.email === prev.email &&
              data.qrToken === prev.qrToken
            ) {
              return prev;
            }
            const next: AuthSession = {
              ...prev,
              role: data.role,
              name: data.name,
              email: data.email,
              qrToken: data.qrToken,
            };
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
            return next;
          });
        }
      },
      (err) => {
        // Saat Super Admin menonaktifkan akun, firestore.rules langsung menolak akses baca users/{uid}
        // dengan kode 'permission-denied' -> langsung tendang keluar seketika!
        if (err.code === 'permission-denied') {
          forceSignOut(
            'Akun Anda telah dinonaktifkan oleh Super Admin. Anda otomatis dikeluarkan.'
          );
        }
      }
    );

    return () => unsubSelf();
  }, [mode, persistSession, session?.uid, session?.role, session?.customerCode]);

  // --- AUTH ---
  const loginStaffWithEmail = useCallback(
    async (email: string, password: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        throw new Error('Email dan password wajib diisi.');
      }
      setForcedLogoutReason('');

      if (mode === 'demo') {
        const snap = loadDemoDb();
        const found = snap.staffUsers.find(
          (u) => u.email.toLowerCase() === normalizedEmail
        );
        if (!found) {
          throw new Error('Akun staf tidak ditemukan. Cek kembali email Anda.');
        }
        if (!found.active) {
          throw new Error('Akun staf ini sedang dinonaktifkan oleh Super Admin.');
        }
        if (found.demoPassword && found.demoPassword !== password) {
          throw new Error('Password salah. Silakan coba lagi.');
        }
        persistSession({
          role: found.role,
          uid: found.uid,
          name: found.name,
          email: found.email,
          qrToken: found.qrToken,
        });
        return;
      }

      if (!auth || !db) throw new Error('Firebase belum terkonfigurasi.');
      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/user-disabled') {
          throw new Error('Akun Anda sedang dinonaktifkan oleh Super Admin. Tidak dapat login.');
        }
        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found'
        ) {
          throw new Error('Email atau password salah. Silakan periksa kembali.');
        }
        throw err;
      }
      const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (!userSnap.exists()) {
        await signOut(auth);
        throw new Error('Profil hak akses akun belum terdaftar di database (collection users).');
      }
      const staffData = userSnap.data() as StaffUser;
      if (staffData.active === false) {
        await signOut(auth);
        throw new Error('Akun staf ini sedang dinonaktifkan oleh Super Admin.');
      }
      persistSession({
        role: staffData.role,
        uid: cred.user.uid,
        name: staffData.name,
        email: staffData.email,
        qrToken: staffData.qrToken,
      });
    },
    [mode, persistSession]
  );

  const loginCustomerByCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) throw new Error('Masukkan ID / Nomor Pelanggan terlebih dahulu.');
      setForcedLogoutReason('');

      if (mode === 'demo') {
        const snap = loadDemoDb();
        const customer = snap.customers.find((c) => c.customerCode.toUpperCase() === code);
        if (!customer) {
          throw new Error(`ID Pelanggan "${code}" tidak ditemukan. Contoh di mode demo: BH-001`);
        }
        if (!customer.active) {
          throw new Error('Status pelanggan ini sedang tidak aktif. Hubungi pengurus musholla.');
        }
        persistSession({
          role: 'pelanggan',
          uid: `cust-${customer.customerCode}`,
          name: customer.name,
          customerCode: customer.customerCode,
        });
        return;
      }

      if (!db) throw new Error('Database belum terkonfigurasi.');
      const custSnap = await getDoc(doc(db, 'customers', code));
      if (!custSnap.exists()) {
        throw new Error(`ID Pelanggan "${code}" tidak ditemukan. Periksa kode di kartu pelanggan Anda.`);
      }
      const customer = custSnap.data() as Customer;
      if (customer.active === false) {
        throw new Error('Status pelanggan sedang tidak aktif. Hubungi pengurus musholla.');
      }
      persistSession({
        role: 'pelanggan',
        uid: `cust-${code}`,
        name: customer.name,
        customerCode: code,
      });
    },
    [mode, persistSession]
  );

  const loginWithQr = useCallback(
    async (rawQrText: string): Promise<{ role: AuthSession['role']; name: string }> => {
      const parsed = parseQrPayload(rawQrText);

      if (parsed.kind === 'customer') {
        await loginCustomerByCode(parsed.customerCode);
        const target = customers.find((c) => c.customerCode === parsed.customerCode);
        return { role: 'pelanggan', name: target?.name || parsed.customerCode };
      }

      if (parsed.kind === 'staff') {
        if (mode === 'demo') {
          const snap = loadDemoDb();
          const staff = snap.staffUsers.find((u) => u.qrToken === parsed.qrToken);
          if (!staff) {
            throw new Error('QR Kartu Pengurus tidak valid atau sudah dicabut oleh Super Admin.');
          }
          if (!staff.active) {
            throw new Error('Akun pengurus ini sedang dinonaktifkan.');
          }
          persistSession({
            role: staff.role,
            uid: staff.uid,
            name: staff.name,
            email: staff.email,
            qrToken: staff.qrToken,
          });
          return { role: staff.role, name: staff.name };
        }

        // Production Firebase: verifikasi token QR melalui Netlify Function -> Firebase Custom Auth Token
        if (!navigator.onLine) {
          throw new Error('Login QR Kartu Pengurus pertama kali membutuhkan koneksi internet.');
        }
        if (!auth) throw new Error('Firebase Auth belum terkonfigurasi.');

        const res = await fetch(getApiUrl('/api/qr-login'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrToken: parsed.qrToken }),
        });
        const data = (await res.json()) as {
          customToken?: string;
          user?: { uid: string; name: string; email: string; role: StaffRole; qrToken: string };
          error?: string;
        };
        if (!res.ok || !data.customToken || !data.user) {
          throw new Error(data.error || 'QR Kartu Pengurus tidak valid atau sudah dicabut.');
        }

        await signInWithCustomToken(auth, data.customToken);
        persistSession({
          role: data.user.role,
          uid: data.user.uid,
          name: data.user.name,
          email: data.user.email,
          qrToken: data.user.qrToken,
        });
        return { role: data.user.role, name: data.user.name };
      }

      throw new Error('Kode QR tidak dikenali. Pastikan memindai Kartu Pelanggan atau Kartu Pengurus PAM Baitul Hikmah.');
    },
    [customers, loginCustomerByCode, mode, persistSession]
  );

  const logout = useCallback(async () => {
    if (mode === 'firebase' && auth?.currentUser) {
      await signOut(auth);
    }
    persistSession(null);
  }, [mode, persistSession]);

  // --- PUSH NOTIFICATION REGISTRATION ---
  const enablePushNotifications = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const res = await requestAndGetPushToken();
    if (!res.ok) {
      return { ok: false, message: res.message };
    }
    setPushEnabled(true);
    if (!res.token || !session) return { ok: true, message: res.message };

    if (mode === 'firebase' && db) {
      if (session.role === 'pelanggan' && session.customerCode) {
        await updateDoc(doc(db, 'customers', session.customerCode), {
          fcmTokens: arrayUnion(res.token),
        });
      } else {
        await updateDoc(doc(db, 'users', session.uid), {
          fcmTokens: arrayUnion(res.token),
        });
      }
    }
    return { ok: true, message: res.message };
  }, [mode, session]);

  // --- NOTIFICATIONS HELPER ---
  const pushInternalNotification = useCallback(
    async (notif: Omit<AppNotification, 'notifId' | 'read' | 'createdAt'>, targetTokens: string[]) => {
      const fullNotif: AppNotification = {
        ...notif,
        notifId: generateId('NTF'),
        read: false,
        createdAt: new Date().toISOString(),
      };

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          notifications: [fullNotif, ...prev.notifications].slice(0, 120),
        }));
      } else if (db) {
        await setDoc(doc(db, 'notifications', fullNotif.notifId), fullNotif);
      }

      await triggerPushNotification({
        tokens: targetTokens,
        title: fullNotif.title,
        body: fullNotif.body,
        data: { type: fullNotif.type, targetId: fullNotif.targetId },
      });
    },
    [mode, mutateDemoDb]
  );

  // --- CUSTOMERS ---
  const saveCustomer = useCallback(
    async (input: SaveCustomerInput, isEdit = false): Promise<Customer> => {
      const now = new Date().toISOString();
      const existingList = mode === 'demo' ? loadDemoDb().customers : customers;
      const existingBills = mode === 'demo' ? loadDemoDb().bills : bills;

      let code = input.customerCode?.trim().toUpperCase() || '';
      if (!code) {
        // Generate ID otomatis BH-001, BH-002, dst.
        const maxNum = existingList.reduce((max, c) => {
          const match = c.customerCode.match(/(\d+)$/);
          const n = match ? Number(match[1]) : 0;
          return Math.max(max, n);
        }, 0);
        code = `BH-${String(maxNum + 1).padStart(3, '0')}`;
      }

      const existing = existingList.find((c) => c.customerCode === code);
      if (!isEdit && existing) {
        throw new Error(`ID Pelanggan "${code}" sudah terdaftar atas nama ${existing.name}.`);
      }

      const parsedInitialMeter = Math.max(0, Number(input.initialMeter) || 0);
      const parsedOpeningArrears = Math.max(0, Math.round(Number(input.openingArrears) || 0));
      const openingBillId = `${code}_${OPENING_ARREARS_PERIOD}`;
      const existingOpeningBill = existingBills.find((b) => b.billId === openingBillId);

      if (existingOpeningBill && parsedOpeningArrears < existingOpeningBill.paidAmount) {
        throw new Error(
          `Tunggakan awal tidak boleh lebih kecil dari jumlah yang sudah dibayar (${formatRupiah(existingOpeningBill.paidAmount)}).`
        );
      }

      let openingBillAction: { type: 'set'; bill: Bill } | { type: 'delete'; billId: string } | null = null;
      let nextBillsList = existingBills;

      if (parsedOpeningArrears > 0) {
        const paidAmount = existingOpeningBill?.paidAmount || 0;
        const remainingAmount = Math.max(0, parsedOpeningArrears - paidAmount);
        const status = remainingAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
        const openingBill: Bill = {
          billId: openingBillId,
          customerCode: code,
          customerName: input.name.trim(),
          period: OPENING_ARREARS_PERIOD,
          year: 0,
          month: 0,
          prevMeter: parsedInitialMeter,
          currMeter: parsedInitialMeter,
          usage: 0,
          tarifPerKibik: 0,
          usageCharge: 0,
          adminFee: 0,
          totalBill: parsedOpeningArrears,
          paidAmount,
          remainingAmount,
          status,
          notes: 'Sisa tunggakan lama (buku manual)',
          recordedByUid: existingOpeningBill?.recordedByUid || session?.uid || 'system',
          recordedByName: existingOpeningBill?.recordedByName || session?.name || 'Admin',
          recordedAt: existingOpeningBill?.recordedAt || now,
          updatedAt: now,
        };
        openingBillAction = { type: 'set', bill: openingBill };
        nextBillsList = existingOpeningBill
          ? existingBills.map((b) => (b.billId === openingBillId ? openingBill : b))
          : [openingBill, ...existingBills];
      } else if (existingOpeningBill && existingOpeningBill.paidAmount === 0) {
        openingBillAction = { type: 'delete', billId: openingBillId };
        nextBillsList = existingBills.filter((b) => b.billId !== openingBillId);
      }

      const nextTotalArrears = computeCustomerArrears(code, nextBillsList);
      const usedFreePeriod =
        existing?.freeFirstMonthPeriod ||
        nextBillsList.find(
          (b) =>
            b.customerCode === code &&
            b.period !== OPENING_ARREARS_PERIOD &&
            b.isFreeFirstMonth
        )?.period ||
        '';
      const nextFreeFirstMonth = usedFreePeriod
        ? true
        : input.freeFirstMonth ?? existing?.freeFirstMonth ?? false;

      const customer: Customer = existing
        ? {
            ...existing,
            name: input.name.trim(),
            address: input.address.trim(),
            phone: input.phone.trim(),
            initialMeter: parsedInitialMeter,
            // Jika belum pernah ada pencatatan bulanan, sinkronkan lastMeter dengan initialMeter baru
            lastMeter: existing.lastPeriod ? existing.lastMeter : parsedInitialMeter,
            totalArrears: nextTotalArrears,
            freeFirstMonth: nextFreeFirstMonth,
            freeFirstMonthPeriod: usedFreePeriod,
            active: input.active ?? existing.active,
            updatedAt: now,
          }
        : {
            customerCode: code,
            name: input.name.trim(),
            address: input.address.trim(),
            phone: input.phone.trim(),
            initialMeter: parsedInitialMeter,
            lastMeter: parsedInitialMeter,
            lastPeriod: '',
            totalArrears: nextTotalArrears,
            freeFirstMonth: Boolean(input.freeFirstMonth),
            freeFirstMonthPeriod: '',
            active: input.active ?? true,
            fcmTokens: [],
            createdAt: now,
            updatedAt: now,
          };

      if (mode === 'demo') {
        mutateDemoDb((prev) => {
          const exists = prev.customers.some((c) => c.customerCode === code);
          const nextCustomers = exists
            ? prev.customers.map((c) => (c.customerCode === code ? customer : c))
            : [...prev.customers, customer];
          return { ...prev, customers: nextCustomers, bills: nextBillsList };
        });
      } else if (db) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'customers', code), customer, { merge: true });
        if (openingBillAction?.type === 'set') {
          batch.set(doc(db, 'bills', openingBillAction.bill.billId), openingBillAction.bill);
        } else if (openingBillAction?.type === 'delete') {
          batch.delete(doc(db, 'bills', openingBillAction.billId));
        }
        await batch.commit();
      }

      return customer;
    },
    [bills, customers, mode, mutateDemoDb, session]
  );

  // --- DELETE CUSTOMER (SUPER ADMIN & BENDAHARA) ---
  const deleteCustomer = useCallback(
    async (customerCode: string): Promise<void> => {
      if (!session || (session.role !== 'super_admin' && session.role !== 'bendahara')) {
        throw new Error('Hanya Super Admin atau Bendahara Musholla yang dapat menghapus pelanggan.');
      }

      const code = customerCode.trim().toUpperCase();
      if (!code) throw new Error('ID Pelanggan tidak valid.');

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          customers: prev.customers.filter((c) => c.customerCode !== code),
          bills: prev.bills.filter((b) => b.customerCode !== code),
        }));
        return;
      }

      if (!db) throw new Error('Database belum terkonfigurasi.');

      const relatedBillIds = bills
        .filter((b) => b.customerCode === code)
        .map((b) => b.billId);

      // Firestore batch limit 500 operasi — aman untuk riwayat tagihan per pelanggan
      const batch = writeBatch(db);
      batch.delete(doc(db, 'customers', code));
      relatedBillIds.forEach((billId) => {
        batch.delete(doc(db!, 'bills', billId));
      });
      await batch.commit();
    },
    [bills, mode, mutateDemoDb, session]
  );

  // --- RECORD METER READING (INPUT JUMLAH KIBIK) ---
  const recordMeterReading = useCallback(
    async (input: RecordMeterInput): Promise<Bill> => {
      if (!session || session.role === 'pelanggan') {
        throw new Error('Anda tidak memiliki izin mencatat angka meteran.');
      }

      const currentCustomers = mode === 'demo' ? loadDemoDb().customers : customers;
      const currentBills = mode === 'demo' ? loadDemoDb().bills : bills;
      const currentSettings = mode === 'demo' ? loadDemoDb().settings : settings;

      const customer = currentCustomers.find((c) => c.customerCode === input.customerCode);
      if (!customer) throw new Error('Data pelanggan tidak ditemukan.');

      const [yearStr, monthStr] = input.period.split('-');
      const year = Number(yearStr);
      const month = Number(monthStr);
      if (!year || !month || month < 1 || month > 12) {
        throw new Error('Format periode bulan tidak valid (YYYY-MM).');
      }

      const billId = `${customer.customerCode}_${input.period}`;
      const existingBill = currentBills.find((b) => b.billId === billId);

      // Cari angka meteran bulan sebelumnya secara kronologis (abaikan tagihan Tunggakan Awal 0000-00)
      const earlierBills = currentBills
        .filter(
          (b) =>
            b.customerCode === customer.customerCode &&
            b.period !== OPENING_ARREARS_PERIOD &&
            b.period < input.period
        )
        .sort((a, b) => b.period.localeCompare(a.period));

      const prevMeter =
        earlierBills.length > 0
          ? earlierBills[0].currMeter
          : existingBill
            ? existingBill.prevMeter
            : customer.initialMeter;

      const currMeter = Number(input.currMeter);
      if (Number.isNaN(currMeter) || currMeter < prevMeter) {
        throw new Error(
          `Angka kibik (${currMeter}) tidak boleh lebih kecil dari bulan sebelumnya (${prevMeter} m³).`
        );
      }

      const usage = currMeter - prevMeter;
      const isFreeFirstMonth = isBillFreeFirstMonth(customer, currentBills, input.period);
      const tarifPerKibik = isFreeFirstMonth
        ? 0
        : existingBill && !existingBill.isFreeFirstMonth
          ? existingBill.tarifPerKibik
          : currentSettings.tarifPerKibik;
      const adminFee = isFreeFirstMonth
        ? 0
        : existingBill && !existingBill.isFreeFirstMonth
          ? existingBill.adminFee
          : currentSettings.biayaAdmin;
      const usageCharge = isFreeFirstMonth ? 0 : usage * tarifPerKibik;
      const totalBill = isFreeFirstMonth ? 0 : usageCharge + adminFee; // Biaya admin tetap kena meski pemakaian = 0, kecuali promo Gratis Bulan Pertama
      const paidAmount = isFreeFirstMonth ? 0 : existingBill ? existingBill.paidAmount : 0;
      const remainingAmount = Math.max(0, totalBill - paidAmount);
      const status =
        isFreeFirstMonth || remainingAmount === 0
          ? 'paid'
          : paidAmount > 0
            ? 'partial'
            : 'unpaid';

      const now = new Date().toISOString();
      const bill: Bill = {
        billId,
        customerCode: customer.customerCode,
        customerName: customer.name,
        period: input.period,
        year,
        month,
        prevMeter,
        currMeter,
        usage,
        tarifPerKibik,
        usageCharge,
        adminFee,
        totalBill,
        paidAmount,
        remainingAmount,
        status,
        isFreeFirstMonth,
        notes:
          input.notes !== undefined
            ? input.notes.trim() ||
              (isFreeFirstMonth ? 'Gratis bulan pertama (Pelanggan Baru)' : '')
            : existingBill?.notes ||
              (isFreeFirstMonth ? 'Gratis bulan pertama (Pelanggan Baru)' : ''),
        recordedByUid: session.uid,
        recordedByName: session.name,
        recordedAt: existingBill?.recordedAt || now,
        updatedAt: now,
      };

      const updatedBillsList = existingBill
        ? currentBills.map((b) => (b.billId === billId ? bill : b))
        : [bill, ...currentBills];

      const latestBillForCustomer = updatedBillsList
        .filter(
          (b) => b.customerCode === customer.customerCode && b.period !== OPENING_ARREARS_PERIOD
        )
        .sort((a, b) => b.period.localeCompare(a.period))[0];

      const newTotalArrears = computeCustomerArrears(customer.customerCode, updatedBillsList);

      const updatedCustomer: Customer = {
        ...customer,
        lastMeter: latestBillForCustomer ? latestBillForCustomer.currMeter : currMeter,
        lastPeriod: latestBillForCustomer ? latestBillForCustomer.period : input.period,
        totalArrears: newTotalArrears,
        ...(isFreeFirstMonth
          ? { freeFirstMonth: true, freeFirstMonthPeriod: input.period }
          : {}),
        updatedAt: now,
      };

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          bills: updatedBillsList,
          customers: prev.customers.map((c) =>
            c.customerCode === customer.customerCode ? updatedCustomer : c
          ),
        }));
      } else if (db) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'bills', billId), bill);
        batch.set(doc(db, 'customers', customer.customerCode), updatedCustomer, { merge: true });
        await batch.commit();
      }

      // Notifikasi otomatis ke Pelanggan saat tagihan bulan baru terbit
      await pushInternalNotification(
        {
          targetType: 'customer',
          targetId: customer.customerCode,
          title: isFreeFirstMonth
            ? `Meteran ${formatPeriod(input.period)} Tercatat (Gratis Bln 1)`
            : `Tagihan ${formatPeriod(input.period)} Terbit`,
          body: isFreeFirstMonth
            ? `Pemakaian ${usage} m³ (${prevMeter} → ${currMeter} m³). Tagihan Rp 0 • Lunas (Promo Gratis 1 Bulan Pertama Pelanggan Baru).`
            : `Pemakaian ${usage} m³ (${formatRupiah(usageCharge)}) + Admin ${formatRupiah(adminFee)} = ${formatRupiah(totalBill)}. Total tunggakan: ${formatRupiah(newTotalArrears)}.`,
          type: 'bill_created',
        },
        customer.fcmTokens || []
      );

      return bill;
    },
    [bills, customers, mode, mutateDemoDb, pushInternalNotification, session, settings]
  );

  // --- DELETE / BATALKAN TAGIHAN BELUM DIBAYAR (OTOMATIS RAPIKAN CUSTOMERS) ---
  const deleteBill = useCallback(
    async (billId: string): Promise<void> => {
      if (!session || (session.role !== 'super_admin' && session.role !== 'bendahara')) {
        throw new Error('Hanya Super Admin atau Bendahara Musholla yang dapat membatalkan tagihan.');
      }

      const currentCustomers = mode === 'demo' ? loadDemoDb().customers : customers;
      const currentBills = mode === 'demo' ? loadDemoDb().bills : bills;
      const currentPayments = mode === 'demo' ? loadDemoDb().payments : payments;

      const bill = currentBills.find((b) => b.billId === billId);
      if (!bill) throw new Error('Data tagihan tidak ditemukan.');
      if (bill.period === OPENING_ARREARS_PERIOD) {
        throw new Error('Tunggakan awal diubah menjadi 0 melalui menu Edit Data Pelanggan.');
      }

      const hasRelatedPayments = currentPayments.some((p) => p.billId === billId);
      if (bill.paidAmount > 0 || hasRelatedPayments) {
        throw new Error(
          'Tagihan ini sudah memiliki catatan pembayaran sehingga tidak dapat dibatalkan.'
        );
      }

      const newerBills = currentBills
        .filter(
          (b) =>
            b.customerCode === bill.customerCode &&
            b.period !== OPENING_ARREARS_PERIOD &&
            b.period > bill.period
        )
        .sort((a, b) => b.period.localeCompare(a.period));
      if (newerBills.length > 0) {
        throw new Error(
          `Tidak dapat menghapus tagihan ${formatPeriod(bill.period)} karena sudah ada pencatatan bulan yang lebih baru (${formatPeriod(newerBills[0].period)}). Hapus dari bulan terbaru terlebih dahulu.`
        );
      }

      const customer = currentCustomers.find((c) => c.customerCode === bill.customerCode);
      const remainingBills = currentBills.filter((b) => b.billId !== billId);
      const latestRemainingMonthly = remainingBills
        .filter(
          (b) => b.customerCode === bill.customerCode && b.period !== OPENING_ARREARS_PERIOD
        )
        .sort((a, b) => b.period.localeCompare(a.period))[0];

      const now = new Date().toISOString();
      const updatedCustomer: Customer | null = customer
        ? {
            ...customer,
            lastMeter: latestRemainingMonthly
              ? latestRemainingMonthly.currMeter
              : customer.initialMeter,
            lastPeriod: latestRemainingMonthly ? latestRemainingMonthly.period : '',
            totalArrears: computeCustomerArrears(customer.customerCode, remainingBills),
            freeFirstMonthPeriod:
              customer.freeFirstMonthPeriod === bill.period
                ? ''
                : customer.freeFirstMonthPeriod || '',
            updatedAt: now,
          }
        : null;

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          bills: remainingBills,
          customers: updatedCustomer
            ? prev.customers.map((c) =>
                c.customerCode === updatedCustomer.customerCode ? updatedCustomer : c
              )
            : prev.customers,
        }));
        return;
      }

      if (!db) throw new Error('Database belum terkonfigurasi.');

      const batch = writeBatch(db);
      batch.delete(doc(db, 'bills', billId));
      if (updatedCustomer) {
        batch.set(doc(db, 'customers', updatedCustomer.customerCode), updatedCustomer, {
          merge: true,
        });
      }
      await batch.commit();
    },
    [bills, customers, mode, mutateDemoDb, payments, session]
  );

  // --- RECORD PAYMENT (LUNAS / CICIL / LUNASI TUNGGAKAN OTOMATIS) ---
  const recordPayment = useCallback(
    async (input: RecordPaymentInput): Promise<Payment[]> => {
      if (!session || session.role === 'pelanggan') {
        throw new Error('Anda tidak memiliki izin mencatat pembayaran.');
      }

      const amount = Math.round(Number(input.amount));
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Nominal pembayaran harus lebih besar dari Rp 0.');
      }

      const currentCustomers = mode === 'demo' ? loadDemoDb().customers : customers;
      const currentBills = mode === 'demo' ? loadDemoDb().bills : bills;
      const currentStaff = mode === 'demo' ? loadDemoDb().staffUsers : staffUsers;

      const customer = currentCustomers.find((c) => c.customerCode === input.customerCode);
      if (!customer) throw new Error('Pelanggan tidak ditemukan.');

      let targetBills: Bill[] = [];
      if (input.billId && !input.allocateOldest) {
        const single = currentBills.find((b) => b.billId === input.billId);
        if (!single) throw new Error('Tagihan yang dipilih tidak ditemukan.');
        if (single.remainingAmount <= 0) throw new Error('Tagihan bulan ini sudah lunas.');
        targetBills = [single];
      } else {
        targetBills = currentBills
          .filter((b) => b.customerCode === customer.customerCode && b.remainingAmount > 0)
          .sort((a, b) => a.period.localeCompare(b.period));
        if (targetBills.length === 0) {
          throw new Error('Pelanggan ini tidak memiliki tunggakan tagihan.');
        }
      }

      const totalOutstanding = targetBills.reduce((s, b) => s + b.remainingAmount, 0);
      if (amount > totalOutstanding) {
        throw new Error(
          `Nominal (${formatRupiah(amount)}) melebihi sisa tagihan (${formatRupiah(totalOutstanding)}).`
        );
      }

      const now = new Date().toISOString();
      const isDirectVerified = session.role === 'bendahara' || session.role === 'super_admin';
      let remainingCash = amount;
      const createdPayments: Payment[] = [];
      const updatedBillsMap = new Map<string, Bill>();

      for (const b of targetBills) {
        if (remainingCash <= 0) break;
        const payForThisBill = Math.min(remainingCash, b.remainingAmount);
        remainingCash -= payForThisBill;

        const nextPaid = b.paidAmount + payForThisBill;
        const nextRemaining = Math.max(0, b.totalBill - nextPaid);
        const nextStatus = nextRemaining === 0 ? 'paid' : 'partial';

        const updatedBill: Bill = {
          ...b,
          paidAmount: nextPaid,
          remainingAmount: nextRemaining,
          status: nextStatus,
          notes:
            input.note?.trim() ||
            (nextStatus === 'paid'
              ? 'Lunas'
              : `Cicil, sisa ${formatRupiah(nextRemaining)}`),
          updatedAt: now,
        };
        updatedBillsMap.set(b.billId, updatedBill);

        const payment: Payment = {
          paymentId: generateId('PAY'),
          receiptNo: generateReceiptNo(),
          customerCode: customer.customerCode,
          customerName: customer.name,
          billId: b.billId,
          period: b.period,
          amount: payForThisBill,
          method: input.method,
          note: input.note?.trim() || (nextStatus === 'paid' ? 'Lunas' : 'Cicilan'),
          collectorUid: session.uid,
          collectorName: session.name,
          collectorRole: session.role,
          depositStatus: isDirectVerified ? 'verified' : 'pending',
          ...(isDirectVerified
            ? {
                verifiedByUid: session.uid,
                verifiedByName: session.name,
                verifiedAt: now,
              }
            : {}),
          paidAt: now,
        };
        createdPayments.push(payment);
      }

      const nextBillsList = currentBills.map((b) => updatedBillsMap.get(b.billId) || b);
      const nextTotalArrears = computeCustomerArrears(customer.customerCode, nextBillsList);
      const updatedCustomer: Customer = {
        ...customer,
        totalArrears: nextTotalArrears,
        updatedAt: now,
      };

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          bills: nextBillsList,
          payments: [...createdPayments, ...prev.payments],
          customers: prev.customers.map((c) =>
            c.customerCode === customer.customerCode ? updatedCustomer : c
          ),
        }));
      } else if (db) {
        const batch = writeBatch(db);
        updatedBillsMap.forEach((b) => batch.set(doc(db!, 'bills', b.billId), b));
        createdPayments.forEach((p) => batch.set(doc(db!, 'payments', p.paymentId), p));
        batch.set(doc(db, 'customers', customer.customerCode), updatedCustomer, { merge: true });
        await batch.commit();
      }

      // 1. Notifikasi ke Pelanggan: pembayaran berhasil dicatat
      const periodSummary = createdPayments.map((p) => formatPeriod(p.period)).join(', ');
      await pushInternalNotification(
        {
          targetType: 'customer',
          targetId: customer.customerCode,
          title: 'Pembayaran Air Diterima',
          body: `Terima kasih! Pembayaran ${formatRupiah(amount)} untuk ${periodSummary} telah dicatat oleh ${session.name}. Sisa tunggakan: ${formatRupiah(nextTotalArrears)}.`,
          type: 'payment_recorded',
        },
        customer.fcmTokens || []
      );

      // 2. Notifikasi ke Bendahara jika dicatat oleh Penagih
      if (session.role === 'penagih') {
        const bendaharaTokens = currentStaff
          .filter((u) => u.active && (u.role === 'bendahara' || u.role === 'super_admin'))
          .flatMap((u) => u.fcmTokens || []);
        await pushInternalNotification(
          {
            targetType: 'role',
            targetId: 'bendahara',
            title: `Pembayaran Masuk dari ${session.name}`,
            body: `${customer.name} (${customer.customerCode}) membayar ${formatRupiah(amount)} (${periodSummary}). Menunggu verifikasi setoran.`,
            type: 'payment_recorded',
          },
          bendaharaTokens
        );
      }

      return createdPayments;
    },
    [bills, customers, mode, mutateDemoDb, pushInternalNotification, session, staffUsers]
  );

  // --- VERIFY COLLECTOR DEPOSITS (BENDAHARA / SUPER ADMIN) ---
  const verifyDeposits = useCallback(
    async (paymentIds: string[]) => {
      if (!session || (session.role !== 'bendahara' && session.role !== 'super_admin')) {
        throw new Error('Hanya Bendahara Musholla atau Super Admin yang dapat memverifikasi setoran.');
      }
      if (paymentIds.length === 0) return;

      const now = new Date().toISOString();
      const idSet = new Set(paymentIds);

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          payments: prev.payments.map((p) =>
            idSet.has(p.paymentId)
              ? {
                  ...p,
                  depositStatus: 'verified',
                  verifiedByUid: session.uid,
                  verifiedByName: session.name,
                  verifiedAt: now,
                }
              : p
          ),
        }));
      } else if (db) {
        const batch = writeBatch(db);
        paymentIds.forEach((id) => {
          batch.update(doc(db!, 'payments', id), {
            depositStatus: 'verified',
            verifiedByUid: session.uid,
            verifiedByName: session.name,
            verifiedAt: now,
          });
        });
        await batch.commit();
      }
    },
    [mode, mutateDemoDb, session]
  );

  // --- SETTINGS (SUPER ADMIN) ---
  const updateSettings = useCallback(
    async (updates: Partial<AppSettings>) => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat mengubah pengaturan tarif & profil.');
      }
      const next: AppSettings = {
        ...settings,
        ...updates,
        updatedAt: new Date().toISOString(),
        updatedBy: session.name,
      };
      if (mode === 'demo') {
        mutateDemoDb((prev) => ({ ...prev, settings: next }));
      } else if (db) {
        await setDoc(doc(db, 'settings', 'app'), next, { merge: true });
      }
    },
    [mode, mutateDemoDb, session, settings]
  );

  // --- STAFF MANAGEMENT & QR TOKEN ROTATION (SUPER ADMIN) ---
  const createStaffUser = useCallback(
    async (input: CreateStaffInput): Promise<StaffUser> => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat menambah akun pengurus.');
      }
      const normalizedEmail = input.email.trim().toLowerCase();
      if (!input.password || input.password.length < 6) {
        throw new Error('Password minimal harus 6 karakter.');
      }

      const existing = staffUsers.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (existing) throw new Error(`Email ${normalizedEmail} sudah terdaftar.`);

      if (mode === 'demo') {
        const newStaff: StaffUser = {
          uid: generateId('STAFF'),
          name: input.name.trim(),
          email: normalizedEmail,
          phone: input.phone.trim(),
          role: input.role,
          qrToken: generateQrToken(24),
          active: true,
          fcmTokens: [],
          createdAt: new Date().toISOString(),
          demoPassword: input.password,
        };
        mutateDemoDb((prev) => ({
          ...prev,
          staffUsers: [...prev.staffUsers, newStaff],
        }));
        return newStaff;
      }

      if (!navigator.onLine) {
        throw new Error('Menambah akun pengurus baru membutuhkan koneksi internet.');
      }
      if (!auth?.currentUser) {
        throw new Error('Sesi autentikasi Super Admin tidak ditemukan. Silakan login ulang.');
      }

      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch(getApiUrl('/api/manage-staff'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: 'create',
          name: input.name.trim(),
          email: normalizedEmail,
          phone: input.phone.trim(),
          role: input.role,
          password: input.password,
        }),
      });
      const data = (await res.json()) as { staff?: StaffUser; error?: string };
      if (!res.ok || !data.staff) {
        throw new Error(data.error || 'Gagal membuat akun pengurus di Firebase Authentication.');
      }
      return data.staff;
    },
    [mode, mutateDemoDb, session, staffUsers]
  );

  const updateStaffUser = useCallback(
    async (input: UpdateStaffInput): Promise<StaffUser> => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat mengubah data pengurus.');
      }
      const normalizedEmail = input.email.trim().toLowerCase();
      if (!input.name.trim() || !normalizedEmail) {
        throw new Error('Nama lengkap dan email wajib diisi.');
      }
      if (input.uid === session.uid && input.role !== 'super_admin') {
        throw new Error('Anda tidak dapat menurunkan role Super Admin milik akun sendiri.');
      }

      const duplicate = staffUsers.find(
        (u) => u.uid !== input.uid && u.email.toLowerCase() === normalizedEmail
      );
      if (duplicate) {
        throw new Error(`Email ${normalizedEmail} sudah digunakan oleh ${duplicate.name}.`);
      }

      if (mode === 'demo') {
        let updatedTarget: StaffUser | null = null;
        mutateDemoDb((prev) => ({
          ...prev,
          staffUsers: prev.staffUsers.map((u) => {
            if (u.uid !== input.uid) return u;
            updatedTarget = {
              ...u,
              name: input.name.trim(),
              email: normalizedEmail,
              phone: input.phone.trim(),
              role: input.role,
            };
            return updatedTarget;
          }),
        }));
        if (!updatedTarget) throw new Error('Data pengurus tidak ditemukan.');
        if (input.uid === session.uid) {
          persistSession({ ...session, name: input.name.trim(), email: normalizedEmail });
        }
        return updatedTarget;
      }

      if (!navigator.onLine) {
        throw new Error('Mengubah data pengurus membutuhkan koneksi internet.');
      }
      if (!auth?.currentUser) {
        throw new Error('Sesi autentikasi Super Admin tidak ditemukan. Silakan login ulang.');
      }

      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch(getApiUrl('/api/manage-staff'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: 'update',
          uid: input.uid,
          name: input.name.trim(),
          email: normalizedEmail,
          phone: input.phone.trim(),
          role: input.role,
        }),
      });
      const data = (await res.json()) as { staff?: StaffUser; error?: string };
      if (!res.ok || !data.staff) {
        throw new Error(data.error || 'Gagal menyimpan perubahan data pengurus.');
      }
      if (input.uid === session.uid) {
        persistSession({ ...session, name: data.staff.name, email: data.staff.email });
      }
      return data.staff;
    },
    [mode, mutateDemoDb, persistSession, session, staffUsers]
  );

  const deleteStaffUser = useCallback(
    async (uid: string): Promise<void> => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat menghapus akun pengurus.');
      }
      if (uid === session.uid) {
        throw new Error('Anda tidak dapat menghapus akun Super Admin yang sedang digunakan.');
      }

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          staffUsers: prev.staffUsers.filter((u) => u.uid !== uid),
        }));
        return;
      }

      if (!navigator.onLine) {
        throw new Error('Menghapus akun pengurus membutuhkan koneksi internet.');
      }
      if (!auth?.currentUser) {
        throw new Error('Sesi autentikasi Super Admin tidak ditemukan. Silakan login ulang.');
      }

      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch(getApiUrl('/api/manage-staff'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: 'delete',
          uid,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal menghapus akun pengurus.');
      }
    },
    [mode, mutateDemoDb, session]
  );

  const resetStaffPassword = useCallback(
    async (uid: string, newPassword: string): Promise<void> => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat mengatur ulang password pengurus.');
      }
      if (!newPassword || newPassword.length < 6) {
        throw new Error('Password baru minimal harus 6 karakter.');
      }

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          staffUsers: prev.staffUsers.map((u) =>
            u.uid === uid ? { ...u, demoPassword: newPassword } : u
          ),
        }));
        return;
      }

      if (!navigator.onLine) {
        throw new Error('Mengatur password pengurus membutuhkan koneksi internet.');
      }
      if (!auth?.currentUser) {
        throw new Error('Sesi autentikasi Super Admin tidak ditemukan. Silakan login ulang.');
      }

      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch(getApiUrl('/api/manage-staff'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: 'reset_password',
          uid,
          password: newPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal memperbarui password pengurus.');
      }
    },
    [mode, mutateDemoDb, session]
  );

  const toggleStaffActive = useCallback(
    async (uid: string) => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat mengubah status akun.');
      }
      const target = staffUsers.find((u) => u.uid === uid);
      if (!target) return;
      const nextActive = !target.active;

      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          staffUsers: prev.staffUsers.map((u) => (u.uid === uid ? { ...u, active: nextActive } : u)),
        }));
      } else if (auth?.currentUser && navigator.onLine) {
        const idToken = await auth.currentUser.getIdToken();
        const res = await fetch(getApiUrl('/api/manage-staff'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            action: 'set_active',
            uid,
            active: nextActive,
          }),
        });
        if (!res.ok && db) {
          await updateDoc(doc(db, 'users', uid), { active: nextActive });
        }
      } else if (db) {
        await updateDoc(doc(db, 'users', uid), { active: nextActive });
      }
    },
    [mode, mutateDemoDb, session, staffUsers]
  );

  const regenerateStaffQrToken = useCallback(
    async (uid: string): Promise<string> => {
      if (!session || session.role !== 'super_admin') {
        throw new Error('Hanya Super Admin yang dapat mereset token QR kartu pengurus.');
      }
      const nextToken = generateQrToken(24);
      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          staffUsers: prev.staffUsers.map((u) => (u.uid === uid ? { ...u, qrToken: nextToken } : u)),
        }));
      } else if (db) {
        await updateDoc(doc(db, 'users', uid), { qrToken: nextToken });
      }
      return nextToken;
    },
    [mode, mutateDemoDb, session]
  );

  // --- NOTIFICATIONS READ STATE ---
  const myNotifications = useMemo(() => {
    if (!session) return [];
    return notifications.filter((n) => {
      if (session.role === 'pelanggan') {
        return n.targetType === 'customer' && n.targetId === session.customerCode;
      }
      if (session.role === 'super_admin') {
        return n.targetType === 'role';
      }
      if (session.role === 'bendahara') {
        return n.targetType === 'role' && n.targetId === 'bendahara';
      }
      return false;
    });
  }, [notifications, session]);

  const unreadNotificationsCount = useMemo(
    () => myNotifications.filter((n) => !n.read).length,
    [myNotifications]
  );

  const markNotificationRead = useCallback(
    async (notifId: string) => {
      if (mode === 'demo') {
        mutateDemoDb((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.notifId === notifId ? { ...n, read: true } : n
          ),
        }));
      } else if (db) {
        await updateDoc(doc(db, 'notifications', notifId), { read: true });
      }
    },
    [mode, mutateDemoDb]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = myNotifications.filter((n) => !n.read).map((n) => n.notifId);
    if (unreadIds.length === 0) return;

    if (mode === 'demo') {
      const setIds = new Set(unreadIds);
      mutateDemoDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (setIds.has(n.notifId) ? { ...n, read: true } : n)),
      }));
    } else if (db) {
      const batch = writeBatch(db);
      unreadIds.forEach((id) => batch.update(doc(db!, 'notifications', id), { read: true }));
      await batch.commit();
    }
  }, [mode, mutateDemoDb, myNotifications]);

  const refreshData = useCallback(async () => {
    // Memicu cek pembaruan OTA pada Android APK secara bersamaan
    window.dispatchEvent(new CustomEvent('asbh:check-ota'));

    if (mode === 'demo') {
      const fresh = loadDemoDb();
      setSettings(fresh.settings);
      setStaffUsers(fresh.staffUsers);
      setCustomers(fresh.customers);
      setBills(fresh.bills);
      setPayments(fresh.payments);
      setNotifications(fresh.notifications);
      await new Promise((r) => setTimeout(r, 350));
      return;
    }

    if (!db || !navigator.onLine) {
      await new Promise((r) => setTimeout(r, 350));
      return;
    }

    const tasks: Array<Promise<void>> = [
      getDocFromServer(doc(db, 'settings', 'app'))
        .then((snap) => {
          if (snap.exists()) {
            setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AppSettings>) });
          }
        })
        .catch(() => undefined),
      getDocsFromServer(collection(db, 'customers'))
        .then((snap) => {
          setCustomers(
            snap.docs
              .map((d) => ({ customerCode: d.id, ...(d.data() as Omit<Customer, 'customerCode'>) }))
              .sort((a, b) => a.customerCode.localeCompare(b.customerCode))
          );
        })
        .catch(() => undefined),
      getDocsFromServer(collection(db, 'bills'))
        .then((snap) => {
          setBills(
            snap.docs
              .map((d) => ({ billId: d.id, ...(d.data() as Omit<Bill, 'billId'>) }))
              .sort((a, b) => b.period.localeCompare(a.period))
          );
        })
        .catch(() => undefined),
      getDocsFromServer(collection(db, 'payments'))
        .then((snap) => {
          setPayments(
            snap.docs
              .map((d) => ({ paymentId: d.id, ...(d.data() as Omit<Payment, 'paymentId'>) }))
              .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
          );
        })
        .catch(() => undefined),
      getDocsFromServer(collection(db, 'notifications'))
        .then((snap) => {
          setNotifications(
            snap.docs
              .map((d) => ({ notifId: d.id, ...(d.data() as Omit<AppNotification, 'notifId'>) }))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        })
        .catch(() => undefined),
    ];

    if (session && session.role !== 'pelanggan') {
      tasks.push(
        getDocsFromServer(collection(db, 'users'))
          .then((snap) => {
            setStaffUsers(
              snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<StaffUser, 'uid'>) }))
            );
          })
          .catch(() => undefined)
      );
    }

    await Promise.all(tasks);
  }, [mode, session]);

  const resetDemoData = useCallback(() => {
    if (mode !== 'demo') return;
    const fresh = getDefaultSnapshot();
    saveDemoDb(fresh);
    setSettings(fresh.settings);
    setStaffUsers(fresh.staffUsers);
    setCustomers(fresh.customers);
    setBills(fresh.bills);
    setPayments(fresh.payments);
    setNotifications(fresh.notifications);
  }, [mode]);

  const value: AppContextValue = {
    mode,
    loading,
    isOnline,
    hasPendingSync,
    session,
    forcedLogoutReason,
    clearForcedLogoutReason,
    settings,
    staffUsers,
    customers,
    bills,
    payments,
    notifications,
    myNotifications,
    unreadNotificationsCount,
    pushEnabled,
    loginStaffWithEmail,
    loginCustomerByCode,
    loginWithQr,
    logout,
    enablePushNotifications,
    saveCustomer,
    deleteCustomer,
    recordMeterReading,
    deleteBill,
    recordPayment,
    verifyDeposits,
    updateSettings,
    createStaffUser,
    updateStaffUser,
    deleteStaffUser,
    resetStaffPassword,
    toggleStaffActive,
    regenerateStaffQrToken,
    markNotificationRead,
    markAllNotificationsRead,
    refreshData,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam <AppProvider>.');
  return ctx;
}
