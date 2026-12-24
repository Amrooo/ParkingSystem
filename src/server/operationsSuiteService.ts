import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler } from 'express';
import type { InspectionCase, ParkingSpace, ParkingZone, PatrolUnit } from '../types/parkingHub';

// ---------------------------------------------------------------------------
// Unified Operations Suite Service
//  1. Reserved Parking Management (Shops, Government Entities, Mosque Imams)
//  2. Public Complaints, Feedback & Suggestions
//  3. Parking Status Heatmaps (Pressure, Compliance, Non-Compliance, Status)
//  4. Fleet Vehicle Handover, Receive & Safety Inspection Logs
// ---------------------------------------------------------------------------

export interface ReservedParkingRecord {
  id: string;
  beneficiaryName: string;
  beneficiaryType: 'shop' | 'government' | 'mosque_imam' | 'vip';
  zoneId: string;
  baysReserved: number;
  plates: string[];
  validFrom: string;
  validTo: string;
  status: 'active' | 'pending' | 'expired';
  notes?: string;
  createdAt: string;
}

export interface PublicFeedbackRecord {
  id: string;
  kind: 'complaint' | 'feedback' | 'suggestion';
  subject: string;
  message: string;
  zoneId?: string;
  plate?: string;
  contact?: string;
  priority: 'high' | 'medium' | 'low';
  status: 'open' | 'in_progress' | 'resolved';
  resolutionNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface FleetHandoverLog {
  id: string;
  vehicleId: string;
  vehicleType: 'patrol' | 'towing' | 'inspection';
  action: 'handover' | 'receive';
  driverName: string;
  odometerKm: number;
  fuelOrBatteryPct: number;
  checklist: {
    brakes: boolean;
    tires: boolean;
    lights: boolean;
    anprCameras: boolean;
    gpsTracker: boolean;
    radioComms: boolean;
    firstAidKit: boolean;
  };
  overallCondition: 'pass' | 'attention' | 'grounded';
  notes?: string;
  loggedAt: string;
}

interface SuiteStore {
  reservations: ReservedParkingRecord[];
  feedback: PublicFeedbackRecord[];
  handovers: FleetHandoverLog[];
}

const DATA_FILE = path.resolve(process.cwd(), 'data', 'operations-suite.json');

function defaultStore(): SuiteStore {
  const now = new Date();
  const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60_000).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  return {
    reservations: [
      {
        id: 'RES-1001',
        beneficiaryName: 'مسجد الشيخ زايد — موقف الإمام',
        beneficiaryType: 'mosque_imam',
        zoneId: 'PZ_A1',
        baysReserved: 2,
        plates: ['AUH 12 88401'],
        validFrom: today,
        validTo: nextYear,
        status: 'active',
        notes: 'موقف مخصص لإمام المسجد والمؤذن',
        createdAt: now.toISOString(),
      },
      {
        id: 'RES-1002',
        beneficiaryName: 'Al Amal Pharmacy (Shop Owner)',
        beneficiaryType: 'shop',
        zoneId: 'PZ_C3',
        baysReserved: 3,
        plates: ['DXB B 44219', 'DXB K 91022'],
        validFrom: today,
        validTo: nextYear,
        status: 'active',
        createdAt: now.toISOString(),
      },
      {
        id: 'RES-1003',
        beneficiaryName: 'Department of Municipalities — Field Fleet',
        beneficiaryType: 'government',
        zoneId: 'PZ_B2',
        baysReserved: 4,
        plates: ['AUH 4 10022'],
        validFrom: today,
        validTo: nextYear,
        status: 'active',
        createdAt: now.toISOString(),
      },
    ],
    feedback: [
      {
        id: 'FB-1001',
        kind: 'suggestion',
        subject: 'إضافة مظلات في مواقف أصحاب الهمم',
        message: 'نقترح إضافة مظلات شمسية إضافية في منطقة PZ_A1 لمواقف أصحاب الهمم.',
        zoneId: 'PZ_A1',
        priority: 'medium',
        status: 'open',
        createdAt: now.toISOString(),
      },
    ],
    handovers: [
      {
        id: 'HO-1001',
        vehicleId: 'PATROL-AUH-01',
        vehicleType: 'patrol',
        action: 'handover',
        driverName: 'Tariq Al Mansoori',
        odometerKm: 42810,
        fuelOrBatteryPct: 86,
        checklist: {
          brakes: true,
          tires: true,
          lights: true,
          anprCameras: true,
          gpsTracker: true,
          radioComms: true,
          firstAidKit: true,
        },
        overallCondition: 'pass',
        notes: 'All 4 ANPR lenses cleaned & verified.',
        loggedAt: now.toISOString(),
      },
    ],
  };
}

