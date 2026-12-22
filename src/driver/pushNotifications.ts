function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type CustomerPushState = 'unsupported' | 'denied' | 'prompt' | 'subscribed';

export async function getCustomerPushState(): Promise<CustomerPushState> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (reg && 'pushManager' in reg) {
      const sub = await reg.pushManager.getSubscription();
      if (sub) return 'subscribed';
    }
    if (Notification.permission === 'granted' && reg) return 'subscribed';
  } catch {
    // ignore
  }
  return 'prompt';
}

export async function enableCustomerPushNotifications(params: {
  driverId: string;
  plates: string[];
}): Promise<{ ok: boolean; mode: 'webpush' | 'local'; error?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, mode: 'local', error: 'Notifications are not supported in this browser.' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, mode: 'local', error: 'Notification permission was denied.' };
  }

  let reg: ServiceWorkerRegistration | undefined;
  if ('serviceWorker' in navigator) {
    try {
      reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
    } catch {
      // ignore if HTTP non-localhost blocks SW
    }
  }

  if (reg && 'pushManager' in reg) {
    try {
      const keyRes = await fetch('/api/push/vapid-public-key');
      const keyData = await keyRes.json();
      if (keyData?.publicKey) {
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as unknown as BufferSource,
          });
        }
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            driverId: params.driverId,
            plates: params.plates,
            subscription: sub.toJSON(),
          }),
        });
        return { ok: true, mode: 'webpush' };
      }
    } catch {
      // Fallback to local service worker / Notification API (e.g. self-signed cert)
    }
  }

  return { ok: true, mode: 'local' };
}

export async function showCustomerBackgroundNotification(
  title: string,
  body: string,
  url = '/customer'
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          data: { url },
        });
        return;
      }
    }
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  } catch {
    // non-blocking
  }
}

export async function triggerTestCustomerPush(driverId: string, isAr: boolean): Promise<boolean> {
  const title = isAr ? 'ساعد للمواقف الذكية · الإشعارات مفعّلة' : 'SAAED Smart Parking · Push Alerts Active';
  const body = isAr
    ? 'ستصلك تنبيهات التذاكر وانتهاء الوقت والتصاريح حتى لو كان التطبيق مغلقاً أو مصغّراً.'
    : 'You will now receive live ticket, expiry, and permit alerts even when the app is minimized or closed.';
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ driverId, title, body }),
    });
    const data = await res.json().catch(() => ({}));
    if (data?.delivered > 0) return true;
  } catch {
    // fallback below
  }
  await showCustomerBackgroundNotification(title, body, '/customer');
  return true;
}
