/* Firebase Cloud Messaging Service Worker (Background Push Notifications) */
/* Untuk mengaktifkan push saat tab tertutup di production, isi firebaseConfig dari Firebase Console. */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'PAM Air Satelit Baitul Hikmah', body: event.data.text() } };
  }

  const title = payload.notification?.title || payload.data?.title || 'PAM Air Satelit Baitul Hikmah';
  const body = payload.notification?.body || payload.data?.body || 'Ada pembaruan tagihan atau pembayaran.';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-icon.svg',
      badge: '/logo.svg',
      data: payload.data || {},
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/');
      return undefined;
    })
  );
});
