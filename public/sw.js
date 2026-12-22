/* SAAED Smart Parking — Customer App Web Push Service Worker */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'SAAED Smart Parking',
    body: 'You have a new parking update or ticket notification.',
    url: '/customer',
    tag: 'saaed-parking-alert',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag || 'saaed-parking-alert',
      renotify: true,
      vibrate: [160, 80, 160],
      data: { url: payload.url || '/customer' },
      actions: [
        { action: 'open', title: 'View Ticket / Alerts' },
      ],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/customer';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/customer') || client.url.includes('/driver')) {
          if ('focus' in client) {
            client.focus();
            if ('navigate' in client && targetUrl !== '/customer') {
              client.navigate(targetUrl).catch(() => {});
            }
            return;
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
