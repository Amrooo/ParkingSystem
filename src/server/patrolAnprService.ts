import fs from 'fs';
import path from 'path';
import type { Express, Request, Response, NextFunction } from 'express';
import type {
  FieldFollowUp,
  InspectionCase,
  ParkingSpace,
  ParkingSystemConfig,
  ParkingZone,
  PaymentPermitRecord,
} from '../types/parkingHub';

export type PatrolPassDecision =
  | 'COMPLIANT'
  | 'QR_PASS_VERIFIED'
  | 'GRACE_STARTED'
  | 'GRACE_ACTIVE'
  | 'VIOLATION_CREATED'
  | 'DUPLICATE_24H_BLOCKED'
  | 'BAY_EMPTY';

export interface PatrolAnprPassRecord {
  id: string;
  patrolId: string;
  patrolName: string;
  cameraSide: 'left' | 'right' | 'front' | 'rear';
  areaId?: string;
  zoneId: string;
  spaceId: string;
  spaceType: ParkingSpace['type'];
  occupancy: 'occupied' | 'empty';
  plate: string;
  confidence: number;
  qrPayload?: string | null;
  qrMatchType?: 'slot_qr' | 'customer_pass_qr' | null;
  gps: { lat: number; lng: number; speedKmh?: number; heading?: number };
  matchedDistanceMeters?: number | null;
  decision: PatrolPassDecision;
  decisionSummary: string;
  caseId?: string | null;
  followUpId?: string | null;
  imageUrl?: string | null;
  capturedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PASSES_FILE = path.resolve(DATA_DIR, 'patrol-anpr-passes.json');
const DEFAULT_PATROL_API_KEY = (
  process.env.PATROL_API_KEY || (process.env.NODE_ENV === 'production' ? '' : 'SAAED-PATROL-CAM-2026')
).trim();

let patrolPasses: PatrolAnprPassRecord[] = [];

function loadPatrolPasses(): void {
  try {
    if (fs.existsSync(PASSES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PASSES_FILE, 'utf8'));
      if (Array.isArray(parsed)) patrolPasses = parsed.slice(0, 200);
    }
  } catch {
    patrolPasses = [];
  }
}

