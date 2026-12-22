import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import type { PushSubscription } from 'web-push';
import type { Express } from 'express';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const VAPID_FILE = path.resolve(DATA_DIR, 'vapid-keys.json');
const SUBS_FILE = path.resolve(DATA_DIR, 'push-subscriptions.json');

interface StoredPushSubscription {
  endpoint: string;
  driverId: string;
  plates: string[];
  subscription: PushSubscription;
  createdAt: string;
  updatedAt: string;
}

let vapidKeys: { publicKey: string; privateKey: string } | null = null;
let subscriptions: StoredPushSubscription[] = [];

function ensureVapidKeys(): { publicKey: string; privateKey: string } {
  if (vapidKeys) return vapidKeys;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
      if (parsed?.publicKey && parsed?.privateKey) {
        vapidKeys = parsed;
      }
    }
    if (!vapidKeys) {
      vapidKeys = webpush.generateVAPIDKeys();
      fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys, null, 2));
    }
    webpush.setVapidDetails('mailto:support@saaed.ae', vapidKeys.publicKey, vapidKeys.privateKey);
  } catch (err) {
    console.warn('[WebPush] Failed to initialize VAPID keys:', err instanceof Error ? err.message : err);
    vapidKeys = webpush.generateVAPIDKeys();
    webpush.setVapidDetails('mailto:support@saaed.ae', vapidKeys.publicKey, vapidKeys.privateKey);
  }
  return vapidKeys;
}

function loadSubscriptions(): void {
  try {
    if (fs.existsSync(SUBS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
      if (Array.isArray(parsed)) subscriptions = parsed;
    }
  } catch {
    subscriptions = [];
  }
}

function saveSubscriptions(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SUBS_FILE, JSON.stringify(subscriptions, null, 2));
  } catch {
    // non-blocking
  }
}

export function initWebPushService(): void {
  ensureVapidKeys();
  loadSubscriptions();
}

export async function sendCustomerWebPush(params: {
  driverId?: string | null;
  plate?: string | null;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<number> {
  ensureVapidKeys();
  const normPlate = params.plate ? params.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() : '';
  const targets = subscriptions.filter((s) => {
    if (params.driverId && s.driverId === params.driverId) return true;
    if (normPlate && s.plates.some((p) => p.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normPlate)) {
      return true;
    }
    return !params.driverId && !normPlate;
  });
  if (targets.length === 0) return 0;

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    url: params.url || '/customer',
    tag: params.tag || `saaed-${Date.now()}`,
  });

  let delivered = 0;
  const staleEndpoints = new Set<string>();

  await Promise.all(
    targets.map(async (item) => {
      try {
        await webpush.sendNotification(item.subscription, payload);
        delivered += 1;
      } catch (err: any) {
        const statusCode = err?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleEndpoints.add(item.endpoint);
        }
      }
    })
  );

  if (staleEndpoints.size > 0) {
    subscriptions = subscriptions.filter((s) => !staleEndpoints.has(s.endpoint));
    saveSubscriptions();
  }
  return delivered;
}

export function registerWebPushRoutes(app: Express): void {
  initWebPushService();

  app.get('/api/push/vapid-public-key', (_req, res) => {
    const keys = ensureVapidKeys();
    res.json({ ok: true, publicKey: keys.publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const { driverId = 'DRV-01', plates = [], subscription } = (req.body || {}) as {
      driverId?: string;
      plates?: string[];
      subscription?: PushSubscription;
    };
    if (!subscription || typeof subscription.endpoint !== 'string') {
      return res.status(400).json({ ok: false, error: 'Valid push subscription is required.' });
    }
    const now = new Date().toISOString();
    const cleanPlates = Array.isArray(plates)
      ? plates.map((p) => String(p).trim().toUpperCase()).filter(Boolean)
      : [];
    const existing = subscriptions.find((s) => s.endpoint === subscription.endpoint);
    if (existing) {
      existing.driverId = String(driverId || 'DRV-01');
      existing.plates = cleanPlates;
      existing.subscription = subscription;
      existing.updatedAt = now;
    } else {
      subscriptions.unshift({
        endpoint: subscription.endpoint,
        driverId: String(driverId || 'DRV-01'),
        plates: cleanPlates,
        subscription,
        createdAt: now,
        updatedAt: now,
      });
    }
    saveSubscriptions();
    res.json({ ok: true, subscribed: true, totalSubscriptions: subscriptions.length });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const { endpoint } = (req.body || {}) as { endpoint?: string };
    if (endpoint) {
      subscriptions = subscriptions.filter((s) => s.endpoint !== endpoint);
      saveSubscriptions();
    }
    res.json({ ok: true, subscribed: false });
  });

  app.post('/api/push/test', async (req, res) => {
    const { driverId = 'DRV-01', title, body } = (req.body || {}) as {
      driverId?: string;
      title?: string;
      body?: string;
    };
    const delivered = await sendCustomerWebPush({
      driverId,
      title: title || 'SAAED Smart Parking · Push Alerts Active',
      body:
        body ||
        'You will now receive live ticket, expiry, permit, and violation alerts even when the app is minimized or closed.',
      url: '/customer',
      tag: 'saaed-test-push',
    });
    res.json({ ok: true, delivered });
  });
}