function loadStore(): SuiteStore {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return { ...defaultStore(), ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) };
    }
  } catch {
    // ignore
  }
  return defaultStore();
}

function saveStore(store: SuiteStore): void {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

export interface OperationsSuiteDeps {
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  cases: InspectionCase[];
  patrolUnits: PatrolUnit[];
  requireRoles: (...roles: any[]) => RequestHandler;
}

export function registerOperationsSuiteRoutes(app: Express, deps: OperationsSuiteDeps): void {
  const store = loadStore();

  // --- 1. RESERVED PARKING (SHOPS, GOV ENTITIES, MOSQUE IMAMS) ---
  app.get('/api/hub/suite/reservations', deps.requireRoles('admin', 'ops'), (_req, res) => {
    res.json({ ok: true, reservations: store.reservations });
  });

  app.post('/api/hub/suite/reservations', deps.requireRoles('admin', 'ops'), (req, res) => {
    const beneficiaryName = String(req.body?.beneficiaryName || '').trim();
    if (!beneficiaryName) return res.status(400).json({ ok: false, error: 'Beneficiary name is required' });
    const rec: ReservedParkingRecord = {
      id: `RES-${Date.now().toString().slice(-6)}`,
      beneficiaryName,
      beneficiaryType: (req.body?.beneficiaryType || 'shop') as ReservedParkingRecord['beneficiaryType'],
      zoneId: String(req.body?.zoneId || deps.zones[0]?.id || 'PZ_A1'),
      baysReserved: Math.max(1, Number(req.body?.baysReserved || 1)),
      plates: String(req.body?.plates || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
      validFrom: String(req.body?.validFrom || new Date().toISOString().slice(0, 10)),
      validTo: String(req.body?.validTo || new Date(Date.now() + 180 * 24 * 60 * 60_000).toISOString().slice(0, 10)),
      status: 'active',
      notes: req.body?.notes ? String(req.body.notes) : undefined,
      createdAt: new Date().toISOString(),
    };
    store.reservations.unshift(rec);
    saveStore(store);
    res.json({ ok: true, reservation: rec });
  });

  app.delete('/api/hub/suite/reservations/:id', deps.requireRoles('admin', 'ops'), (req, res) => {
    const idx = store.reservations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Not found' });
    store.reservations.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- 2. PUBLIC COMPLAINTS, FEEDBACK & SUGGESTIONS ---
  app.post('/api/driver/feedback', (req, res) => {
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!subject || !message) {
      return res.status(400).json({ ok: false, error: 'Subject and message are required' });
    }
    const rec: PublicFeedbackRecord = {
      id: `FB-${Date.now().toString().slice(-6)}`,
      kind: (req.body?.kind || 'complaint') as PublicFeedbackRecord['kind'],
      subject,
      message,
      zoneId: req.body?.zoneId ? String(req.body.zoneId) : undefined,
      plate: req.body?.plate ? String(req.body.plate).toUpperCase() : undefined,
      contact: req.body?.contact ? String(req.body.contact) : undefined,
      priority: req.body?.kind === 'complaint' ? 'high' : 'medium',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    store.feedback.unshift(rec);
    saveStore(store);
    res.json({ ok: true, record: rec });
  });

  app.get('/api/hub/suite/feedback', deps.requireRoles('admin', 'ops'), (_req, res) => {
    res.json({ ok: true, feedback: store.feedback });
  });

  app.patch('/api/hub/suite/feedback/:id', deps.requireRoles('admin', 'ops'), (req, res) => {
    const rec = store.feedback.find((f) => f.id === req.params.id);
    if (!rec) return res.status(404).json({ ok: false, error: 'Not found' });
    if (req.body?.status) rec.status = req.body.status;
    if (typeof req.body?.resolutionNote === 'string') rec.resolutionNote = req.body.resolutionNote;
    rec.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ ok: true, record: rec });
  });

  // --- 3. PARKING STATUS HEATMAPS (PRESSURE, COMPLIANCE, NON-COMPLIANCE, STATUS) ---
  app.get('/api/hub/suite/heatmaps', deps.requireRoles('admin', 'ops'), (_req, res) => {
    const zones = deps.zones.map((z) => {
      const zSpaces = deps.spaces.filter((s) => s.zoneId === z.id && (s.type as string) !== 'Restricted');
      const total = Math.max(1, zSpaces.length);
      const free = zSpaces.filter((s) => s.status === 'free').length;
      const occupied = zSpaces.filter((s) => s.status !== 'free').length;
      const compliant = zSpaces.filter(
        (s) => s.status !== 'free' && (s.paymentStatus === 'paid' || s.paymentStatus === 'permit' || s.paymentStatus === 'grace_period')
      ).length;
      const nonCompliant = Math.max(0, occupied - compliant);
      const violationBays = zSpaces.filter((s) => s.status === 'violation').length;
      const openCases = deps.cases.filter((c) => c.zoneId === z.id && c.stage !== 'confirmed' && c.stage !== 'rejected').length;

      const pressurePct = Math.round((occupied / total) * 100);
      const compliancePct = occupied > 0 ? Math.round((compliant / occupied) * 100) : 100;
      const nonCompliancePct = occupied > 0 ? Math.round((nonCompliant / occupied) * 100) : 0;

      return {
        zoneId: z.id,
        code: z.code || z.id,
        name: z.name,
        parkingMode: z.parkingMode || 'open',
        totalBays: zSpaces.length,
        free,
        occupied,
        compliant,
        nonCompliant,
        violationBays,
        openCases,
        pressurePct,
        compliancePct,
        nonCompliancePct,
      };
    });
    res.json({ ok: true, zones });
  });

  // --- 4. FLEET VEHICLE HANDOVER, RECEIVE & SAFETY INSPECTION ---
  app.get('/api/hub/suite/fleet-handovers', deps.requireRoles('admin', 'ops'), (_req, res) => {
    res.json({
      ok: true,
      vehicles: deps.patrolUnits.map((p) => ({ id: p.id, name: p.name, plate: p.plate, status: p.status })),
      handovers: store.handovers,
    });
  });

  app.post('/api/hub/suite/fleet-handovers', deps.requireRoles('admin', 'ops'), (req, res) => {
    const vehicleId = String(req.body?.vehicleId || '').trim();
    const driverName = String(req.body?.driverName || '').trim();
    if (!vehicleId || !driverName) {
      return res.status(400).json({ ok: false, error: 'Vehicle ID and driver name are required' });
    }
    const cl = req.body?.checklist || {};
    const checklist = {
      brakes: Boolean(cl.brakes),
      tires: Boolean(cl.tires),
      lights: Boolean(cl.lights),
      anprCameras: Boolean(cl.anprCameras),
      gpsTracker: Boolean(cl.gpsTracker),
      radioComms: Boolean(cl.radioComms),
      firstAidKit: Boolean(cl.firstAidKit),
    };
    const passedCount = Object.values(checklist).filter(Boolean).length;
    const overallCondition: FleetHandoverLog['overallCondition'] =
      passedCount === 7 ? 'pass' : passedCount >= 5 ? 'attention' : 'grounded';

    const log: FleetHandoverLog = {
      id: `HO-${Date.now().toString().slice(-6)}`,
      vehicleId,
      vehicleType: (req.body?.vehicleType || 'patrol') as FleetHandoverLog['vehicleType'],
      action: req.body?.action === 'receive' ? 'receive' : 'handover',
      driverName,
      odometerKm: Math.max(0, Number(req.body?.odometerKm || 0)),
      fuelOrBatteryPct: Math.max(0, Math.min(100, Number(req.body?.fuelOrBatteryPct ?? 100))),
      checklist,
      overallCondition,
      notes: req.body?.notes ? String(req.body.notes) : undefined,
      loggedAt: new Date().toISOString(),
    };
    store.handovers.unshift(log);
    saveStore(store);
    res.json({ ok: true, log });
  });
}