function savePatrolPasses(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PASSES_FILE, JSON.stringify(patrolPasses.slice(0, 200), null, 2));
  } catch {
    // non-blocking
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseSlotFromQr(qr?: string | null): { zoneId?: string; spaceId?: string } | null {
  if (!qr) return null;
  const raw = String(qr).trim();
  // Format: SAAED-BAY:PZ_A1:PU_1 or BAY:PU_1
  const mFull = raw.match(/SAAED-BAY:([A-Z0-9_-]+):([A-Z0-9_-]+)/i);
  if (mFull) return { zoneId: mFull[1], spaceId: mFull[2] };
  const mShort = raw.match(/^BAY:([A-Z0-9_-]+)$/i);
  if (mShort) return { spaceId: mShort[1] };
  return null;
}

function extractCustomerPassRef(qr?: string | null): string | null {
  if (!qr) return null;
  const raw = String(qr).trim();
  const urlMatch = raw.match(/[?&]qrTicket=([^&\s]+)/i);
  if (urlMatch) return decodeURIComponent(urlMatch[1]);
  if (/^(PRM|SES|PASS|TKT)-[A-Z0-9-]+$/i.test(raw)) return raw.toUpperCase();
  return null;
}

export function registerPatrolAnprRoutes(
  app: Express,
  deps: {
    getAuthUser: (req: Request) => { role: string; fullName: string; email: string } | null;
    zones: ParkingZone[];
    spaces: ParkingSpace[];
    cases: InspectionCase[];
    paymentsPermits: PaymentPermitRecord[];
    fieldFollowUps: FieldFollowUp[];
    getActiveConfig: () => ParkingSystemConfig;
    normalizeCanonicalPlate: (raw: string) => string;
    plateFingerprint: (raw: string) => string;
    evaluatePlateStatus: (args: {
      plate: string;
      zoneId: string;
      spaceType: ParkingSpace['type'];
      zones: ParkingZone[];
      paymentsPermits: PaymentPermitRecord[];
      activeConfig: ParkingSystemConfig;
    }) => { compliant: boolean; summary: string; fineType?: InspectionCase['violationType']; fineAed?: number };
    hasRecentDuplicateFine: (
      plate: string,
      zoneId: string,
      excludeCaseId?: string,
      violationType?: InspectionCase['violationType']
    ) => InspectionCase | undefined;
    emitPortalNotification: (p: any) => void;
    savePersistedWorkspaceState: () => void;
    broadcastState: () => void;
  }
): void {
  loadPatrolPasses();

  const authorizePatrolOrStaff = (req: Request, res: Response, next: NextFunction) => {
    const apiKey = String(req.headers['x-patrol-api-key'] || req.query.apiKey || '').trim();
    if (apiKey && apiKey === DEFAULT_PATROL_API_KEY) {
      return next();
    }
    const user = deps.getAuthUser(req);
    if (user && ['admin', 'ops', 'owner', 'inspector'].includes(user.role)) {
      return next();
    }
    return res.status(401).json({
      ok: false,
      error: 'Authentication required. Provide Bearer token or x-patrol-api-key header.',
    });
  };

  // GET /api/patrol/status — Recent pass-by captures, KPIs, and hardware integration spec
  app.get('/api/patrol/status', authorizePatrolOrStaff, (_req, res) => {
    const compliant = patrolPasses.filter((p) => p.decision === 'COMPLIANT' || p.decision === 'QR_PASS_VERIFIED').length;
    const grace = patrolPasses.filter((p) => p.decision === 'GRACE_STARTED' || p.decision === 'GRACE_ACTIVE').length;
    const violations = patrolPasses.filter((p) => p.decision === 'VIOLATION_CREATED').length;
    const empty = patrolPasses.filter((p) => p.decision === 'BAY_EMPTY').length;

    res.json({
      ok: true,
      integration: {
        ingestEndpoint: '/api/patrol/ingest-pass',
        authHeader: 'x-patrol-api-key',
        demoApiKey: DEFAULT_PATROL_API_KEY,
        supportedQrFormats: [
          'SAAED-BAY:<ZONE_ID>:<SPACE_CODE> (Slot QR Sticker)',
          'https://<HOST>/customer?qrTicket=<PASS_REF> (Customer Windshield Pass QR)',
        ],
      },
      summary: {
        totalPasses: patrolPasses.length,
        compliant,
        grace,
        violations,
        empty,
      },
      passes: patrolPasses.slice(0, 60),
    });
  });

  // POST /api/patrol/ingest-pass — Main hardware ANPR roof-cam / windshield auto-capture webhook
  app.post('/api/patrol/ingest-pass', authorizePatrolOrStaff, (req, res) => {
    const body = (req.body || {}) as Record<string, any>;
    const patrolId = String(body.patrolId || 'PATROL-01').trim();
    const patrolName = String(body.patrolName || `ANPR Patrol Unit ${patrolId}`).trim();
    const cameraSide: PatrolAnprPassRecord['cameraSide'] = ['left', 'right', 'front', 'rear'].includes(body.cameraSide)
      ? body.cameraSide
      : 'right';
    const occupancy: 'occupied' | 'empty' = body.occupancy === 'empty' ? 'empty' : 'occupied';
    const rawPlate = String(body.plate || '').trim();
    const cleanPlate = rawPlate ? deps.normalizeCanonicalPlate(rawPlate) : '';
    const confidence = Math.max(0, Math.min(100, Number(body.confidence) || 96.4));
    const qrPayload = typeof body.qrPayload === 'string' && body.qrPayload.trim() ? body.qrPayload.trim() : null;
    const imageUrl = typeof body.imageUrl === 'string' && body.imageUrl.startsWith('data:image/') ? body.imageUrl : null;
    const lat = Number.isFinite(Number(body.gps?.lat ?? body.lat)) ? Number(body.gps?.lat ?? body.lat) : 24.4945;
    const lng = Number.isFinite(Number(body.gps?.lng ?? body.lng)) ? Number(body.gps?.lng ?? body.lng) : 54.3695;
    const speedKmh = Number.isFinite(Number(body.gps?.speedKmh)) ? Number(body.gps?.speedKmh) : 14;
    const now = new Date().toISOString();

    // 1. Resolve Slot: Slot QR -> Explicit spaceId -> GPS Nearest Bay
    const qrSlot = parseSlotFromQr(qrPayload);
    const customerPassRef = extractCustomerPassRef(qrPayload);
    let matchedSpace: ParkingSpace | undefined;
    let matchedDistanceMeters: number | null = null;

    if (qrSlot?.spaceId) {
      matchedSpace = deps.spaces.find(
        (s) => s.code.toUpperCase() === qrSlot.spaceId!.toUpperCase() || s.id.toUpperCase() === qrSlot.spaceId!.toUpperCase()
      );
    }
    if (!matchedSpace && body.spaceId) {
      const target = String(body.spaceId).trim().toUpperCase();
      matchedSpace = deps.spaces.find((s) => s.code.toUpperCase() === target || s.id.toUpperCase() === target);
    }
    if (!matchedSpace && deps.spaces.length > 0) {
      const zoneFilter = body.zoneId ? String(body.zoneId) : '';
      const pool = zoneFilter ? deps.spaces.filter((s) => s.zoneId === zoneFilter) : deps.spaces;
      const candidates = pool.length > 0 ? pool : deps.spaces;
      let bestDist = Infinity;
      for (const sp of candidates) {
        const z = deps.zones.find((zn) => zn.id === sp.zoneId);
        const spLat = (sp as any).lat ?? z?.lat;
        const spLng = (sp as any).lng ?? z?.lng;
        if (typeof spLat === 'number' && typeof spLng === 'number') {
          const d = haversineMeters(lat, lng, spLat, spLng);
          if (d < bestDist) {
            bestDist = d;
            matchedSpace = sp;
          }
        }
      }
      if (Number.isFinite(bestDist)) matchedDistanceMeters = Math.round(bestDist * 10) / 10;
      if (!matchedSpace) matchedSpace = candidates[0];
    }

    const resolvedZoneId = matchedSpace?.zoneId || qrSlot?.zoneId || String(body.zoneId || deps.zones[0]?.id || 'PZ_A1');
    const resolvedSpaceId = matchedSpace?.code || matchedSpace?.id || String(body.spaceId || 'BAY-01');
    const spaceType: ParkingSpace['type'] = matchedSpace?.type || 'Standard';

    let decision: PatrolPassDecision = 'COMPLIANT';
    let decisionSummary = '';
    let caseId: string | null = null;
    let followUpId: string | null = null;

    // 2. Empty Slot Path
    if (occupancy === 'empty' || (!cleanPlate && !customerPassRef)) {
      decision = 'BAY_EMPTY';
      decisionSummary = `Slot ${resolvedSpaceId} verified empty by ${patrolId} camera pass.`;
      if (matchedSpace) {
        matchedSpace.status = 'free';
        matchedSpace.plate = null;
        matchedSpace.paymentStatus = 'na';
      }
    } else {
      // 3. Check Customer QR Pass first (if scanned)
      const matchedQrPermit = customerPassRef
        ? deps.paymentsPermits.find(
            (p) =>
              (p.referenceId?.toUpperCase() === customerPassRef.toUpperCase() ||
                (p.id && p.id.toUpperCase() === customerPassRef.toUpperCase())) &&
              p.status === 'active'
          )
        : undefined;

      if (matchedQrPermit) {
        decision = 'QR_PASS_VERIFIED';
        decisionSummary = `Windshield QR Pass (${matchedQrPermit.referenceId || matchedQrPermit.id}) verified active for ${matchedQrPermit.plate}.`;
        if (matchedSpace) {
          matchedSpace.status = 'occupied';
          matchedSpace.plate = cleanPlate || matchedQrPermit.plate;
          matchedSpace.paymentStatus = 'paid';
        }
      } else {
        // 4. Live Compliance Engine (Payment / Permit / Restricted Zone / Grace / 24h Rule)
        const evalRes = deps.evaluatePlateStatus({
          plate: cleanPlate,
          zoneId: resolvedZoneId,
          spaceType,
          zones: deps.zones,
          paymentsPermits: deps.paymentsPermits,
          activeConfig: deps.getActiveConfig(),
        });

        if (matchedSpace) {
          matchedSpace.status = 'occupied';
          matchedSpace.plate = cleanPlate;
        }

        if (evalRes.compliant) {
          decision = 'COMPLIANT';
          decisionSummary = evalRes.summary || `Valid payment/permit active for ${cleanPlate}.`;
          if (matchedSpace) matchedSpace.paymentStatus = 'paid';
        } else {
          const isZeroGrace = spaceType === 'Restricted' || spaceType === 'POD' || spaceType === 'EV';
          const dup = deps.hasRecentDuplicateFine(cleanPlate, resolvedZoneId, undefined, evalRes.fineType);

          if (dup) {
            decision = 'DUPLICATE_24H_BLOCKED';
            decisionSummary = `24h duplicate violation rule active (${dup.id} already issued for ${cleanPlate}).`;
            caseId = dup.id;
          } else {
            const fp = deps.plateFingerprint(cleanPlate);
            const openFu = deps.fieldFollowUps.find(
              (fu) => fu.status === 'open' && deps.plateFingerprint(fu.plate) === fp && fu.zoneId === resolvedZoneId
            );

            if (!isZeroGrace && !openFu) {
              // First Pass on Unpaid Standard Bay -> Auto-Start 5-Min Grace Period
              const graceMin = 5;
              const fuId = `FU-PATROL-${Date.now().toString().slice(-6)}`;
              const dueAt = new Date(Date.now() + graceMin * 60_000).toISOString();
              deps.fieldFollowUps.unshift({
                id: fuId,
                plate: cleanPlate,
                zoneId: resolvedZoneId,
                spaceId: resolvedSpaceId,
                inspector: patrolId,
                openedAt: now,
                dueAt,
                status: 'open',
                note: `Auto-started by ${patrolId} mobile ANPR pass (${speedKmh} km/h). Re-check on 2nd pass.`,
                initialPhotoUrl: imageUrl || undefined,
              });
              followUpId = fuId;
              decision = 'GRACE_STARTED';
              decisionSummary = `Unpaid on Pass 1 — 5-minute grace started (${fuId}). 2nd pass required after expiry.`;
              if (matchedSpace) matchedSpace.paymentStatus = 'grace_period';
            } else if (!isZeroGrace && openFu && new Date(openFu.dueAt).getTime() > Date.now()) {
              const remSec = Math.ceil((new Date(openFu.dueAt).getTime() - Date.now()) / 1000);
              followUpId = openFu.id;
              decision = 'GRACE_ACTIVE';
              decisionSummary = `Still within 5-minute grace period (${Math.ceil(remSec / 60)}m ${remSec % 60}s remaining).`;
              if (matchedSpace) matchedSpace.paymentStatus = 'grace_period';
            } else {
              // Zero-grace OR Pass 2 after Grace Expired -> Auto-Create Violation Case for Audit
              const vType: InspectionCase['violationType'] =
                evalRes.fineType ||
                (spaceType === 'Restricted'
                  ? 'Restricted zone'
                  : spaceType === 'POD'
                    ? 'POD misuse'
                    : spaceType === 'EV'
                      ? 'EV non-charging'
                      : 'Non-payment');
              const fineAed = evalRes.fineAed || 150;
              const newCaseId = `CASE-PAT-${Date.now().toString().slice(-6)}`;
              const newCase: InspectionCase = {
                id: newCaseId,
                plate: cleanPlate,
                rawPlate: rawPlate || cleanPlate,
                zoneId: resolvedZoneId,
                spaceId: resolvedSpaceId,
                violationType: vType,
                fineAed,
                stage: 'awaiting_review',
                graceRemainingSec: 0,
                paymentCheckSummary: evalRes.summary || 'Unpaid during Mobile ANPR Patrol pass',
                assignedRobotId: patrolId,
                decisionBy: null,
                decisionAt: null,
                returnReason: null,
                notes: isZeroGrace
                  ? `Zero-grace ${vType} detected by Mobile ANPR Patrol (${patrolId})`
                  : `2nd-pass ANPR Patrol confirmed unpaid after 5-min grace expiry (${patrolId})`,
                initialObservation: {
                  timestamp: openFu?.openedAt || now,
                  sourceType: 'Mobile Vehicle',
                  sourceId: patrolId,
                  plate: cleanPlate,
                  imageUrl: openFu?.initialPhotoUrl || imageUrl || '',
                  confidence,
                  note: `Mobile ANPR Patrol Pass 1 (${patrolId} · ${cameraSide})`,
                },
                repeatObservation: openFu
                  ? {
                      timestamp: now,
                      sourceType: 'Mobile Vehicle',
                      sourceId: patrolId,
                      plate: cleanPlate,
                      imageUrl: imageUrl || '',
                      confidence,
                      note: `Mobile ANPR Patrol Pass 2 after grace (${patrolId})`,
                    }
                  : null,
              };
              deps.cases.unshift(newCase);
              if (openFu) openFu.status = 'cited';
              if (matchedSpace) matchedSpace.paymentStatus = 'unpaid';
              caseId = newCaseId;
              decision = 'VIOLATION_CREATED';
              decisionSummary = `Violation ${newCaseId} (${vType} · AED ${fineAed}) created from Mobile ANPR Patrol pass.`;

              deps.emitPortalNotification({
                targetRoles: ['admin', 'ops'],
                category: 'citation',
                severity: 'urgent',
                title: `Patrol ANPR Violation · ${newCaseId} (${cleanPlate})`,
                titleAr: `مخالفة دورية ANPR · ${newCaseId} (${cleanPlate})`,
                message: `${patrolName} flagged ${cleanPlate} in ${resolvedZoneId}/${resolvedSpaceId} (${vType} · AED ${fineAed}).`,
                messageAr: `رصدت دورية ${patrolId} مخالفة ${vType} للمركبة ${cleanPlate} في ${resolvedSpaceId}.`,
                plate: cleanPlate,
                zoneId: resolvedZoneId,
                spaceId: resolvedSpaceId,
                entityId: newCaseId,
              });
            }
          }
        }
      }
    }

    const passRecord: PatrolAnprPassRecord = {
      id: `PASS-${Date.now().toString().slice(-6)}`,
      patrolId,
      patrolName,
      cameraSide,
      areaId: body.areaId ? String(body.areaId) : undefined,
      zoneId: resolvedZoneId,
      spaceId: resolvedSpaceId,
      spaceType,
      occupancy,
      plate: cleanPlate || (occupancy === 'empty' ? 'EMPTY SLOT' : 'UNKNOWN'),
      confidence,
      qrPayload,
      qrMatchType: qrSlot ? 'slot_qr' : customerPassRef ? 'customer_pass_qr' : null,
      gps: { lat: +lat.toFixed(6), lng: +lng.toFixed(6), speedKmh },
      matchedDistanceMeters,
      decision,
      decisionSummary,
      caseId,
      followUpId,
      imageUrl,
      capturedAt: now,
    };

    patrolPasses.unshift(passRecord);
    if (patrolPasses.length > 200) patrolPasses.length = 200;
    savePatrolPasses();
    deps.savePersistedWorkspaceState();
    deps.broadcastState();

    res.status(201).json({
      ok: true,
      pass: passRecord,
    });
  });
}
