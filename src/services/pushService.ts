import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, isFirebaseConfigured, VAPID_KEY } from '../lib/firebase';
import { getApiUrl } from '../lib/api';

export async function requestAndGetPushToken(): Promise<string | null> {
  if (!isFirebaseConfigured) {
    // Di Mode Demo, cukup minta izin Browser Notification lokal agar tetap bisa demo notifikasi
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    return null;
  }

  // Android Native Capacitor Push Notifications (FCM)
  if (Capacitor.isNativePlatform()) {
    try {
      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') {
        perm = await PushNotifications.requestPermissions();
      }
      if (perm.receive !== 'granted') return null;

      return await new Promise<string | null>((resolve) => {
        const timeout = setTimeout(() => resolve(null), 8000);
        PushNotifications.addListener('registration', (token) => {
          clearTimeout(timeout);
          resolve(token.value);
        });
        PushNotifications.addListener('registrationError', () => {
          clearTimeout(timeout);
          resolve(null);
        });
        PushNotifications.register().catch(() => {
          clearTimeout(timeout);
          resolve(null);
        });
      });
    } catch {
      return null;
    }
  }

  // Web Push (FCM)
  try {
    if (!app || !VAPID_KEY || !(await isSupported())) return null;
    if (typeof Notification === 'undefined') return null;
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return null;

    const swReg = await navigator.serviceWorker?.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });
    return token || null;
  } catch {
    return null;
  }
}

export async function triggerPushNotification(payload: {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  // Tampilkan notifikasi lokal ringan jika diizinkan di perangkat saat ini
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
    // Offline atau Netlify Functions belum aktif — notifikasi tetap tersimpan in-app di Firestore
  }
}
