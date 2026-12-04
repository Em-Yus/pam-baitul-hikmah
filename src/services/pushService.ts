import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, isFirebaseConfigured, VAPID_KEY } from '../lib/firebase';
import { getApiUrl } from '../lib/api';

function isSemverAtLeast(version: string, minMajor: number, minMinor: number): boolean {
  const parts = version.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const [major = 0, minor = 0] = parts;
  if (major > minMajor) return true;
  if (major < minMajor) return false;
  return minor >= minMinor;
}

export interface PushEnableResult {
  ok: boolean;
  token: string | null;
  message: string;
}

export async function requestAndGetPushToken(): Promise<PushEnableResult> {
  if (!isFirebaseConfigured) {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    return {
      ok: true,
      token: null,
      message: 'Notifikasi Mode Demo diaktifkan.',
    };
  }

  // Android Native Capacitor Push Notifications (FCM)
  if (Capacitor.isNativePlatform()) {
    try {
      // Pengaman anti-crash: APK di bawah v1.2.0 belum membawa google-services.json
      const current = await CapacitorUpdater.current().catch(() => null);
      const nativeVersion = current?.native || '1.0.0';
      if (!isSemverAtLeast(nativeVersion, 1, 2)) {
        return {
          ok: false,
          token: null,
          message:
            'Push Notification latar belakang Android membutuhkan APK v1.2.0 (dengan google-services.json). Notifikasi di dalam aplikasi tetap aktif realtime.',
        };
      }

      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') {
        perm = await PushNotifications.requestPermissions();
      }
      if (perm.receive !== 'granted') {
        return {
          ok: false,
          token: null,
          message: 'Izin notifikasi ditolak. Aktifkan izin Notifikasi di Pengaturan HP Anda.',
        };
      }

      const token = await new Promise<string | null>((resolve) => {
        let settled = false;
        const finish = (val: string | null) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          void regHandle?.then((h) => h.remove());
          void errHandle?.then((h) => h.remove());
          resolve(val);
        };

        const timeout = setTimeout(() => finish(null), 10000);
        const regHandle = PushNotifications.addListener('registration', (t) => finish(t.value));
        const errHandle = PushNotifications.addListener('registrationError', () => finish(null));

        PushNotifications.register().catch(() => finish(null));
      });

      if (!token) {
        return {
          ok: false,
          token: null,
          message: 'Gagal mendaftarkan perangkat ke layanan Push Firebase. Coba lagi saat sinyal stabil.',
        };
      }

      return {
        ok: true,
        token,
        message: 'Push Notification Android berhasil diaktifkan!',
      };
    } catch {
      return {
        ok: false,
        token: null,
        message: 'Layanan Push Notification belum siap pada perangkat ini.',
      };
    }
  }

  // Web Push (FCM)
  try {
    if (!app || !VAPID_KEY || !(await isSupported())) {
      return {
        ok: false,
        token: null,
        message: 'Browser ini belum mendukung Web Push Notification.',
      };
    }
    if (typeof Notification === 'undefined') {
      return { ok: false, token: null, message: 'Fitur notifikasi browser tidak tersedia.' };
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      return {
        ok: false,
        token: null,
        message: 'Izin notifikasi browser ditolak. Izinkan notifikasi pada setelan situs browser.',
      };
    }

    const swReg = await navigator.serviceWorker?.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      return { ok: false, token: null, message: 'Gagal mendapatkan token Push Notification.' };
    }
    return {
      ok: true,
      token,
      message: 'Push Notification berhasil diaktifkan di browser ini!',
    };
  } catch {
    return {
      ok: false,
      token: null,
      message: 'Gagal mengaktifkan Push Notification. Pastikan koneksi internet aktif.',
    };
  }
}

export async function triggerPushNotification(payload: {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  if (
    !Capacitor.isNativePlatform() &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted' &&
    !isFirebaseConfigured
  ) {
    try {
      new Notification(payload.title, {
        body: payload.body,
        icon: '/pwa-icon.svg',
      });
    } catch {
      // Abaikan jika browser memblokir constructor Notification
    }
  }

  if (!isFirebaseConfigured || !payload.tokens.length || !navigator.onLine) return;

  try {
    await fetch(getApiUrl('/api/send-push'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Offline atau server tidak terjangkau — notifikasi tetap tersimpan in-app di Firestore
  }
}
