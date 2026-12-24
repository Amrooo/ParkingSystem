import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler } from 'express';
import type { ParkingZone, SpaceType } from '../types/parkingHub';

// ---------------------------------------------------------------------------
// Phase 1: Motorist Parity Service (Persistent JSON Store + REST Endpoints)
// Covers:
//  1. Free-Flow AutoPay (ANPR entry/exit, failed-payment grace, retry, dispute)
//  2. Payments (pay-later 48h, refunds, 5% UAE VAT invoices, payment ledger)
//  3. Identity (UAE Pass mock adapter, Tourist mode, Family/Staff shared accounts)
//  4. Sessions (Schedule up to 30 days ahead, Favourites, .ics Calendar export)
//  5. Fines (Configurable Early-Payment Discount policy)
//  6. Channels (WhatsApp bot, SMS parser, QR Bay quote)
//  7. Tariffs (Peak/Off-peak, Daily Cap, Free Sundays/Holidays, Bay rules)
// ---------------------------------------------------------------------------

export interface AutoPaySession {
  id: string;
  plate: string;
  zoneId: string;
  zoneName: string;
  bayCode?: string;
  spaceType: SpaceType;
  paymentMethod: 'wallet' | 'apple_pay' | 'google_pay' | 'card';
  status: 'active' | 'exited_paid' | 'payment_failed_grace' | 'disputed' | 'refunded';
  entryAt: string;
  exitAt?: string;
  durationMinutes?: number;
  amountExVatAed: number;
  vatAed: number;
  totalAed: number;
  entryPhotoUrl?: string;
  exitPhotoUrl?: string;
  graceExpiresAt?: string;
  failureReason?: string;
  dispute?: {
    reason: string;
    notes?: string;
    submittedAt: string;
    status: 'under_review' | 'resolved_refunded' | 'rejected';
  };
  invoiceId?: string;
}

export interface PayLaterRecord {
  id: string;
  sessionId?: string;
  plate: string;
  zoneId: string;
  amountAed: number;
  vatAed: number;
  totalAed: number;
  status: 'pending' | 'settled' | 'overdue';
  createdAt: string;
  dueAt: string;
  settledAt?: string;
  settledMethod?: string;
}

export interface VatInvoiceRecord {
  id: string;
  invoiceNumber: string;
  category: 'parking' | 'autopay' | 'fine' | 'permit' | 'wallet_topup' | 'refund';
  plate?: string;
  zoneId?: string;
  description: string;
  descriptionAr: string;
  paymentMethod: 'wallet' | 'apple_pay' | 'google_pay' | 'card' | 'pay_later';
  subtotalAed: number;
  vatRatePct: number;
  vatAed: number;
  totalAed: number;
  status: 'paid' | 'refunded' | 'pending';
  issuedAt: string;
  trn: string;
}

export interface ScheduledParkingSession {
  id: string;
  plate: string;
  zoneId: string;
  zoneName: string;
  spaceType: SpaceType;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  autoRenew: boolean;
  reminderChannels: Array<'push' | 'sms' | 'whatsapp' | 'email'>;
  estimatedTotalAed: number;
  status: 'scheduled' | 'active' | 'cancelled' | 'completed';
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: 'family' | 'staff';
  phone: string;
  email?: string;
  allowedPlates: string[];
  monthlyLimitAed: number;
  status: 'active' | 'invited';
  addedAt: string;
}

export interface FineDiscountPolicy {
  enabled: boolean;
  earlyWindowDays: number;
  earlyDiscountPct: number;
  lateWindowDays: number;
  lateDiscountPct: number;
  updatedAt: string;
}

export interface TariffRules {
  peakHoursStart: number; // 0-23 (UAE time)
  peakHoursEnd: number;   // 0-23 (UAE time)
  peakMultiplier: number; // e.g. 1.25
  offPeakMultiplier: number; // e.g. 0.85
  dailyCapAed: number;    // e.g. 30
  freeDays: number[];     // 0=Sunday .. 6=Saturday
  freeHolidayDates: string[]; // YYYY-MM-DD
  vatRatePct: number;     // UAE 5%
  spaceMultipliers: Record<string, number>;
  updatedAt: string;
}

interface MotoristParityStore {
  autoPaySessions: AutoPaySession[];
  payLaterRecords: PayLaterRecord[];
  vatInvoices: VatInvoiceRecord[];
  schedules: ScheduledParkingSession[];
  favourites: string[];
  familyMembers: FamilyMember[];
  fineDiscountPolicy: FineDiscountPolicy;
  tariffRules: TariffRules;
  lowBalanceThresholdAed: number;
}

const DATA_FILE = path.resolve(process.cwd(), 'data', 'motorist-parity.json');
const UAE_TRN = '100459823100003';

