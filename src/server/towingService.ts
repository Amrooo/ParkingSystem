import fs from 'fs';
import path from 'path';
import type { Express, RequestHandler } from 'express';
import type { ParkingSystemConfig } from '../types/parkingHub';

export type TowingServiceKey = 'towing' | 'battery' | 'tire' | 'fuel' | 'lockout';

// 6-Stage Support / Towing Lifecycle:
// 1. submitted (تقديم) -> 2. approved (اعتماد) -> 3. assigned (إسناد) -> 4. arrived (وصول) -> 5. in_action (إجراء) -> 6. closed (إغلاق)
export type TowingRequestStatus =
  | 'submitted'
  | 'approved'
  | 'assigned'
  | 'arrived'
  | 'in_action'
  | 'closed'
  | 'rejected';

export interface TowingFleetTruck {
  id: string;
  name: string;
  nameAr: string;
  type: 'flatbed' | 'ev_flatbed' | 'roadside_van';
  plate: string;
  driverName: string;
  driverNameAr: string;
  phone: string;
  lat: number;
  lng: number;
  baseZone: string;
  status: 'available' | 'dispatched';
  activeRequestId?: string | null;
}

export interface TowingServiceRequest {
  id: string;
  requesterType: 'public' | 'operations';
  driverId: string;
  customerName: string;
  plate: string;
  serviceKey: TowingServiceKey;
  serviceLabel: string;
  serviceLabelAr: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffAddress?: string;
  notes?: string;
  subtotalAed: number;
  vatAed: number;
  totalAed: number;
  paymentMethod: string;
  paymentReference: string;
  paidAt: string;
  status: TowingRequestStatus;
  assignedTruckId?: string | null;
  assignedTruckName?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhone?: string | null;
  dispatchNote?: string | null;
  actionSummary?: string | null;
  etaMin?: number | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  dispatchedAt?: string | null;
  arrivedAt?: string | null;
  actionStartedAt?: string | null;
  completedAt?: string | null;
  rejectionReason?: string | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_TOWING_FEES_AED: Record<TowingServiceKey, number> = {
  towing: 250,
  battery: 85,
  tire: 95,
  fuel: 75,
  lockout: 120,
};

const SERVICE_LABELS: Record<TowingServiceKey, { en: string; ar: string }> = {
  towing: { en: 'Flatbed Towing & Recovery', ar: 'سحب وونش مركبات' },
  battery: { en: 'Battery Jump-Start', ar: 'شحن وتشغيل البطارية' },
  tire: { en: 'Flat Tire Change', ar: 'تبديل الإطار' },
  fuel: { en: 'Emergency Fuel Delivery', ar: 'تزويد وقود طارئ' },
  lockout: { en: 'Vehicle Lockout Unlock', ar: 'فتح أبواب المركبة' },
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const TOWING_FILE = path.resolve(DATA_DIR, 'towing-requests.json');

const towingFleet: TowingFleetTruck[] = [
  {
    id: 'TOW-01',
    name: 'SAAED Flatbed Recovery 01',
    nameAr: 'ونش ساعد المسطّح 01',
    type: 'flatbed',
    plate: 'AD 7 44012',
    driverName: 'Tariq Al Mazrouei',
    driverNameAr: 'طارق المزروعي',
    phone: '+971 50 412 8801',
    lat: 24.4972,
    lng: 54.3654,
    baseZone: 'Corniche Recovery Hub',
    status: 'available',
    activeRequestId: null,
  },
  {
    id: 'TOW-02',
    name: 'SAAED EV Low-Loader Flatbed 02',
    nameAr: 'ونش ساعد للمركبات الكهربائية 02',
    type: 'ev_flatbed',
    plate: 'AD 7 44019',
    driverName: 'Khalid Al Mansoori',
    driverNameAr: 'خالد المنصوري',
    phone: '+971 50 412 8802',
    lat: 24.4918,
    lng: 54.3742,
    baseZone: 'Al Danah EV Depot',
    status: 'available',
    activeRequestId: null,
  },
  {
    id: 'TOW-03',
    name: 'SAAED Rapid Roadside Van 03',
    nameAr: 'وحدة ساعد للمساعدة السريعة 03',
    type: 'roadside_van',
    plate: 'AD 7 44025',
    driverName: 'Saeed Al Dhaheri',
    driverNameAr: 'سعيد الظاهري',
    phone: '+971 50 412 8803',
    lat: 24.4892,
    lng: 54.3618,
    baseZone: 'Khalidiyah Rapid Post',
    status: 'available',
    activeRequestId: null,
  },
];

let towingRequests: TowingServiceRequest[] = [];

function normalizeStatus(raw: string): TowingRequestStatus {
  switch (raw) {
    case 'paid_pending_approval':
    case 'submitted':
      return 'submitted';
    case 'approved':
      return 'approved';
    case 'dispatched':
    case 'en_route':
    case 'assigned':
      return 'assigned';
    case 'arrived':
      return 'arrived';
    case 'in_action':
      return 'in_action';
    case 'completed':
    case 'closed':
      return 'closed';
    case 'rejected':
      return 'rejected';
    default:
      return 'submitted';
  }
}

function loadTowingRequests(): void {
  try {
    if (fs.existsSync(TOWING_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TOWING_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        towingRequests = parsed.map((r: any) => ({
          ...r,
          requesterType: r?.requesterType === 'operations' ? 'operations' : 'public',
          status: normalizeStatus(String(r?.status || 'submitted')),
        }));
      }
    }
  } catch {
    towingRequests = [];
  }
}

function saveTowingRequests(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(TOWING_FILE, JSON.stringify(towingRequests, null, 2));
  } catch {
    // non-blocking
  }
}

export function getEffectiveTowingFees(cfg: ParkingSystemConfig): Record<TowingServiceKey, number> {
  const custom = cfg?.operations?.towingFeesAed;
  return {
    towing: Number(custom?.towing ?? DEFAULT_TOWING_FEES_AED.towing),
    battery: Number(custom?.battery ?? DEFAULT_TOWING_FEES_AED.battery),
    tire: Number(custom?.tire ?? DEFAULT_TOWING_FEES_AED.tire),
    fuel: Number(custom?.fuel ?? DEFAULT_TOWING_FEES_AED.fuel),
    lockout: Number(custom?.lockout ?? DEFAULT_TOWING_FEES_AED.lockout),
  };
}

export function registerTowingRoutes(
  app: Express,
  deps: {
    requireRoles: (...roles: Array<'admin' | 'ops' | 'owner' | 'inspector' | 'driver' | 'towing_manager'>) => RequestHandler;
    getActiveConfig: () => ParkingSystemConfig;
    getActiveDriverProfile: (driverId?: string) => { id: string; fullName: string; walletBalanceAed: number };
    emitPortalNotification: (p: any) => void;
    emitDriverNotice: (p: any) => void;
    sendCustomerWebPush: (p: any) => Promise<number>;
    savePersistedWorkspaceState: () => void;
    broadcastState: () => void;
  }
): void {
  loadTowingRequests();

  // Shared list of support/towing requests (filterable by driverId or requesterType) + live Configurator fees + fleet
  app.get('/api/towing/requests', (req, res) => {
    const driverId = typeof req.query.driverId === 'string' ? req.query.driverId : '';
    const requesterType = typeof req.query.requesterType === 'string' ? req.query.requesterType : '';
    const cfg = deps.getActiveConfig();
    const fees = getEffectiveTowingFees(cfg);
    const vatPct = cfg.operations.vatPct ?? 5;
    let list = towingRequests;
    if (driverId) list = list.filter((r) => r.driverId === driverId);
    if (requesterType === 'public' || requesterType === 'operations') {
      list = list.filter((r) => r.requesterType === requesterType);
    }
    res.json({
      ok: true,
      requests: list,
      fleet: towingFleet,
      fees,
      vatPct,
    });
  });

  // Public (Customer App): Pay fees & submit towing request (Stage 1: submitted)
  app.post('/api/driver/towing/request', (req, res) => {
    const {
      driverId,
      plate,
      serviceKey = 'towing',
      pickupLat,
      pickupLng,
      pickupAddress,
      dropoffAddress,
      notes,
      paymentMethod = 'ParkPay Wallet',
    } = (req.body || {}) as {
      driverId?: string;
      plate?: string;
      serviceKey?: TowingServiceKey;
      pickupLat?: number;
      pickupLng?: number;
      pickupAddress?: string;
      dropoffAddress?: string;
      notes?: string;
      paymentMethod?: string;
    };

    const validKey: TowingServiceKey = ['towing', 'battery', 'tire', 'fuel', 'lockout'].includes(serviceKey)
      ? serviceKey
      : 'towing';
    const profile = deps.getActiveDriverProfile(driverId);
    const cfg = deps.getActiveConfig();
    const fees = getEffectiveTowingFees(cfg);
    const subtotalAed = Math.round((fees[validKey] ?? 250) * 100) / 100;
    const vatPct = cfg.operations.vatPct ?? 5;
    const vatAed = Math.round(subtotalAed * (vatPct / 100) * 100) / 100;
    const totalAed = Math.round((subtotalAed + vatAed) * 100) / 100;

    if (paymentMethod === 'ParkPay Wallet') {
      if (profile.walletBalanceAed < totalAed) {
        return res.status(400).json({
          ok: false,
          error: `Insufficient ParkPay Wallet balance (AED ${profile.walletBalanceAed.toFixed(2)} < AED ${totalAed.toFixed(2)}).`,
        });
      }
      profile.walletBalanceAed = Math.round((profile.walletBalanceAed - totalAed) * 100) / 100;
    }

    const now = new Date().toISOString();
    const reqId = `TOW-PUB-${Date.now().toString().slice(-6)}`;
    const cleanPlate = String(plate || 'UNSPECIFIED').trim().toUpperCase();
    const lat = Number.isFinite(Number(pickupLat)) ? Number(pickupLat) : 24.4945;
    const lng = Number.isFinite(Number(pickupLng)) ? Number(pickupLng) : 54.3695;

    const record: TowingServiceRequest = {
      id: reqId,
      requesterType: 'public',
      driverId: profile.id,
      customerName: profile.fullName,
      plate: cleanPlate,
      serviceKey: validKey,
      serviceLabel: SERVICE_LABELS[validKey].en,
      serviceLabelAr: SERVICE_LABELS[validKey].ar,
      pickupLat: +lat.toFixed(6),
      pickupLng: +lng.toFixed(6),
      pickupAddress: String(pickupAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).slice(0, 180),
      dropoffAddress: dropoffAddress ? String(dropoffAddress).slice(0, 180) : undefined,
      notes: notes ? String(notes).slice(0, 240) : undefined,
      subtotalAed,
      vatAed,
      totalAed,
      paymentMethod: String(paymentMethod || 'ParkPay Wallet'),
      paymentReference: `PAY-${reqId.slice(-6)}`,
      paidAt: now,
      status: 'submitted',
      assignedTruckId: null,
      assignedTruckName: null,
      assignedDriverName: null,
      assignedDriverPhone: null,
      etaMin: null,
      createdAt: now,
      updatedAt: now,
    };

    towingRequests.unshift(record);
    if (towingRequests.length > 150) towingRequests.length = 150;
    saveTowingRequests();
    deps.savePersistedWorkspaceState();
    deps.broadcastState();

    deps.emitPortalNotification({
      targetRoles: ['admin', 'ops', 'towing_manager'],
      category: 'dispatch',
      severity: 'urgent',
      title: `Public Support Request · ${record.id} (${cleanPlate})`,
      titleAr: `طلب سحب من الجمهور · ${record.id}`,
      message: `${profile.fullName} submitted & paid AED ${totalAed.toFixed(2)} for ${record.serviceLabel} at ${record.pickupAddress}.`,
      messageAr: `قدّم ${profile.fullName} طلباً مدفوعاً (${totalAed.toFixed(2)} د.إ) لخدمة ${record.serviceLabelAr}.`,
      plate: cleanPlate,
      entityId: record.id,
    });

    void deps.sendCustomerWebPush({
      driverId: profile.id,
      plate: cleanPlate,
      title: `Support Request Submitted · ${record.id}`,
      body: `AED ${totalAed.toFixed(2)} paid for ${record.serviceLabel}. Awaiting Towing Manager approval & truck assignment.`,
      url: '/customer',
      tag: `towing-${record.id}`,
    });

    res.status(201).json({
      ok: true,
      request: record,
      walletBalanceAed: profile.walletBalanceAed,
    });
  });

  // Operations (Admin/Ops Portal): Submit a support/towing request on behalf of Operations & track live
  app.post('/api/hub/towing/request', deps.requireRoles('admin', 'ops', 'owner', 'towing_manager'), (req, res) => {
    const authUser = (req as any).authUser;
    const {
      plate,
      serviceKey = 'towing',
      pickupLat,
      pickupLng,
      pickupAddress,
      dropoffAddress,
      notes,
    } = (req.body || {}) as {
      plate?: string;
      serviceKey?: TowingServiceKey;
      pickupLat?: number;
      pickupLng?: number;
      pickupAddress?: string;
      dropoffAddress?: string;
      notes?: string;
    };

    const validKey: TowingServiceKey = ['towing', 'battery', 'tire', 'fuel', 'lockout'].includes(serviceKey)
      ? serviceKey
      : 'towing';
    const now = new Date().toISOString();
    const reqId = `TOW-OPS-${Date.now().toString().slice(-6)}`;
    const cleanPlate = String(plate || 'OPS-TARGET').trim().toUpperCase();
    const lat = Number.isFinite(Number(pickupLat)) ? Number(pickupLat) : 24.4945;
    const lng = Number.isFinite(Number(pickupLng)) ? Number(pickupLng) : 54.3695;

    const record: TowingServiceRequest = {
      id: reqId,
      requesterType: 'operations',
      driverId: authUser?.id || 'OPS-CTRL',
      customerName: `${authUser?.fullName || 'Operations Control'} (Operations)`,
      plate: cleanPlate,
      serviceKey: validKey,
      serviceLabel: SERVICE_LABELS[validKey].en,
      serviceLabelAr: SERVICE_LABELS[validKey].ar,
      pickupLat: +lat.toFixed(6),
      pickupLng: +lng.toFixed(6),
      pickupAddress: String(pickupAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).slice(0, 180),
      dropoffAddress: dropoffAddress ? String(dropoffAddress).slice(0, 180) : undefined,
      notes: notes ? String(notes).slice(0, 240) : undefined,
      subtotalAed: 0,
      vatAed: 0,
      totalAed: 0,
      paymentMethod: 'Operations Dispatch Order',
      paymentReference: `OPS-${reqId.slice(-6)}`,
      paidAt: now,
      status: 'submitted',
      assignedTruckId: null,
      assignedTruckName: null,
      assignedDriverName: null,
      assignedDriverPhone: null,
      etaMin: null,
      createdAt: now,
      updatedAt: now,
    };

    towingRequests.unshift(record);
    if (towingRequests.length > 150) towingRequests.length = 150;
    saveTowingRequests();
    deps.broadcastState();

    deps.emitPortalNotification({
      targetRoles: ['towing_manager', 'admin', 'ops'],
      category: 'dispatch',
      severity: 'urgent',
      title: `Operations Support Request · ${record.id} (${cleanPlate})`,
      titleAr: `طلب دعم من العمليات · ${record.id}`,
      message: `Operations requested ${record.serviceLabel} for ${cleanPlate} at ${record.pickupAddress}.`,
      messageAr: `طلبت العمليات خدمة ${record.serviceLabelAr} للمركبة ${cleanPlate}.`,
      plate: cleanPlate,
      entityId: record.id,
    });

    res.status(201).json({ ok: true, request: record });
  });

  // Stage 2: Approve request (submitted -> approved)
  app.post('/api/hub/towing/:id/approve', deps.requireRoles('admin', 'ops', 'owner', 'towing_manager'), (req, res) => {
    const item = towingRequests.find((r) => r.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Towing request not found' });
    const now = new Date().toISOString();
    const approver = String((req.body as any)?.actor || (req as any).authUser?.fullName || 'Towing Manager');
    item.status = 'approved';
    item.approvedBy = approver;
    item.approvedAt = now;
    item.updatedAt = now;
    saveTowingRequests();
    deps.broadcastState();

    if (item.requesterType === 'public') {
      void deps.sendCustomerWebPush({
        driverId: item.driverId,
        plate: item.plate,
        title: `Towing Request Approved · ${item.id}`,
        body: `Your ${item.serviceLabel} request is approved. Assigning nearest towing truck now.`,
        url: '/customer',
        tag: `towing-approve-${item.id}`,
      });
    }
    res.json({ ok: true, request: item, fleet: towingFleet });
  });

  // Stage 3: Approve (if needed) & Assign Towing Truck (assigned)
  app.post('/api/hub/towing/:id/approve-dispatch', deps.requireRoles('admin', 'ops', 'owner', 'towing_manager'), (req, res) => {
    const item = towingRequests.find((r) => r.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Towing request not found' });

    const { truckId, etaMin = 12, actor, dispatchNote } = (req.body || {}) as {
      truckId?: string;
      etaMin?: number;
      actor?: string;
      dispatchNote?: string;
    };
    const truck =
      towingFleet.find((t) => t.id === truckId) ||
      towingFleet.find((t) => t.status === 'available') ||
      towingFleet[0];
    if (!truck) return res.status(409).json({ ok: false, error: 'No towing trucks configured' });

    const now = new Date().toISOString();
    const approver = String(actor || (req as any).authUser?.fullName || 'Towing Manager');
    if (item.assignedTruckId && item.assignedTruckId !== truck.id) {
      const prevTruck = towingFleet.find((t) => t.id === item.assignedTruckId);
      if (prevTruck && prevTruck.activeRequestId === item.id) {
        prevTruck.status = 'available';
        prevTruck.activeRequestId = null;
      }
    }
    item.status = 'assigned';
    item.assignedTruckId = truck.id;
    item.assignedTruckName = truck.name;
    item.assignedDriverName = truck.driverName;
    item.assignedDriverPhone = truck.phone;
    item.dispatchNote = dispatchNote ? String(dispatchNote).slice(0, 240) : item.dispatchNote || null;
    item.etaMin = Math.max(3, Math.min(90, Number(etaMin) || 12));
    if (!item.approvedAt) {
      item.approvedBy = approver;
      item.approvedAt = now;
    }
    item.dispatchedAt = now;
    item.updatedAt = now;

    truck.status = 'dispatched';
    truck.activeRequestId = item.id;

    saveTowingRequests();
    deps.broadcastState();

    if (item.requesterType === 'public') {
      deps.emitDriverNotice({
        plate: item.plate,
        driverId: item.driverId,
        kind: 'permit_activated',
        title: `Towing Truck Assigned · ${truck.id}`,
        body: `${truck.name} (Driver: ${truck.driverName}) has been assigned to your pinned location. ETA: ${item.etaMin} min.`,
      });

      void deps.sendCustomerWebPush({
        driverId: item.driverId,
        plate: item.plate,
        title: `Towing Truck Assigned · ${truck.id}`,
        body: `${truck.name} (${truck.driverName}) is heading to ${item.pickupAddress}. ETA: ${item.etaMin} min.`,
        url: '/customer',
        tag: `towing-dispatch-${item.id}`,
      });
    }

    res.json({ ok: true, request: item, truck, fleet: towingFleet });
  });

  // Stages 4, 5, 6 & Reject: arrived -> in_action -> closed (or rejected)
  app.post('/api/hub/towing/:id/status', deps.requireRoles('admin', 'ops', 'owner', 'towing_manager'), (req, res) => {
    const item = towingRequests.find((r) => r.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Towing request not found' });

    const { status: rawStatus, reason, actionSummary } = (req.body || {}) as {
      status?: string;
      reason?: string;
      actionSummary?: string;
    };
    const nextStatus = normalizeStatus(String(rawStatus || ''));
    if (!['approved', 'assigned', 'arrived', 'in_action', 'closed', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ ok: false, error: 'Invalid towing status' });
    }
    const now = new Date().toISOString();
    item.status = nextStatus;
    item.updatedAt = now;
    if (nextStatus === 'arrived') item.arrivedAt = now;
    if (nextStatus === 'in_action') {
      item.actionStartedAt = now;
      if (actionSummary) item.actionSummary = String(actionSummary).slice(0, 240);
    }
    if (nextStatus === 'closed') {
      item.completedAt = now;
      if (actionSummary) item.actionSummary = String(actionSummary).slice(0, 240);
    }
    if (nextStatus === 'rejected' && reason) item.rejectionReason = String(reason).slice(0, 240);

    if ((nextStatus === 'closed' || nextStatus === 'rejected') && item.assignedTruckId) {
      const truck = towingFleet.find((t) => t.id === item.assignedTruckId);
      if (truck && truck.activeRequestId === item.id) {
        truck.status = 'available';
        truck.activeRequestId = null;
      }
    }

    saveTowingRequests();
    deps.broadcastState();

    if (item.requesterType === 'public') {
      const bodyText =
        nextStatus === 'arrived'
          ? `${item.assignedTruckName || 'Recovery truck'} has arrived at your pickup location.`
          : nextStatus === 'in_action'
            ? `${item.assignedTruckName || 'Recovery crew'} is actively performing ${item.serviceLabel} on site.`
            : nextStatus === 'closed'
              ? `Your ${item.serviceLabel} request (${item.id}) is closed and completed.`
              : nextStatus === 'rejected'
                ? `Request ${item.id} declined${reason ? `: ${reason}` : ''}. Refund initiated.`
                : `${item.assignedTruckName || 'Recovery truck'} status updated to ${nextStatus}.`;

      void deps.sendCustomerWebPush({
        driverId: item.driverId,
        plate: item.plate,
        title: `Towing Update · ${item.id}`,
        body: bodyText,
        url: '/customer',
        tag: `towing-status-${item.id}`,
      });
    }

    res.json({ ok: true, request: item, fleet: towingFleet });
  });

  // Customer App: Rate a closed towing service (1–5 stars + optional feedback comment)
  app.post('/api/driver/towing/:id/rate', (req, res) => {
    const item = towingRequests.find((r) => r.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Towing request not found' });
    if (item.status !== 'closed') {
      return res.status(400).json({ ok: false, error: 'Only closed towing orders can be rated' });
    }
    const { rating, comment } = (req.body || {}) as { rating?: number; comment?: string };
    const stars = Math.round(Number(rating));
    if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
      return res.status(400).json({ ok: false, error: 'Rating must be between 1 and 5 stars' });
    }
    const now = new Date().toISOString();
    item.rating = stars;
    item.ratingComment = comment ? String(comment).trim().slice(0, 280) : null;
    item.ratedAt = now;
    item.updatedAt = now;

    saveTowingRequests();
    deps.broadcastState();

    deps.emitPortalNotification({
      targetRoles: ['admin', 'ops', 'towing_manager'],
      category: 'system',
      severity: stars <= 2 ? 'high' : 'low',
      title: `Towing Rated ${stars}/5 ★ · ${item.id}`,
      titleAr: `تقييم خدمة السحب ${stars}/5 ★ · ${item.id}`,
      message: item.ratingComment
        ? `${item.customerName} rated ${item.assignedTruckId || 'Towing'}: "${item.ratingComment}"`
        : `${item.customerName} rated ${item.assignedTruckId || 'Towing'} service ${stars}/5 stars.`,
      messageAr: item.ratingComment
        ? `قيّم ${item.customerName} الخدمة: "${item.ratingComment}"`
        : `قيّم ${item.customerName} خدمة السحب بـ ${stars} من 5 نجوم.`,
      plate: item.plate,
      entityId: item.id,
    });

    res.json({ ok: true, request: item });
  });
}