function defaultStore(): MotoristParityStore {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60_000).toISOString();
  const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60_000).toISOString();
  return {
    autoPaySessions: [
      {
        id: 'AP-1001',
        plate: 'DXB H 77201',
        zoneId: 'PZ_A1',
        zoneName: 'Parking Pilot With Doc Station',
        bayCode: 'PU_4',
        spaceType: 'Standard',
        paymentMethod: 'wallet',
        status: 'exited_paid',
        entryAt: twoDaysAgo,
        exitAt: new Date(now.getTime() - 46 * 60 * 60_000).toISOString(),
        durationMinutes: 120,
        amountExVatAed: 8,
        vatAed: 0.4,
        totalAed: 8.4,
        invoiceId: 'INV-2026-1001',
      },
      {
        id: 'AP-1002',
        plate: 'AUH 5 44910',
        zoneId: 'PZ_C3',
        zoneName: 'Ibn battuta mall',
        bayCode: 'PU_2',
        spaceType: 'Standard',
        paymentMethod: 'card',
        status: 'active',
        entryAt: oneHourAgo,
        amountExVatAed: 0,
        vatAed: 0,
        totalAed: 0,
      },
    ],
    payLaterRecords: [],
    vatInvoices: [
      {
        id: 'INV-2026-1001',
        invoiceNumber: 'SAAED-VAT-2026-1001',
        category: 'autopay',
        plate: 'DXB H 77201',
        zoneId: 'PZ_A1',
        description: 'Free-Flow AutoPay Parking (120 mins) — PZ_A1',
        descriptionAr: 'دفع تلقائي حر للموقف (120 دقيقة) — PZ_A1',
        paymentMethod: 'wallet',
        subtotalAed: 8,
        vatRatePct: 5,
        vatAed: 0.4,
        totalAed: 8.4,
        status: 'paid',
        issuedAt: twoDaysAgo,
        trn: UAE_TRN,
      },
    ],
    schedules: [],
    favourites: ['PZ_A1', 'PZ_C3'],
    familyMembers: [
      {
        id: 'FAM-01',
        name: 'Sara Al Mansoori',
        relation: 'family',
        phone: '+971500000002',
        allowedPlates: ['DXB H 77201'],
        monthlyLimitAed: 300,
        status: 'active',
        addedAt: twoDaysAgo,
      },
    ],
    fineDiscountPolicy: {
      enabled: true,
      earlyWindowDays: 60,
      earlyDiscountPct: 35,
      lateWindowDays: 365,
      lateDiscountPct: 25,
      updatedAt: now.toISOString(),
    },
    tariffRules: {
      peakHoursStart: 8,
      peakHoursEnd: 22,
      peakMultiplier: 1.25,
      offPeakMultiplier: 0.85,
      dailyCapAed: 30,
      freeDays: [0], // Sunday free in UAE standard municipal schedule
      freeHolidayDates: ['2026-01-01', '2026-12-02', '2026-12-03'],
      vatRatePct: 5,
      spaceMultipliers: {
        Standard: 1,
        Premium: 1.5,
        EV: 1.0,
        POD: 0, // People of Determination free
        Loading: 1.2,
        Restricted: 0,
      },
      updatedAt: now.toISOString(),
    },
    lowBalanceThresholdAed: 25,
  };
}

function loadStore(): MotoristParityStore {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return { ...defaultStore(), ...parsed };
    }
  } catch {
    // Fall back safely to defaults
  }
  return defaultStore();
}

function saveStore(store: MotoristParityStore): void {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Ignore transient write errors
  }
}

function uaeDateParts(isoOrDate: Date | string): {
  ymd: string;
  hour: number;
  dayOfWeek: number;
} {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    ymd: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')) % 24,
    dayOfWeek: dayMap[get('weekday')] ?? d.getDay(),
  };
}

export function computeVariableTariff(params: {
  zone: ParkingZone | undefined;
  spaceType: SpaceType | string;
  startsAt: string | Date;
  durationMinutes: number;
  rules: TariffRules;
}) {
  const { zone, spaceType, startsAt, durationMinutes, rules } = params;
  const mins = Math.max(15, Math.min(24 * 60 * 7, Math.round(durationMinutes)));
  const hours = Math.ceil(mins / 60);
  const startInfo = uaeDateParts(startsAt);

  if (spaceType === 'POD') {
    return {
      isFree: true,
      freeReason: 'POD Permit Exempt (Free Bay)',
      freeReasonAr: 'موقف أصحاب الهمم مجاني',
      ratePerHourAed: 0,
      isPeak: false,
      subtotalAed: 0,
      vatRatePct: rules.vatRatePct,
      vatAed: 0,
      totalAed: 0,
      dailyCapApplied: false,
    };
  }

  if (rules.freeDays.includes(startInfo.dayOfWeek)) {
    return {
      isFree: true,
      freeReason: 'Free Parking Day (Sunday)',
      freeReasonAr: 'يوم وقوف مجاني (الأحد)',
      ratePerHourAed: 0,
      isPeak: false,
      subtotalAed: 0,
      vatRatePct: rules.vatRatePct,
      vatAed: 0,
      totalAed: 0,
      dailyCapApplied: false,
    };
  }

  if (rules.freeHolidayDates.includes(startInfo.ymd)) {
    return {
      isFree: true,
      freeReason: 'UAE Public Holiday (Free Parking)',
      freeReasonAr: 'إجازة رسمية في الإمارات (وقوف مجاني)',
      ratePerHourAed: 0,
      isPeak: false,
      subtotalAed: 0,
      vatRatePct: rules.vatRatePct,
      vatAed: 0,
      totalAed: 0,
      dailyCapApplied: false,
    };
  }

  const isPeak = startInfo.hour >= rules.peakHoursStart && startInfo.hour < rules.peakHoursEnd;
  const baseRate = isPeak
    ? (zone?.tariffPeakAed ?? 4)
    : (zone?.tariffOffPeakAed ?? 2);
  const mult = rules.spaceMultipliers[spaceType] ?? 1;
  const ratePerHourAed = Number((baseRate * mult).toFixed(2));

  let subtotalAed = Number((ratePerHourAed * hours).toFixed(2));
  const days = Math.max(1, Math.ceil(mins / (24 * 60)));
  const capForSpan = rules.dailyCapAed * days;
  let dailyCapApplied = false;
  if (subtotalAed > capForSpan) {
    subtotalAed = capForSpan;
    dailyCapApplied = true;
  }

  const vatAed = Number(((subtotalAed * rules.vatRatePct) / 100).toFixed(2));
  const totalAed = Number((subtotalAed + vatAed).toFixed(2));

  return {
    isFree: false,
    freeReason: null,
    freeReasonAr: null,
    ratePerHourAed,
    isPeak,
    subtotalAed,
    vatRatePct: rules.vatRatePct,
    vatAed,
    totalAed,
    dailyCapApplied,
  };
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface MotoristParityDeps {
  zones: ParkingZone[];
  requireRoles: (...roles: any[]) => RequestHandler;
  getActiveDriverProfile: () => {
    id: string;
    name: string;
    walletBalanceAed: number;
    phone?: string;
    email?: string;
    vehicles?: Array<{ plate: string; label?: string }>;
  };
  chargeDriverWallet?: (amountAed: number, label: string) => boolean;
  creditDriverWallet?: (amountAed: number, label: string) => void;
  emitDriverNotice?: (title: string, message: string, category?: string) => void;
  sendCustomerWebPush?: (title: string, body: string, data?: Record<string, unknown>) => Promise<void>;
  broadcastState?: () => void;
}

export function registerMotoristParityRoutes(app: Express, deps: MotoristParityDeps): void {
  const store = loadStore();

  const makeInvoice = (params: Omit<VatInvoiceRecord, 'id' | 'invoiceNumber' | 'issuedAt' | 'trn'>): VatInvoiceRecord => {
    const seq = 1000 + store.vatInvoices.length + 1;
    const inv: VatInvoiceRecord = {
      ...params,
      id: `INV-2026-${seq}`,
      invoiceNumber: `SAAED-VAT-2026-${seq}`,
      issuedAt: new Date().toISOString(),
      trn: UAE_TRN,
    };
    store.vatInvoices.unshift(inv);
    return inv;
  };

  // --- 1. FREE-FLOW AUTOPAY ---
  app.get('/api/driver/autopay/sessions', (_req, res) => {
    res.json({ ok: true, sessions: store.autoPaySessions });
  });

  app.post('/api/driver/autopay/entry', (req, res) => {
    const plate = String(req.body?.plate || '').trim().toUpperCase();
    const zoneId = String(req.body?.zoneId || deps.zones[0]?.id || 'PZ_A1');
    const bayCode = req.body?.bayCode ? String(req.body.bayCode) : undefined;
    const spaceType = (req.body?.spaceType || 'Standard') as SpaceType;
    const paymentMethod = (req.body?.paymentMethod || 'wallet') as AutoPaySession['paymentMethod'];

    if (!plate) return res.status(400).json({ ok: false, error: 'Vehicle plate is required' });
    const zone = deps.zones.find((z) => z.id === zoneId);

    const session: AutoPaySession = {
      id: `AP-${Date.now().toString().slice(-6)}`,
      plate,
      zoneId,
      zoneName: zone?.name || zoneId,
      bayCode,
      spaceType,
      paymentMethod,
      status: 'active',
      entryAt: new Date().toISOString(),
      amountExVatAed: 0,
      vatAed: 0,
      totalAed: 0,
      entryPhotoUrl: req.body?.entryPhotoUrl || undefined,
    };
    store.autoPaySessions.unshift(session);
    saveStore(store);

    deps.emitDriverNotice?.(
      'Free-Flow AutoPay Started',
      `ANPR detected ${plate} entering ${session.zoneName}. Auto-charge enabled on exit.`,
      'autopay'
    );
    deps.broadcastState?.();
    res.json({ ok: true, session });
  });

  app.post('/api/driver/autopay/exit', (req, res) => {
    const sessionId = String(req.body?.sessionId || '');
    const plate = String(req.body?.plate || '').trim().toUpperCase();
    const simulateFailure = Boolean(req.body?.simulateFailure);
    const session = store.autoPaySessions.find(
      (s) => (sessionId && s.id === sessionId) || (plate && s.plate === plate && s.status === 'active')
    );
    if (!session) return res.status(404).json({ ok: false, error: 'Active AutoPay session not found' });

    const exitTime = new Date();
    const durationMinutes = Math.max(
      15,
      Number(req.body?.durationMinutes) ||
        Math.round((exitTime.getTime() - new Date(session.entryAt).getTime()) / 60_000) ||
        60
    );
    const zone = deps.zones.find((z) => z.id === session.zoneId);
    const quote = computeVariableTariff({
      zone,
      spaceType: session.spaceType,
      startsAt: session.entryAt,
      durationMinutes,
      rules: store.tariffRules,
    });

    session.exitAt = exitTime.toISOString();
    session.durationMinutes = durationMinutes;
    session.amountExVatAed = quote.subtotalAed;
    session.vatAed = quote.vatAed;
    session.totalAed = quote.totalAed;
    session.exitPhotoUrl = req.body?.exitPhotoUrl || undefined;

    if (quote.totalAed === 0) {
      session.status = 'exited_paid';
    } else if (simulateFailure) {
      session.status = 'payment_failed_grace';
      session.failureReason = 'Insufficient funds / card authorization declined';
      session.graceExpiresAt = new Date(Date.now() + 48 * 60 * 60_000).toISOString();
      deps.emitDriverNotice?.(
        'AutoPay Retry Required (48h Grace)',
        `Exit payment of AED ${quote.totalAed.toFixed(2)} for ${session.plate} failed. Pay within 48h to avoid a fine.`,
        'payment_alert'
      );
    } else {
      const charged =
        session.paymentMethod === 'wallet' && deps.chargeDriverWallet
          ? deps.chargeDriverWallet(quote.totalAed, `AutoPay ${session.zoneId} (${session.plate})`)
          : true;

      if (charged) {
        session.status = 'exited_paid';
        const inv = makeInvoice({
          category: 'autopay',
          plate: session.plate,
          zoneId: session.zoneId,
          description: `Free-Flow AutoPay (${durationMinutes} mins) — ${session.zoneName}`,
          descriptionAr: `دفع تلقائي حر (${durationMinutes} دقيقة) — ${session.zoneName}`,
          paymentMethod: session.paymentMethod,
          subtotalAed: quote.subtotalAed,
          vatRatePct: quote.vatRatePct,
          vatAed: quote.vatAed,
          totalAed: quote.totalAed,
          status: 'paid',
        });
        session.invoiceId = inv.id;

        const profile = deps.getActiveDriverProfile();
        if (profile.walletBalanceAed < store.lowBalanceThresholdAed) {
          deps.emitDriverNotice?.(
            'Low Wallet Balance Alert',
            `Your wallet balance is AED ${profile.walletBalanceAed.toFixed(2)} (below AED ${store.lowBalanceThresholdAed}). Enable Auto Top-Up.`,
            'wallet'
          );
        }
      } else {
        session.status = 'payment_failed_grace';
        session.failureReason = 'Insufficient wallet balance';
        session.graceExpiresAt = new Date(Date.now() + 48 * 60 * 60_000).toISOString();
      }
    }

    saveStore(store);
    deps.broadcastState?.();
    res.json({ ok: true, session, quote });
  });

  app.post('/api/driver/autopay/:id/retry', (req, res) => {
    const session = store.autoPaySessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ ok: false, error: 'Session not found' });
    const method = (req.body?.paymentMethod || session.paymentMethod) as AutoPaySession['paymentMethod'];
    session.paymentMethod = method;
    if (method === 'wallet' && deps.chargeDriverWallet && session.totalAed > 0) {
      const ok = deps.chargeDriverWallet(session.totalAed, `AutoPay Retry ${session.id}`);
      if (!ok) {
        return res.status(402).json({ ok: false, error: 'Insufficient wallet balance' });
      }
    }
    session.status = 'exited_paid';
    session.failureReason = undefined;
    session.graceExpiresAt = undefined;
    const inv = makeInvoice({
      category: 'autopay',
      plate: session.plate,
      zoneId: session.zoneId,
      description: `Free-Flow AutoPay Retry Settlement — ${session.zoneName}`,
      descriptionAr: `تسوية دفع تلقائي حر — ${session.zoneName}`,
      paymentMethod: method,
      subtotalAed: session.amountExVatAed,
      vatRatePct: store.tariffRules.vatRatePct,
      vatAed: session.vatAed,
      totalAed: session.totalAed,
      status: 'paid',
    });
    session.invoiceId = inv.id;
    saveStore(store);
    res.json({ ok: true, session, invoice: inv });
  });

  app.post('/api/driver/autopay/:id/dispute', (req, res) => {
    const session = store.autoPaySessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ ok: false, error: 'Session not found' });
    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ ok: false, error: 'Dispute reason is required' });
    session.status = 'disputed';
    session.dispute = {
      reason,
      notes: req.body?.notes ? String(req.body.notes) : undefined,
      submittedAt: new Date().toISOString(),
      status: 'under_review',
    };
    saveStore(store);
    res.json({ ok: true, session });
  });

  // --- 2. PAYMENTS (PAY-LATER 48H, REFUNDS, 5% UAE VAT INVOICES, LEDGER) ---
  app.get('/api/driver/payments/invoices', (_req, res) => {
    res.json({
      ok: true,
      trn: UAE_TRN,
      lowBalanceThresholdAed: store.lowBalanceThresholdAed,
      invoices: store.vatInvoices,
      payLater: store.payLaterRecords,
    });
  });

  app.get('/api/driver/payments/invoices/:id/html', (req, res) => {
    const inv = store.vatInvoices.find((i) => i.id === req.params.id || i.invoiceNumber === req.params.id);
    if (!inv) return res.status(404).send('Invoice not found');
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(inv.invoiceNumber)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 720px; margin: 32px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; }
  .head { display: flex; justify-content: space-between; align-items: start; border-bottom: 2px solid #0F2942; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { font-size: 20px; font-weight: 800; color: #0F2942; }
  .muted { color: #64748b; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
  .total { font-size: 18px; font-weight: 800; color: #0054A6; }
  @media print { .no-print { display: none; } body { border: none; margin: 0; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">SAAED Smart Parking — Tax Invoice</div>
      <div class="muted">فاتورة ضريبية — ساعد للمواقف الذكية</div>
      <div class="muted">TRN: ${escapeHtml(inv.trn)}</div>
    </div>
    <div style="text-align:right">
      <div style="font-weight:700">${escapeHtml(inv.invoiceNumber)}</div>
      <div class="muted">${escapeHtml(new Date(inv.issuedAt).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' }))} (UAE)</div>
      <div class="muted">Status: ${escapeHtml(inv.status.toUpperCase())}</div>
    </div>
  </div>
  <div><strong>Vehicle Plate:</strong> ${escapeHtml(inv.plate || 'N/A')} &nbsp;|&nbsp; <strong>Zone:</strong> ${escapeHtml(inv.zoneId || 'N/A')} &nbsp;|&nbsp; <strong>Method:</strong> ${escapeHtml(inv.paymentMethod)}</div>
  <table>
    <thead><tr><th>Description</th><th style="text-align:right">Amount (AED)</th></tr></thead>
    <tbody>
      <tr><td>${escapeHtml(inv.description)}<br><span class="muted">${escapeHtml(inv.descriptionAr)}</span></td><td style="text-align:right">${inv.subtotalAed.toFixed(2)}</td></tr>
      <tr><td>UAE VAT (${inv.vatRatePct}%)</td><td style="text-align:right">${inv.vatAed.toFixed(2)}</td></tr>
      <tr><td class="total">Total Paid</td><td class="total" style="text-align:right">AED ${inv.totalAed.toFixed(2)}</td></tr>
    </tbody>
  </table>
  <button class="no-print" onclick="window.print()" style="padding:10px 18px;background:#0F2942;color:#fff;border:none;border-radius:10px;cursor:pointer;font-weight:700">Print / Save as PDF</button>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  });

  app.post('/api/driver/payments/pay-later', (req, res) => {
    const plate = String(req.body?.plate || '').trim().toUpperCase();
    const zoneId = String(req.body?.zoneId || 'PZ_A1');
    const amountAed = Math.max(1, Number(req.body?.amountAed || 4));
    if (!plate) return res.status(400).json({ ok: false, error: 'Plate is required' });
    const vatAed = Number(((amountAed * store.tariffRules.vatRatePct) / 100).toFixed(2));
    const totalAed = Number((amountAed + vatAed).toFixed(2));
    const rec: PayLaterRecord = {
      id: `PL-${Date.now().toString().slice(-6)}`,
      sessionId: req.body?.sessionId ? String(req.body.sessionId) : undefined,
      plate,
      zoneId,
      amountAed,
      vatAed,
      totalAed,
      status: 'pending',
      createdAt: new Date().toISOString(),
      dueAt: new Date(Date.now() + 48 * 60 * 60_000).toISOString(),
    };
    store.payLaterRecords.unshift(rec);
    saveStore(store);
    res.json({ ok: true, record: rec });
  });

  app.post('/api/driver/payments/pay-later/:id/settle', (req, res) => {
    const rec = store.payLaterRecords.find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ ok: false, error: 'Pay-later record not found' });
    const method = (req.body?.paymentMethod || 'apple_pay') as VatInvoiceRecord['paymentMethod'];
    if (method === 'wallet' && deps.chargeDriverWallet) {
      if (!deps.chargeDriverWallet(rec.totalAed, `Pay-Later ${rec.id}`)) {
        return res.status(402).json({ ok: false, error: 'Insufficient wallet balance' });
      }
    }
    rec.status = 'settled';
    rec.settledAt = new Date().toISOString();
    rec.settledMethod = method;
    const inv = makeInvoice({
      category: 'parking',
      plate: rec.plate,
      zoneId: rec.zoneId,
      description: `48h Pay-Later Settlement (${rec.id})`,
      descriptionAr: `تسوية دفع آجل 48 ساعة (${rec.id})`,
      paymentMethod: method,
      subtotalAed: rec.amountAed,
      vatRatePct: store.tariffRules.vatRatePct,
      vatAed: rec.vatAed,
      totalAed: rec.totalAed,
      status: 'paid',
    });
    saveStore(store);
    res.json({ ok: true, record: rec, invoice: inv });
  });

  app.post('/api/driver/payments/refund', (req, res) => {
    const inv = store.vatInvoices.find((i) => i.id === req.body?.invoiceId);
    if (!inv) return res.status(404).json({ ok: false, error: 'Invoice not found' });
    if (inv.status === 'refunded') return res.status(400).json({ ok: false, error: 'Already refunded' });
    inv.status = 'refunded';
    deps.creditDriverWallet?.(inv.totalAed, `Refund ${inv.invoiceNumber}`);
    const creditNote = makeInvoice({
      category: 'refund',
      plate: inv.plate,
      zoneId: inv.zoneId,
      description: `Refund / Credit Note for ${inv.invoiceNumber}`,
      descriptionAr: `إشعار استرداد للفاتورة ${inv.invoiceNumber}`,
      paymentMethod: 'wallet',
      subtotalAed: inv.subtotalAed,
      vatRatePct: inv.vatRatePct,
      vatAed: inv.vatAed,
      totalAed: inv.totalAed,
      status: 'refunded',
    });
    saveStore(store);
    res.json({ ok: true, invoice: inv, creditNote });
  });

  app.post('/api/driver/payments/low-balance-threshold', (req, res) => {
    const val = Math.max(5, Math.min(1000, Number(req.body?.thresholdAed || 25)));
    store.lowBalanceThresholdAed = val;
    saveStore(store);
    res.json({ ok: true, lowBalanceThresholdAed: val });
  });

  // --- 3. IDENTITY (UAE PASS MOCK, TOURIST MODE, FAMILY / STAFF SHARED ACCOUNTS) ---
  app.post('/api/driver/auth/uaepass', (req, res) => {
    const fullName = String(req.body?.fullName || 'Ahmed Al Mansoori').trim();
    const emiratesIdLast4 = String(req.body?.emiratesIdLast4 || '4821').slice(-4);
    res.json({
      ok: true,
      mode: 'mock_adapter',
      provider: 'UAE PASS (SOP3 Verified Mock)',
      profile: {
        id: `UAEPASS-${emiratesIdLast4}`,
        name: fullName,
        email: 'verified@uaepass.mock',
        phone: '+971500000001',
        emiratesIdMasked: `784-****-*****-${emiratesIdLast4}`,
        verified: true,
      },
      message: 'Signed in via UAE PASS adapter (connect real OAuth credentials in production).',
    });
  });

  app.post('/api/driver/auth/tourist', (req, res) => {
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim();
    const fullName = String(req.body?.fullName || 'UAE Visitor').trim();
    if (!phone && !email) {
      return res.status(400).json({ ok: false, error: 'International phone or email is required for tourist access' });
    }
    res.json({
      ok: true,
      mode: 'tourist_session',
      profile: {
        id: `TOURIST-${Date.now().toString().slice(-6)}`,
        name: fullName,
        phone,
        email,
        isTourist: true,
      },
    });
  });

  app.get('/api/driver/family', (_req, res) => {
    res.json({ ok: true, members: store.familyMembers });
  });

  app.post('/api/driver/family/invite', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    if (!name || !phone) return res.status(400).json({ ok: false, error: 'Name and phone required' });
    const member: FamilyMember = {
      id: `FAM-${Date.now().toString().slice(-5)}`,
      name,
      relation: req.body?.relation === 'staff' ? 'staff' : 'family',
      phone,
      email: req.body?.email ? String(req.body.email) : undefined,
      allowedPlates: Array.isArray(req.body?.allowedPlates) ? req.body.allowedPlates.map(String) : [],
      monthlyLimitAed: Math.max(0, Number(req.body?.monthlyLimitAed || 250)),
      status: 'invited',
      addedAt: new Date().toISOString(),
    };
    store.familyMembers.unshift(member);
    saveStore(store);
    res.json({ ok: true, member });
  });

  app.delete('/api/driver/family/:memberId', (req, res) => {
    const idx = store.familyMembers.findIndex((m) => m.id === req.params.memberId);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Member not found' });
    store.familyMembers.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- 4. SESSIONS (SCHEDULE UP TO 30 DAYS, FAVOURITES, .ICS CALENDAR) ---
  app.get('/api/driver/schedules', (_req, res) => {
    res.json({ ok: true, schedules: store.schedules });
  });

  app.post('/api/driver/schedules', (req, res) => {
    const plate = String(req.body?.plate || '').trim().toUpperCase();
    const zoneId = String(req.body?.zoneId || deps.zones[0]?.id || 'PZ_A1');
    const startsAtStr = String(req.body?.startsAt || '');
    const durationMinutes = Math.max(30, Math.min(24 * 60, Number(req.body?.durationMinutes || 120)));
    const spaceType = (req.body?.spaceType || 'Standard') as SpaceType;
    if (!plate || !startsAtStr) {
      return res.status(400).json({ ok: false, error: 'Plate and start date/time are required' });
    }
    const startsAt = new Date(startsAtStr);
    if (Number.isNaN(startsAt.getTime())) {
      return res.status(400).json({ ok: false, error: 'Invalid start date/time' });
    }
    const daysAhead = (startsAt.getTime() - Date.now()) / (24 * 60 * 60_000);
    if (daysAhead > 30.5) {
      return res.status(400).json({ ok: false, error: 'Parking can be scheduled up to 30 days ahead' });
    }
    const zone = deps.zones.find((z) => z.id === zoneId);
    const quote = computeVariableTariff({
      zone,
      spaceType,
      startsAt,
      durationMinutes,
      rules: store.tariffRules,
    });
    const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
    const sched: ScheduledParkingSession = {
      id: `SCH-${Date.now().toString().slice(-6)}`,
      plate,
      zoneId,
      zoneName: zone?.name || zoneId,
      spaceType,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      durationMinutes,
      autoRenew: Boolean(req.body?.autoRenew),
      reminderChannels: Array.isArray(req.body?.reminderChannels)
        ? req.body.reminderChannels
        : ['push'],
      estimatedTotalAed: quote.totalAed,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    };
    store.schedules.unshift(sched);
    saveStore(store);
    res.json({ ok: true, schedule: sched, quote });
  });

  app.delete('/api/driver/schedules/:id', (req, res) => {
    const idx = store.schedules.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Schedule not found' });
    store.schedules.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  app.get('/api/driver/schedules/:id/ics', (req, res) => {
    const sched = store.schedules.find((s) => s.id === req.params.id);
    if (!sched) return res.status(404).send('Schedule not found');
    const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SAAED Smart Parking//UAE//EN',
      'BEGIN:VEVENT',
      `UID:${sched.id}@saaed-parking.ae`,
      `DTSTAMP:${fmt(new Date().toISOString())}`,
      `DTSTART:${fmt(sched.startsAt)}`,
      `DTEND:${fmt(sched.endsAt)}`,
      `SUMMARY:SAAED Parking — ${sched.plate} (${sched.zoneId})`,
      `LOCATION:${sched.zoneName}`,
      `DESCRIPTION:Scheduled ${sched.durationMinutes} min parking. Est. AED ${sched.estimatedTotalAed.toFixed(2)}.`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="saaed-parking-${sched.id}.ics"`);
    res.send(ics);
  });

  app.get('/api/driver/favourites', (_req, res) => {
    res.json({ ok: true, favourites: store.favourites });
  });

  app.post('/api/driver/favourites/toggle', (req, res) => {
    const zoneId = String(req.body?.zoneId || '');
    if (!zoneId) return res.status(400).json({ ok: false, error: 'zoneId required' });
    const exists = store.favourites.includes(zoneId);
    store.favourites = exists
      ? store.favourites.filter((z) => z !== zoneId)
      : [...store.favourites, zoneId];
    saveStore(store);
    res.json({ ok: true, favourites: store.favourites });
  });

  // --- 5. FINES: CONFIGURABLE EARLY-PAYMENT DISCOUNT POLICY ---
  app.get('/api/driver/fines/discount-policy', (_req, res) => {
    res.json({ ok: true, policy: store.fineDiscountPolicy });
  });

  app.post('/api/hub/fines/discount-policy', deps.requireRoles('admin', 'ops'), (req, res) => {
    store.fineDiscountPolicy = {
      enabled: req.body?.enabled !== false,
      earlyWindowDays: Math.max(1, Number(req.body?.earlyWindowDays ?? 60)),
      earlyDiscountPct: Math.max(0, Math.min(75, Number(req.body?.earlyDiscountPct ?? 35))),
      lateWindowDays: Math.max(1, Number(req.body?.lateWindowDays ?? 365)),
      lateDiscountPct: Math.max(0, Math.min(50, Number(req.body?.lateDiscountPct ?? 25))),
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json({ ok: true, policy: store.fineDiscountPolicy });
  });

  // --- 6. CHANNELS: SMS PARSER, WHATSAPP BOT, QR PAY AT BAY ---
  app.post('/api/driver/channels/sms', (req, res) => {
    const raw = String(req.body?.message || '').trim().toUpperCase();
    // Formats supported: "AUH 12345 PZ_A1 2" or "DXB H 77201 PZ_C3 1"
    const match = raw.match(/^(AUH|DXB|SHJ|AJM|RAK|UAQ|FUJ)\s+(?:([A-Z]{1,2})\s+)?(\d{1,6})\s+(PZ_[A-Z0-9]+)\s+(\d{1,2})$/);
    if (!match) {
      return res.json({
        ok: false,
        reply: 'Invalid format. Send: <EMIRATE> [CODE] <PLATE> <ZONE> <HOURS>\nExample: DXB H 77201 PZ_A1 2',
        replyAr: 'صيغة غير صحيحة. أرسل: <الإمارة> [الرمز] <اللوحة> <المنطقة> <الساعات>\nمثال: DXB H 77201 PZ_A1 2',
      });
    }
    const [, emirate, code, num, zoneId, hoursStr] = match;
    const plate = [emirate, code, num].filter(Boolean).join(' ');
    const hours = Math.max(1, Math.min(24, Number(hoursStr)));
    const zone = deps.zones.find((z) => z.id === zoneId);
    const quote = computeVariableTariff({
      zone,
      spaceType: 'Standard',
      startsAt: new Date(),
      durationMinutes: hours * 60,
      rules: store.tariffRules,
    });
    const inv = makeInvoice({
      category: 'parking',
      plate,
      zoneId,
      description: `SMS Parking (${hours}h) — ${zone?.name || zoneId}`,
      descriptionAr: `حجز عبر SMS (${hours} ساعة) — ${zone?.name || zoneId}`,
      paymentMethod: 'wallet',
      subtotalAed: quote.subtotalAed,
      vatRatePct: quote.vatRatePct,
      vatAed: quote.vatAed,
      totalAed: quote.totalAed,
      status: 'paid',
    });
    saveStore(store);
    res.json({
      ok: true,
      parsed: { plate, zoneId, hours },
      quote,
      invoice: inv,
      reply: `Confirmed! ${plate} parked in ${zoneId} for ${hours}h. Total: AED ${quote.totalAed.toFixed(2)} (incl. 5% VAT). Ref: ${inv.invoiceNumber}`,
      replyAr: `تم التأكيد! المركبة ${plate} في ${zoneId} لمدة ${hours} ساعة. الإجمالي: ${quote.totalAed.toFixed(2)} درهم. المرجع: ${inv.invoiceNumber}`,
    });
  });

  app.post('/api/driver/channels/whatsapp', (req, res) => {
    const text = String(req.body?.message || '').trim().toUpperCase();
    const isArabic = /[\u0600-\u06FF]/.test(String(req.body?.message || ''));
    let reply = '';
    if (text.startsWith('PAY') || text.includes('دفع') || text.includes('احجز')) {
      reply = isArabic
        ? 'تم تجهيز رابط الدفع السريع عبر واتساب! أرسل رقم اللوحة والمنطقة والمدة (مثال: DXB H 77201 PZ_A1 2).'
        : 'WhatsApp Quick-Pay ready! Reply with: <PLATE> <ZONE> <HOURS> (e.g. DXB H 77201 PZ_A1 2).';
    } else if (text.startsWith('EXTEND') || text.includes('تمديد')) {
      reply = isArabic
        ? 'تم تحديد جلستك النشطة. أرسل عدد الساعات للتمديد (1–4 ساعات) أو افتح تطبيق ساعد.'
        : 'Active session located! Reply with hours to extend (1–4h) or tap your push reminder to renew.';
    } else if (text.startsWith('STATUS') || text.includes('حالة')) {
      const activeCount = store.autoPaySessions.filter((s) => s.status === 'active').length;
      reply = isArabic
        ? `لديك ${activeCount} جلسة دفع تلقائي نشطة حالياً.`
        : `You have ${activeCount} active Free-Flow AutoPay session(s) right now.`;
    } else if (text.startsWith('FINES') || text.includes('مخالف')) {
      const d = store.fineDiscountPolicy;
      reply = isArabic
        ? `خصم السداد المبكر مفعّل: ${d.earlyDiscountPct}% خلال ${d.earlyWindowDays} يوماً.`
        : `Early-payment fine discount active: ${d.earlyDiscountPct}% off within ${d.earlyWindowDays} days.`;
    } else {
      reply = isArabic
        ? 'مرحباً بك في بوت ساعد واتساب! الأوامر: دفع · تمديد · حالة · مخالفات'
        : 'Welcome to SAAED WhatsApp Bot! Commands: PAY · EXTEND · STATUS · FINES';
    }
    res.json({ ok: true, channel: 'whatsapp_adapter', mode: 'mock_adapter', reply });
  });

  app.get('/api/driver/channels/qr-quote', (req, res) => {
    const zoneId = String(req.query?.zoneId || deps.zones[0]?.id || 'PZ_A1');
    const bayCode = String(req.query?.bayCode || 'PU_1');
    const hours = Math.max(1, Math.min(24, Number(req.query?.hours || 2)));
    const spaceType = String(req.query?.spaceType || 'Standard') as SpaceType;
    const zone = deps.zones.find((z) => z.id === zoneId);
    const quote = computeVariableTariff({
      zone,
      spaceType,
      startsAt: new Date(),
      durationMinutes: hours * 60,
      rules: store.tariffRules,
    });
    res.json({
      ok: true,
      zoneId,
      zoneName: zone?.name || zoneId,
      bayCode,
      hours,
      spaceType,
      deepLink: `/customer?payBay=${encodeURIComponent(bayCode)}&zone=${encodeURIComponent(zoneId)}&hours=${hours}`,
      quote,
    });
  });

  // --- 7. TARIFFS: VARIABLE PEAK / OFF-PEAK, DAILY CAP, FREE DAYS ---
  app.get('/api/driver/tariffs/quote', (req, res) => {
    const zoneId = String(req.query?.zoneId || deps.zones[0]?.id || 'PZ_A1');
    const spaceType = String(req.query?.spaceType || 'Standard') as SpaceType;
    const startsAt = req.query?.startsAt ? String(req.query.startsAt) : new Date().toISOString();
    const durationMinutes = Number(req.query?.durationMinutes || 120);
    const zone = deps.zones.find((z) => z.id === zoneId);
    const quote = computeVariableTariff({
      zone,
      spaceType,
      startsAt,
      durationMinutes,
      rules: store.tariffRules,
    });
    res.json({ ok: true, zoneId, rules: store.tariffRules, quote });
  });

  app.get('/api/hub/tariffs/rules', (_req, res) => {
    res.json({ ok: true, rules: store.tariffRules });
  });

  app.post('/api/hub/tariffs/rules', deps.requireRoles('admin', 'ops'), (req, res) => {
    store.tariffRules = {
      ...store.tariffRules,
      peakHoursStart: Math.max(0, Math.min(23, Number(req.body?.peakHoursStart ?? store.tariffRules.peakHoursStart))),
      peakHoursEnd: Math.max(0, Math.min(23, Number(req.body?.peakHoursEnd ?? store.tariffRules.peakHoursEnd))),
      dailyCapAed: Math.max(5, Number(req.body?.dailyCapAed ?? store.tariffRules.dailyCapAed)),
      vatRatePct: Math.max(0, Math.min(15, Number(req.body?.vatRatePct ?? store.tariffRules.vatRatePct))),
      freeDays: Array.isArray(req.body?.freeDays) ? req.body.freeDays.map(Number) : store.tariffRules.freeDays,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json({ ok: true, rules: store.tariffRules });
  });
}
