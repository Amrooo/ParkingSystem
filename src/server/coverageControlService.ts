import fs from 'node:fs';
import path from 'node:path';
import type { Express, RequestHandler } from 'express';
import type {
  CameraUnit,
  FieldInspectorUnit,
  InspectionCase,
  ParkingSpace,
  ParkingZone,
  PatrolUnit,
  RobotUnit,
} from '../types/parkingHub';

// ---------------------------------------------------------------------------
// 100% Verified Coverage, Workforce Scheduling & Route Optimization Engine
// Strictly separates:
//  - Verified Coverage % (NEVER reports 100% while gaps/overdue/unverified/blind spots exist)
//  - Parking Compliance % (payment/permit adherence, independent of fine count)
// Persists all schedules, routes, corrective tasks, AI decisions & configs to disk.
// ---------------------------------------------------------------------------

export type ParkingEnvironmentType =
  | 'on_street_open'
  | 'off_street_controlled'
  | 'multi_storey'
  | 'special_restricted';

export type VerifiedCoverageState =
  | 'completed'
  | 'partial'
  | 'pending'
  | 'overdue'
  | 'unverified';

export interface EnvironmentPolicy {
  type: ParkingEnvironmentType;
  labelEn: string;
  labelAr: string;
  cycleMinutes: number;
  maxIntervalMinutes: number;
  primaryMethod: 'anpr_patrol' | 'gate_camera' | 'hybrid_floor' | 'targeted_inspector';
  graceMinutes: number;
  priorityMultiplier: number;
  targetCoveragePct: number;
  gateOnlyCountsAsFullCoverage: boolean; // Always false by policy!
}

export interface CoverageConfig {
  cycleMinutes: number;
  targetCoveragePct: number;
  escalationGapThresholdPct: number;
  shiftHours: number;
  maxBaysPerInspectorPerCycle: number;
  maxBaysPerPatrolPerCycle: number;
  minLowPriorityCoveragePct: number;
  environments: EnvironmentPolicy[];
  updatedAt: string;
}

export interface ScheduleShiftEntry {
  id: string;
  date: string;
  shift: 'Morning (06–14)' | 'Peak (14–22)' | 'Night (22–06)';
  sectorZoneId: string;
  sectorName: string;
  requiredInspectors: number;
  assignedInspectors: number;
  requiredPatrols: number;
  assignedPatrols: number;
  requiredRobots?: number;
  assignedRobots?: number;
  assignedRobotNames?: string[];
  enabledAssets?: Array<'inspector' | 'patrol' | 'robot'>;
  coverageScope?: 'all' | 'specific';
  sweepsPerShift?: number;
  targetSlotsCount?: number;
  shortageInspectors: number;
  shortagePatrols: number;
  riskLevel: 'ok' | 'warning' | 'critical';
  status: 'draft' | 'approved';
  assignedInspectorNames: string[];
  assignedPatrolNames?: string[];
  demandScore: number;
}

export interface OptimizedRoute {
  id: string;
  resourceId: string;
  resourceKind: 'patrol' | 'inspector' | 'robot';
  resourceName: string;
  sectorZoneIds: string[];
  stops: Array<{
    order: number;
    zoneId: string;
    zoneCode: string;
    zoneName: string;
    bayCount: number;
    priorityScore: number;
    etaMin: number;
    distanceKm: number;
    reason: string;
    completed: boolean;
  }>;
  totalDistanceKm: number;
  estimatedMinutes: number;
  plannedCompletionPct: number;
  actualCompletionPct: number;
  status: 'active' | 'approved' | 'reoptimizing';
  generatedAt: string;
}

export interface CorrectiveTask {
  id: string;
  spaceId?: string;
  bayCode?: string;
  zoneId: string;
  reason: 'missed_bay' | 'overdue_cycle' | 'camera_offline' | 'blind_spot' | 'reinspection_grace';
  priority: 'critical' | 'high' | 'medium';
  assignedResourceId: string;
  assignedResourceName: string;
  assignedResourceKind: 'inspector' | 'patrol' | 'robot';
  originalCaseId?: string;
  distanceKm: number;
  etaMinutes: number;
  status: 'open' | 'dispatched' | 'verified';
  reminderMessage?: string;
  targetSlots?: string[];
  coverageScope?: 'all' | 'specific';
  sweepIntervalMinutes?: number;
  createdAt: string;
  verifiedAt?: string;
}

export interface AiRecommendationRecord {
  id: string;
  category: 'workforce' | 'routing' | 'coverage' | 'camera' | 'reinspection';
  severity: 'critical' | 'high' | 'medium';
  titleEn: string;
  titleAr: string;
  rationaleEn: string;
  rationaleAr: string;
  expectedImpact: string;
  confidencePct: number;
  status: 'pending' | 'applied' | 'dismissed';
}

interface CoverageStore {
  config: CoverageConfig;
  schedules: ScheduleShiftEntry[];
  routes: OptimizedRoute[];
  correctiveTasks: CorrectiveTask[];
  bayLastVerified: Record<string, { at: string; method: string; by: string }>;
  dismissedRecommendations: string[];
  appliedRecommendations: string[];
}

const DATA_FILE = path.resolve(process.cwd(), 'data', 'coverage-control.json');

function defaultConfig(): CoverageConfig {
  return {
    cycleMinutes: 60,
    targetCoveragePct: 100,
    escalationGapThresholdPct: 10,
    shiftHours: 8,
    maxBaysPerInspectorPerCycle: 28,
    maxBaysPerPatrolPerCycle: 120,
    minLowPriorityCoveragePct: 100,
    environments: [
      {
        type: 'on_street_open',
        labelEn: 'On-Street & Open Parking',
        labelAr: 'مواقف الشوارع والمفتوحة',
        cycleMinutes: 60,
        maxIntervalMinutes: 90,
        primaryMethod: 'anpr_patrol',
        graceMinutes: 10,
        priorityMultiplier: 1.0,
        targetCoveragePct: 100,
        gateOnlyCountsAsFullCoverage: false,
      },
      {
        type: 'off_street_controlled',
        labelEn: 'Off-Street & Controlled Parking',
        labelAr: 'مواقف خارج الشارع ومغلقة',
        cycleMinutes: 120,
        maxIntervalMinutes: 180,
        primaryMethod: 'gate_camera',
        graceMinutes: 15,
        priorityMultiplier: 0.9,
        targetCoveragePct: 100,
        gateOnlyCountsAsFullCoverage: false,
      },
      {
        type: 'multi_storey',
        labelEn: 'Multi-Storey Parking',
        labelAr: 'مواقف متعددة الطوابق',
        cycleMinutes: 90,
        maxIntervalMinutes: 120,
        primaryMethod: 'hybrid_floor',
        graceMinutes: 10,
        priorityMultiplier: 1.15,
        targetCoveragePct: 100,
        gateOnlyCountsAsFullCoverage: false,
      },
      {
        type: 'special_restricted',
        labelEn: 'Special & Restricted (POD / Emergency / Reserved)',
        labelAr: 'مواقف خاصة ومحظورة (أصحاب الهمم / الطوارئ)',
        cycleMinutes: 30,
        maxIntervalMinutes: 45,
        primaryMethod: 'targeted_inspector',
        graceMinutes: 0,
        priorityMultiplier: 1.6,
        targetCoveragePct: 100,
        gateOnlyCountsAsFullCoverage: false,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function defaultStore(): CoverageStore {
  return {
    config: defaultConfig(),
    schedules: [],
    routes: [],
    correctiveTasks: [],
    bayLastVerified: {},
    dismissedRecommendations: [],
    appliedRecommendations: [],
  };
}

function loadStore(): CoverageStore {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return {
        ...defaultStore(),
        ...parsed,
        config: { ...defaultConfig(), ...(parsed.config || {}) },
      };
    }
  } catch {
    // fallback safely
  }
  return defaultStore();
}

function saveStore(store: CoverageStore): void {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore transient IO error
  }
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function zoneEnvironment(z: ParkingZone): ParkingEnvironmentType {
  if (z.parkingMode === 'closed') return 'off_street_controlled';
  if (/mall|tower|garage|storey|building|battuta/i.test(z.name)) return 'multi_storey';
  return 'on_street_open';
}

export interface CoverageControlDeps {
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  cases: InspectionCase[];
  robots: RobotUnit[];
  cameras: CameraUnit[];
  fieldInspectors: FieldInspectorUnit[];
  patrolUnits: PatrolUnit[];
  requireRoles: (...roles: any[]) => RequestHandler;
  onDispatchInspectorTask?: (payload: {
    taskId: string;
    inspectorId: string;
    inspectorName: string;
    zoneId: string;
    shiftLabel: string;
    targetSlots: string[];
    sweepIntervalMinutes: number;
    priority: 'critical' | 'high' | 'medium';
    reminderMessage: string;
  }) => void;
}

export function registerCoverageControlRoutes(app: Express, deps: CoverageControlDeps): void {
  const store = loadStore();

  // Compute strict bay-level 5-state verified coverage (NEVER fakes 100%)
  const computeCoverageSnapshot = () => {
    const nowMs = Date.now();
    const cycleMs = store.config.cycleMinutes * 60_000;
    const offlineCameraZones = new Set(
      deps.cameras.filter((c) => c.status !== 'online').map((c) => c.zoneId)
    );

    const states: Record<VerifiedCoverageState, number> = {
      completed: 0,
      partial: 0,
      pending: 0,
      overdue: 0,
      unverified: 0,
    };

    const bayDetails = deps.spaces.map((sp) => {
      const verified = store.bayLastVerified[sp.id];
      const obsTime = verified?.at || sp.lastObservedAt;
      const ageMs = obsTime ? Math.max(0, nowMs - new Date(obsTime).getTime()) : Number.POSITIVE_INFINITY;
      const isSpecial = sp.type === 'POD' || (sp.type as string) === 'Restricted';
      const effectiveCycleMs = isSpecial ? Math.min(cycleMs, 30 * 60_000) : cycleMs;
      const cameraDown = offlineCameraZones.has(sp.zoneId);

      let state: VerifiedCoverageState = 'unverified';
      if (cameraDown && !verified) {
        state = 'unverified';
      } else if (verified && ageMs <= effectiveCycleMs) {
        state = 'completed';
      } else if (obsTime && ageMs <= effectiveCycleMs * 0.8) {
        state = 'partial'; // observed by pass/sensor, awaiting location/evidence confirmation
      } else if (obsTime && ageMs <= effectiveCycleMs * 1.4) {
        state = 'pending';
      } else if (obsTime && ageMs > effectiveCycleMs * 1.4 && Number.isFinite(ageMs)) {
        state = 'overdue';
      } else {
        state = 'unverified';
      }

      states[state] += 1;
      return {
        spaceId: sp.id,
        code: sp.code,
        zoneId: sp.zoneId,
        type: sp.type,
        status: sp.status,
        paymentStatus: sp.paymentStatus,
        coverageState: state,
        ageMinutes: Number.isFinite(ageMs) ? Math.round(ageMs / 60_000) : null,
        lastVerifiedBy: verified?.by || null,
        lastVerifiedMethod: verified?.method || null,
        cameraBlindSpot: cameraDown,
      };
    });

    const totalUnits = Math.max(1, deps.spaces.length);
    const gapsCount = states.overdue + states.unverified + states.pending + states.partial;
    // STRICT HONESTY RULE: never report 100% if any gap/unverified/blind-spot exists
    const rawVerifiedPct = (states.completed / totalUnits) * 100;
    const verifiedCoveragePct =
      gapsCount > 0 ? Math.min(99.9, Number(rawVerifiedPct.toFixed(1))) : 100;

    // Separate Compliance KPI (payment/permit adherence)
    const occupiedBays = deps.spaces.filter((s) => s.status !== 'free' && (s.type as string) !== 'Restricted');
    const compliantBays = occupiedBays.filter(
      (s) => s.paymentStatus === 'paid' || s.paymentStatus === 'permit' || s.paymentStatus === 'grace_period'
    );
    const compliancePct =
      occupiedBays.length > 0 ? Math.round((compliantBays.length / occupiedBays.length) * 100) : 100;

    const perZone = deps.zones.map((z) => {
      const zb = bayDetails.filter((b) => b.zoneId === z.id);
      const zTotal = Math.max(1, zb.length);
      const zComp = zb.filter((b) => b.coverageState === 'completed').length;
      const zOverdue = zb.filter((b) => b.coverageState === 'overdue').length;
      const zUnver = zb.filter((b) => b.coverageState === 'unverified').length;
      const zPartial = zb.filter((b) => b.coverageState === 'partial').length;
      const zGaps = zTotal - zComp;
      const zOcc = deps.spaces.filter((s) => s.zoneId === z.id && s.status !== 'free');
      const zPaid = zOcc.filter((s) => s.paymentStatus === 'paid' || s.paymentStatus === 'permit' || s.paymentStatus === 'grace_period');
      const zCameras = deps.cameras.filter((c) => c.zoneId === z.id);
      const onlineCams = zCameras.filter((c) => c.status === 'online').length;
      const env = zoneEnvironment(z);

      return {
        zoneId: z.id,
        code: z.code || z.id,
        name: z.name,
        environment: env,
        parkingMode: z.parkingMode || 'open',
        totalBays: zb.length,
        completed: zComp,
        partial: zPartial,
        pending: zb.filter((b) => b.coverageState === 'pending').length,
        overdue: zOverdue,
        unverified: zUnver,
        verifiedCoveragePct:
          zb.length === 0 ? 0 : zGaps > 0 ? Math.min(99.9, Number(((zComp / zTotal) * 100).toFixed(1))) : 100,
        compliancePct: zOcc.length > 0 ? Math.round((zPaid.length / zOcc.length) * 100) : 100,
        camerasOnline: onlineCams,
        camerasTotal: zCameras.length,
        hasBlindSpot: offlineCameraZones.has(z.id) || zUnver > 0,
      };
    });

    // Cycle deadline forecast
    const activeInspectors = deps.fieldInspectors.filter((i) => i.status !== 'off_duty').length;
    const activePatrols = deps.patrolUnits.filter((p) => p.status !== 'offline' && p.status !== 'maintenance').length;
    const capacityPerCycle =
      activeInspectors * store.config.maxBaysPerInspectorPerCycle +
      activePatrols * store.config.maxBaysPerPatrolPerCycle;
    const willMeetCycleTarget = capacityPerCycle >= gapsCount;

    // Multi-storey digital hierarchy
    const hierarchy = deps.zones.map((z) => {
      const zSpaces = bayDetails.filter((b) => b.zoneId === z.id);
      const isMulti = zoneEnvironment(z) === 'multi_storey';
      const floorNames = isMulti ? ['B1', 'G', 'L1'] : ['Ground'];
      const floors = floorNames.map((fl, idx) => {
        const floorBays = zSpaces.filter((_, bi) => bi % floorNames.length === idx);
        const fComp = floorBays.filter((b) => b.coverageState === 'completed').length;
        return {
          floorId: `${z.id}-${fl}`,
          name: fl,
          totalBays: floorBays.length,
          completed: fComp,
          gaps: floorBays.length - fComp,
          coveragePct: floorBays.length > 0 ? Math.round((fComp / floorBays.length) * 100) : 0,
          internalVerified: fComp === floorBays.length && floorBays.length > 0,
          gateOnlyWarning: z.parkingMode === 'closed' || isMulti,
        };
      });
      return {
        facilityId: z.id,
        facilityName: z.name,
        code: z.code || z.id,
        environment: zoneEnvironment(z),
        floors,
      };
    });

    // Explainable AI Recommendations
    const rawRecs: AiRecommendationRecord[] = [];
    if (states.overdue + states.unverified > 0) {
      rawRecs.push({
        id: 'REC-GAPS-CYCLE',
        category: 'coverage',
        severity: 'critical',
        titleEn: `Close ${states.overdue + states.unverified} Overdue/Unverified Bays`,
        titleAr: `معالجة ${states.overdue + states.unverified} موقف متأخر أو غير موثق`,
        rationaleEn: `Verified coverage is ${verifiedCoveragePct}% (below 100% target). Gate passes alone do not count as verified internal coverage.`,
        rationaleAr: `التغطية الموثقة حالياً ${verifiedCoveragePct}% (أقل من المستهدف 100%). مرور البوابة وحده لا يُحتسب كتغطية داخلية موثقة.`,
        expectedImpact: `+${Math.min(100 - verifiedCoveragePct, 35).toFixed(1)}% verified coverage`,
        confidencePct: 94,
        status: 'pending',
      });
    }
    if (!willMeetCycleTarget) {
      rawRecs.push({
        id: 'REC-WORKFORCE-SHORTAGE',
        category: 'workforce',
        severity: 'high',
        titleEn: 'Add 1 Relief Patrol / Inspector Before Peak',
        titleAr: 'إضافة دورية / مفتش إسناد قبل الذروة',
        rationaleEn: `Current capacity (${capacityPerCycle} bays/cycle) is below pending coverage workload (${gapsCount} bays).`,
        rationaleAr: `الطاقة الاستيعابية الحالية (${capacityPerCycle} موقف/دورة) أقل من المطلوب (${gapsCount} موقف).`,
        expectedImpact: 'Eliminates cycle-end coverage gap',
        confidencePct: 91,
        status: 'pending',
      });
    }
    if (offlineCameraZones.size > 0) {
      rawRecs.push({
        id: 'REC-CAM-BLINDSPOT',
        category: 'camera',
        severity: 'high',
        titleEn: `Dispatch Inspector to ${offlineCameraZones.size} Camera Blind-Spot Zone(s)`,
        titleAr: `إرسال مفتش إلى ${offlineCameraZones.size} منطقة بها انقطاع كاميرات`,
        rationaleEn: `Offline cameras detected in ${Array.from(offlineCameraZones).join(', ')}. Automated field tasks prevent silent coverage loss.`,
        rationaleAr: `تم رصد كاميرات متوقفة في ${Array.from(offlineCameraZones).join(', ')}. الإسناد الميداني يمنع فجوات التغطية.`,
        expectedImpact: 'Restores monitoring continuity',
        confidencePct: 96,
        status: 'pending',
      });
    }
    const graceCases = deps.cases.filter((c) => c.stage === 'system_recheck_5m' || c.stage === 'robot_reinspect_10m').length;
    if (graceCases > 0) {
      rawRecs.push({
        id: 'REC-REINSPECT-QUEUE',
        category: 'reinspection',
        severity: 'medium',
        titleEn: `Route ${graceCases} Pending Reinspection(s) into Active Sweep`,
        titleAr: `دمج ${graceCases} مهمة إعادة فحص في المسار النشط`,
        rationaleEn: `Vehicles exiting grace period can be verified by any authorized inspector/robot without losing original evidence.`,
        rationaleAr: `يمكن التحقق من المركبات بعد انتهاء المهلة عبر أي مفتش أو روبوت معتمد دون فقدان سجل الرصد الأصلي.`,
        expectedImpact: 'Cuts response time ~22%',
        confidencePct: 89,
        status: 'pending',
      });
    }

    const recommendations = rawRecs.map((r) => ({
      ...r,
      status: store.appliedRecommendations.includes(r.id)
        ? 'applied'
        : store.dismissedRecommendations.includes(r.id)
          ? 'dismissed'
          : 'pending',
    }));

    return {
      generatedAt: new Date().toISOString(),
      kpis: {
        verifiedCoveragePct,
        targetCoveragePct: store.config.targetCoveragePct,
        compliancePct,
        totalBays: deps.spaces.length,
        states,
        gapsCount,
        capacityPerCycle,
        willMeetCycleTarget,
        activeInspectors,
        totalInspectors: deps.fieldInspectors.length,
        activePatrols,
        totalPatrols: deps.patrolUnits.length,
        camerasOnline: deps.cameras.filter((c) => c.status === 'online').length,
        camerasTotal: deps.cameras.length,
        openCorrectiveTasks: store.correctiveTasks.filter((t) => t.status !== 'verified').length,
        workforceUtilizationPct: Math.min(100, Math.round((gapsCount / Math.max(1, capacityPerCycle)) * 100)),
        gracePendingReinspections: graceCases,
      },
      perZone,
      bayDetails: bayDetails.slice(0, 120),
      hierarchy,
      recommendations,
    };
  };

  // --- GENERATE WORKFORCE SCHEDULE (DAILY / WEEKLY / MONTHLY) ---
  const generateSchedules = (horizon: 'daily' | 'weekly' | 'monthly', opts?: {
    daysOffPerWeek?: number;
    surveyMinutesPerBay?: number;
    sweepIntervalMinutes?: number;
    autoAlertTasks?: boolean;
    assetTypes?: Array<'inspector' | 'patrol' | 'robot'>;
    coverageScope?: 'all' | 'specific';
    targetZoneIds?: string[];
  }) => {
    const days = horizon === 'daily' ? 1 : horizon === 'weekly' ? 7 : 14;
    const daysOffPerWeek = Math.max(0, Math.min(3, Number(opts?.daysOffPerWeek ?? 2)));
    const surveyMinPerBay = Math.max(0.5, Number(opts?.surveyMinutesPerBay ?? 1.5));
    const sweepIntervalMin = Math.max(10, Number(opts?.sweepIntervalMinutes ?? 15));
    const autoAlertTasks = Boolean(opts?.autoAlertTasks);
    const enabledAssets: Array<'inspector' | 'patrol' | 'robot'> =
      Array.isArray(opts?.assetTypes) && opts!.assetTypes!.length > 0
        ? (opts!.assetTypes!.filter((a) => a === 'inspector' || a === 'patrol' || a === 'robot') as Array<'inspector' | 'patrol' | 'robot'>)
        : ['inspector', 'patrol', 'robot'];
    const useInspector = enabledAssets.includes('inspector');
    const usePatrol = enabledAssets.includes('patrol');
    const useRobot = enabledAssets.includes('robot');
    const coverageScope: 'all' | 'specific' =
      opts?.coverageScope === 'specific' && Array.isArray(opts?.targetZoneIds) && opts!.targetZoneIds!.length > 0
        ? 'specific'
        : 'all';
    const targetZones =
      coverageScope === 'specific'
        ? deps.zones.filter((z) => opts!.targetZoneIds!.includes(z.id))
        : deps.zones;
    const zonesToPlan = targetZones.length > 0 ? targetZones : deps.zones;

    const shifts: ScheduleShiftEntry['shift'][] = ['Morning (06–14)', 'Peak (14–22)', 'Night (22–06)'];
    const allInsp = deps.fieldInspectors.filter((i) => i.status !== 'off_duty');
    const allPat = deps.patrolUnits.filter((p) => p.status !== 'offline' && p.status !== 'maintenance');
    const allRob = deps.robots.filter((r) => r.status !== 'charging' && r.status !== 'offline');

    // Deterministic staggered 2 days off per week per inspector & patrol so coverage stays balanced
    const isOffDay = (resourceIdx: number, dayOfWeek: number): boolean => {
      for (let k = 0; k < daysOffPerWeek; k++) {
        if ((resourceIdx * 2 + k) % 7 === dayOfWeek) return true;
      }
      return false;
    };

    const generated: ScheduleShiftEntry[] = [];
    const createdAlerts: CorrectiveTask[] = [];
    const baseInspPool = allInsp.length > 0 ? allInsp : deps.fieldInspectors;
    const basePatPool = allPat.length > 0 ? allPat : deps.patrolUnits;
    const baseRobPool = allRob.length > 0 ? allRob : deps.robots;
    const sweepsPerShift = Math.max(1, Math.round((8 * 60) / sweepIntervalMin));

    for (let d = 0; d < days; d++) {
      const dt = new Date(Date.now() + d * 24 * 60 * 60_000);
      const ymd = dt.toISOString().slice(0, 10);
      const dow = dt.getDay();
      const isWeekend = dow === 0 || dow === 6;

      // Filter resources NOT on their 2 weekly days off
      const availInspToday = baseInspPool.filter((_, idx) => !isOffDay(idx, dow));
      const availPatToday = basePatPool.filter((_, idx) => !isOffDay(idx + 3, dow));

      zonesToPlan.forEach((z) => {
        const zoneSpaces = deps.spaces.filter((s) => s.zoneId === z.id);
        const bayCount = Math.max(1, zoneSpaces.length);
        const slotCodes = zoneSpaces.map((s) => s.code || s.id).slice(0, 30);
        const sweepsPerHour = 60 / sweepIntervalMin;
        const surveyMinutesPerShift =
          z.parkingMode === 'closed'
            ? 8 * sweepsPerHour * 2 // gate check only
            : Math.round(bayCount * surveyMinPerBay * Math.min(4, sweepsPerHour * 0.5));

        shifts.forEach((sh, shIdx) => {
          const isPeak = sh === 'Peak (14–22)';
          const demandMult = (isPeak ? 1.35 : sh === 'Morning (06–14)' ? 1.0 : 0.65) * (isWeekend ? 0.85 : 1.0);
          const demandScore = Math.round(surveyMinutesPerShift * demandMult);
          const requiredInspectors = useInspector ? Math.max(1, Math.ceil((bayCount * demandMult) / store.config.maxBaysPerInspectorPerCycle)) : 0;
          const requiredPatrols = usePatrol && z.parkingMode !== 'closed' ? Math.max(1, Math.ceil((bayCount * demandMult) / store.config.maxBaysPerPatrolPerCycle)) : 0;
          const requiredRobots = useRobot && z.parkingMode !== 'closed' ? Math.max(1, Math.ceil(bayCount / 20)) : 0;

          // Rank available inspectors by Haversine distance to zone + shift balance
          const rankedInsp = useInspector
            ? [...availInspToday].sort((a, b) => {
                const da = a.zoneId === z.id ? 0 : haversineKm(a.lat || z.lat || 24.49, a.lng || z.lng || 54.37, z.lat || 24.49, z.lng || 54.37);
                const db = b.zoneId === z.id ? 0 : haversineKm(b.lat || z.lat || 24.49, b.lng || z.lng || 54.37, z.lat || 24.49, z.lng || 54.37);
                return da - db;
              })
            : [];
          // Rotate slice by shift index so same person isn't stuck on all 3 shifts
          const shiftInsp = useInspector
            ? rankedInsp.filter((_, idx) => (idx + shIdx) % 3 === 0 || rankedInsp.length <= 2).slice(0, requiredInspectors)
            : [];
          const assignedInspectors = shiftInsp.length;

          const rankedPat = usePatrol
            ? [...availPatToday].sort((a, b) => (a.zoneId === z.id ? -1 : b.zoneId === z.id ? 1 : 0))
            : [];
          const shiftPat = usePatrol ? rankedPat.slice(0, requiredPatrols) : [];
          const assignedPatrols = shiftPat.length;

          const rankedRob = useRobot
            ? [...baseRobPool].sort((a, b) => (a.zoneId === z.id ? -1 : b.zoneId === z.id ? 1 : 0))
            : [];
          const shiftRob = useRobot ? rankedRob.slice(0, requiredRobots) : [];
          const assignedRobots = shiftRob.length;

          const shortageInspectors = useInspector ? Math.max(0, requiredInspectors - assignedInspectors) : 0;
          const shortagePatrols = usePatrol ? Math.max(0, requiredPatrols - assignedPatrols) : 0;

          generated.push({
            id: `SCH-${ymd}-${z.id}-${sh.slice(0, 1)}`,
            date: ymd,
            shift: sh,
            sectorZoneId: z.id,
            sectorName: `${z.code || z.id} — ${z.name}`,
            requiredInspectors,
            assignedInspectors,
            requiredPatrols,
            assignedPatrols,
            requiredRobots,
            assignedRobots,
            assignedRobotNames: shiftRob.map((r) => r.name || r.id),
            enabledAssets,
            coverageScope,
            sweepsPerShift,
            targetSlotsCount: bayCount,
            shortageInspectors,
            shortagePatrols,
            riskLevel: shortageInspectors > 0 || shortagePatrols > 0 ? (isPeak ? 'critical' : 'warning') : 'ok',
            status: autoAlertTasks ? 'approved' : 'draft',
            assignedInspectorNames: shiftInsp.map((i) => i.name),
            assignedPatrolNames: shiftPat.map((p) => p.name || p.id),
            demandScore,
          });

          // Auto-alert scheduled slot-scanning reminder tasks for Day 0 (today) across Inspector / Patrol / Robot
          if (autoAlertTasks && d === 0) {
            const slotPreview = slotCodes.length > 0 ? slotCodes.slice(0, 6).join(', ') + (slotCodes.length > 6 ? ` (+${slotCodes.length - 6})` : '') : `${bayCount} bays`;
            if (useInspector && shiftInsp[0]) {
              const dist = shiftInsp[0].zoneId === z.id ? 0.2 : Number(haversineKm(shiftInsp[0].lat || z.lat || 24.49, shiftInsp[0].lng || z.lng || 54.37, z.lat || 24.49, z.lng || 54.37).toFixed(2));
              const taskId = `AUTO-I-${z.id}-${shIdx}-${Date.now().toString().slice(-4)}`;
              const reminderMsg = `Reminder: Start slot-by-slot scan in ${z.code || z.id} (${bayCount} slots · every ${sweepIntervalMin}m): ${slotPreview}`;
              createdAlerts.push({
                id: taskId,
                zoneId: z.id,
                reason: 'overdue_cycle',
                priority: isPeak ? 'critical' : 'high',
                assignedResourceId: shiftInsp[0].id,
                assignedResourceName: `${shiftInsp[0].name} · ${sh}`,
                assignedResourceKind: 'inspector',
                distanceKm: Math.min(25, dist),
                etaMinutes: Math.min(45, Math.max(2, Math.round(dist * 4))),
                status: 'dispatched',
                reminderMessage: reminderMsg,
                targetSlots: slotCodes,
                coverageScope,
                sweepIntervalMinutes: sweepIntervalMin,
                createdAt: new Date().toISOString(),
              });
              deps.onDispatchInspectorTask?.({
                taskId,
                inspectorId: shiftInsp[0].id,
                inspectorName: shiftInsp[0].name,
                zoneId: z.id,
                shiftLabel: sh,
                targetSlots: slotCodes,
                sweepIntervalMinutes: sweepIntervalMin,
                priority: isPeak ? 'critical' : 'high',
                reminderMessage: reminderMsg,
              });
            }
            if (usePatrol && shiftPat[0] && requiredPatrols > 0) {
              createdAlerts.push({
                id: `AUTO-P-${z.id}-${shIdx}-${Date.now().toString().slice(-4)}`,
                zoneId: z.id,
                reason: 'missed_bay',
                priority: isPeak ? 'high' : 'medium',
                assignedResourceId: shiftPat[0].id,
                assignedResourceName: `${shiftPat[0].name} · ${sh}`,
                assignedResourceKind: 'patrol',
                distanceKm: shiftPat[0].zoneId === z.id ? 0.3 : 1.5,
                etaMinutes: 5,
                status: 'dispatched',
                reminderMessage: `ANPR Patrol sweep assigned for ${z.code || z.id} (${sweepsPerShift} sweeps/shift · every ${sweepIntervalMin}m).`,
                targetSlots: slotCodes,
                coverageScope,
                sweepIntervalMinutes: sweepIntervalMin,
                createdAt: new Date().toISOString(),
              });
            }
            if (useRobot && shiftRob[0] && requiredRobots > 0) {
              createdAlerts.push({
                id: `AUTO-R-${z.id}-${shIdx}-${Date.now().toString().slice(-4)}`,
                zoneId: z.id,
                reason: 'missed_bay',
                priority: isPeak ? 'high' : 'medium',
                assignedResourceId: shiftRob[0].id,
                assignedResourceName: `${shiftRob[0].name || shiftRob[0].id} · ${sh}`,
                assignedResourceKind: 'robot',
                distanceKm: shiftRob[0].zoneId === z.id ? 0.1 : 0.8,
                etaMinutes: 3,
                status: 'dispatched',
                reminderMessage: `Autonomous robot patrol queued for ${z.code || z.id} (${bayCount} slots · every ${sweepIntervalMin}m).`,
                targetSlots: slotCodes,
                coverageScope,
                sweepIntervalMinutes: sweepIntervalMin,
                createdAt: new Date().toISOString(),
              });
            }
          }
        });
      });
    }

    store.schedules = generated;
    if (createdAlerts.length > 0) {
      store.correctiveTasks = [...createdAlerts, ...store.correctiveTasks].slice(0, 120);
    }
    saveStore(store);
    return generated;
  };

  // --- GENERATE OPTIMIZED INSPECTION ROUTES (NEAREST-NEIGHBOR + PRIORITY) ---
  const generateRoutes = () => {
    const activePatrols = deps.patrolUnits.filter((p) => p.status !== 'offline' && p.status !== 'maintenance');
    const activeRobots = deps.robots.filter((r) => r.status !== 'charging' && r.status !== 'offline');
    const resources: Array<{ id: string; kind: 'patrol' | 'inspector' | 'robot'; name: string }> = [
      ...activePatrols.map((p) => ({ id: p.id, kind: 'patrol' as const, name: p.name })),
      ...activeRobots.slice(0, 3).map((r) => ({ id: r.id, kind: 'robot' as const, name: r.name || r.id })),
      ...deps.fieldInspectors.filter((i) => i.status !== 'off_duty').slice(0, 2).map((i) => ({ id: i.id, kind: 'inspector' as const, name: i.name })),
    ];
    if (resources.length === 0) {
      resources.push({ id: 'PATROL-AUH-01', kind: 'patrol', name: 'ANPR Patrol 01' });
    }

    const snapshot = computeCoverageSnapshot();
    const sortedZones = [...deps.zones].sort((a, b) => {
      const ma = snapshot.perZone.find((x) => x.zoneId === a.id);
      const mb = snapshot.perZone.find((x) => x.zoneId === b.id);
      return (mb?.overdue || 0) + (mb?.unverified || 0) - ((ma?.overdue || 0) + (ma?.unverified || 0));
    });

    const built: OptimizedRoute[] = resources.map((res, rIdx) => {
      const assigned = sortedZones.filter((_, zi) => zi % resources.length === rIdx);
      const pool = assigned.length ? assigned : sortedZones.slice(0, 1);
      let prevLat = pool[0]?.lat ?? 24.4945;
      let prevLng = pool[0]?.lng ?? 54.3695;
      let totalDist = 0;

      const stops = pool.map((z, sIdx) => {
        const zLat = z.lat ?? prevLat;
        const zLng = z.lng ?? prevLng;
        const dist = sIdx === 0 ? 0.3 : Number(Math.max(0.4, haversineKm(prevLat, prevLng, zLat, zLng)).toFixed(2));
        prevLat = zLat;
        prevLng = zLng;
        totalDist += dist;
        const zm = snapshot.perZone.find((x) => x.zoneId === z.id);
        const gapSum = (zm?.overdue || 0) + (zm?.unverified || 0);
        return {
          order: sIdx + 1,
          zoneId: z.id,
          zoneCode: z.code || z.id,
          zoneName: z.name,
          bayCount: zm?.totalBays || 0,
          priorityScore: Math.min(100, 40 + gapSum * 4 + (zm?.hasBlindSpot ? 20 : 0)),
          etaMin: Math.max(4, Math.round(dist * 3.5 + 3)),
          distanceKm: dist,
          reason: gapSum > 0 ? `${gapSum} coverage gap(s)` : 'Mandatory minimum sweep',
          completed: (zm?.verifiedCoveragePct || 0) >= 100,
        };
      });

      const compCount = stops.filter((s) => s.completed).length;
      return {
        id: `RT-${res.id}`,
        resourceId: res.id,
        resourceKind: res.kind,
        resourceName: res.name,
        sectorZoneIds: stops.map((s) => s.zoneId),
        stops,
        totalDistanceKm: Number(totalDist.toFixed(2)),
        estimatedMinutes: stops.reduce((s, x) => s + x.etaMin, 0),
        plannedCompletionPct: 100,
        actualCompletionPct: stops.length ? Math.round((compCount / stops.length) * 100) : 0,
        status: 'active',
        generatedAt: new Date().toISOString(),
      };
    });

    store.routes = built;
    saveStore(store);
    return built;
  };

  // --- API ENDPOINTS ---
  app.get('/api/hub/coverage/overview', deps.requireRoles('admin', 'ops'), (_req, res) => {
    const snap = computeCoverageSnapshot();
    if (store.schedules.length === 0) generateSchedules('daily');
    if (store.routes.length === 0) generateRoutes();
    res.json({
      ok: true,
      ...snap,
      zones: deps.zones.map((z) => ({
        zoneId: z.id,
        zoneCode: z.code || z.id,
        zoneName: z.name,
        areaId: z.areaId || 'PA-01',
        areaName: z.areaName || z.name,
      })),
      config: store.config,
      schedules: store.schedules.slice(0, 84),
      routes: store.routes,
      correctiveTasks: store.correctiveTasks.slice(0, 60),
      resources: {
        inspectors: deps.fieldInspectors.map((i) => ({ id: i.id, name: i.name, nameAr: (i as any).nameAr, zoneId: i.zoneId, status: i.status })),
        patrols: deps.patrolUnits.map((p) => ({ id: p.id, name: p.name, zoneId: p.zoneId, status: p.status })),
        robots: deps.robots.map((r) => ({ id: r.id, name: r.name || r.id, zoneId: r.zoneId, status: r.status })),
      },
      areas: Array.from(
        new Map(
          deps.zones.map((z) => [
            z.areaId || 'PA-01',
            { id: z.areaId || 'PA-01', name: z.areaName || z.name || z.areaId || 'Main Parking Area' },
          ])
        ).values()
      ),
    });
  });

  // Manual Admin Override for any auto-suggested shift (change Inspector / Patrol / Robot / Approve)
  app.patch('/api/hub/coverage/schedules/:id', deps.requireRoles('admin', 'ops'), (req, res) => {
    const sch = store.schedules.find((s) => s.id === req.params.id);
    if (!sch) return res.status(404).json({ ok: false, error: 'Schedule shift not found' });
    const body = req.body || {};
    if (Array.isArray(body.assignedInspectorNames)) {
      sch.assignedInspectorNames = body.assignedInspectorNames.map(String).filter(Boolean);
      sch.assignedInspectors = sch.assignedInspectorNames.length;
      sch.shortageInspectors = Math.max(0, sch.requiredInspectors - sch.assignedInspectors);
    }
    if (Array.isArray(body.assignedPatrolNames)) {
      const nextPatrols = body.assignedPatrolNames.map(String).filter(Boolean);
      sch.assignedPatrolNames = nextPatrols;
      sch.assignedPatrols = nextPatrols.length;
      sch.shortagePatrols = Math.max(0, sch.requiredPatrols - sch.assignedPatrols);
    }
    if (Array.isArray(body.assignedRobotNames)) {
      const nextRobots = body.assignedRobotNames.map(String).filter(Boolean);
      sch.assignedRobotNames = nextRobots;
      sch.assignedRobots = nextRobots.length;
    }
    if (body.status === 'approved' || body.status === 'draft') {
      sch.status = body.status;
    }
    sch.riskLevel = sch.shortageInspectors > 0 || sch.shortagePatrols > 0 ? 'warning' : 'ok';
    saveStore(store);

    // Push updated shift assignment live to the newly assigned inspector's portal
    if (sch.assignedInspectorNames?.[0]) {
      const targetInsp = deps.fieldInspectors.find((i) => i.name === sch.assignedInspectorNames[0]);
      if (targetInsp) {
        const zoneSpaces = deps.spaces.filter((s) => s.zoneId === sch.sectorZoneId);
        const slotCodes = zoneSpaces.map((s) => s.code || s.id).slice(0, 30);
        const z = deps.zones.find((zn) => zn.id === sch.sectorZoneId);
        deps.onDispatchInspectorTask?.({
          taskId: `PATROL-OVR-${sch.id}-${Date.now().toString().slice(-4)}`,
          inspectorId: targetInsp.id,
          inspectorName: targetInsp.name,
          zoneId: sch.sectorZoneId,
          shiftLabel: sch.shift,
          targetSlots: slotCodes,
          sweepIntervalMinutes: store.config.cycleMinutes || 15,
          priority: sch.riskLevel === 'warning' ? 'high' : 'medium',
          reminderMessage: `Scheduled Patrol Assigned (${sch.shift}) in ${z?.code || sch.sectorZoneId} (${slotCodes.length} slots): ${slotCodes.slice(0, 6).join(', ')}${slotCodes.length > 6 ? ` (+${slotCodes.length - 6})` : ''}`,
        });
      }
    }
    res.json({ ok: true, schedule: sch });
  });

  // Cancel / remove a scheduled shift assignment
  app.delete('/api/hub/coverage/schedules/:id', deps.requireRoles('admin', 'ops'), (req, res) => {
    const idx = store.schedules.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Schedule shift not found' });
    const [removed] = store.schedules.splice(idx, 1);
    store.correctiveTasks = store.correctiveTasks.filter(
      (t) => !(t.zoneId === removed.sectorZoneId && t.id.startsWith('AUTO-'))
    );
    saveStore(store);
    res.json({ ok: true, removedId: removed.id });
  });

  app.post('/api/hub/coverage/schedules/generate', deps.requireRoles('admin', 'ops'), (req, res) => {
    const horizon = (req.body?.horizon === 'weekly' || req.body?.horizon === 'monthly' ? req.body.horizon : 'weekly') as
      | 'daily'
      | 'weekly'
      | 'monthly';
    const schedules = generateSchedules(horizon, {
      daysOffPerWeek: req.body?.daysOffPerWeek,
      surveyMinutesPerBay: req.body?.surveyMinutesPerBay,
      sweepIntervalMinutes: req.body?.sweepIntervalMinutes,
      autoAlertTasks: req.body?.autoAlertTasks,
      assetTypes: req.body?.assetTypes,
      coverageScope: req.body?.coverageScope,
      targetZoneIds: req.body?.targetZoneIds,
    });
    res.json({
      ok: true,
      horizon,
      count: schedules.length,
      autoAlerted: Boolean(req.body?.autoAlertTasks),
      schedules: schedules.slice(0, 84),
      correctiveTasks: store.correctiveTasks.slice(0, 60),
    });
  });

  app.post('/api/hub/coverage/schedules/approve-all', deps.requireRoles('admin', 'ops'), (_req, res) => {
    const todayYmd = new Date().toISOString().slice(0, 10);
    let dispatchedCount = 0;
    store.schedules = store.schedules.map((s) => {
      if (s.date === todayYmd && s.assignedInspectorNames?.[0]) {
        const targetInsp = deps.fieldInspectors.find((i) => i.name === s.assignedInspectorNames[0]);
        if (targetInsp) {
          const zoneSpaces = deps.spaces.filter((sp) => sp.zoneId === s.sectorZoneId);
          const slotCodes = zoneSpaces.map((sp) => sp.code || sp.id).slice(0, 30);
          const z = deps.zones.find((zn) => zn.id === s.sectorZoneId);
          deps.onDispatchInspectorTask?.({
            taskId: `PATROL-APPR-${s.id}-${Date.now().toString().slice(-4)}`,
            inspectorId: targetInsp.id,
            inspectorName: targetInsp.name,
            zoneId: s.sectorZoneId,
            shiftLabel: s.shift,
            targetSlots: slotCodes,
            sweepIntervalMinutes: store.config.cycleMinutes || 15,
            priority: s.riskLevel === 'critical' ? 'critical' : 'high',
            reminderMessage: `Approved Patrol Assigned (${s.shift}) in ${z?.code || s.sectorZoneId} (${slotCodes.length} slots): ${slotCodes.slice(0, 6).join(', ')}${slotCodes.length > 6 ? ` (+${slotCodes.length - 6})` : ''}`,
          });
          dispatchedCount++;
        }
      }
      return { ...s, status: 'approved' as const };
    });
    saveStore(store);
    res.json({ ok: true, count: store.schedules.length, dispatchedCount });
  });

  app.post('/api/hub/coverage/routes/optimize', deps.requireRoles('admin', 'ops'), (_req, res) => {
    const routes = generateRoutes();
    res.json({ ok: true, routes });
  });

  app.post('/api/hub/coverage/routes/:id/approve', deps.requireRoles('admin', 'ops'), (req, res) => {
    const rt = store.routes.find((r) => r.id === req.params.id);
    if (!rt) return res.status(404).json({ ok: false, error: 'Route not found' });
    rt.status = 'approved';
    saveStore(store);
    res.json({ ok: true, route: rt });
  });

  // Dynamic optimal task assignment & corrective task creation
  app.post('/api/hub/coverage/assign-optimal', deps.requireRoles('admin', 'ops'), (req, res) => {
    const zoneId = String(req.body?.zoneId || deps.zones[0]?.id || 'PZ_A1');
    const spaceId = req.body?.spaceId ? String(req.body.spaceId) : undefined;
    const reason = (req.body?.reason || 'missed_bay') as CorrectiveTask['reason'];
    const targetZone = deps.zones.find((z) => z.id === zoneId);
    const sp = spaceId ? deps.spaces.find((s) => s.id === spaceId || s.code === spaceId) : undefined;

    // Pick closest active inspector or fallback to active patrol
    const candidates = deps.fieldInspectors.filter((i) => i.status !== 'off_duty');
    let bestInsp = candidates[0];
    let bestDist = 1.2;
    if (bestInsp && targetZone?.lat && targetZone?.lng) {
      for (const c of candidates) {
        const d = haversineKm(c.lat || targetZone.lat, c.lng || targetZone.lng, targetZone.lat, targetZone.lng);
        if (d < bestDist || c.zoneId === zoneId) {
          bestInsp = c;
          bestDist = d;
        }
      }
    }

    const task: CorrectiveTask = {
      id: `COV-${Date.now().toString().slice(-6)}`,
      spaceId: sp?.id,
      bayCode: sp?.code || req.body?.bayCode,
      zoneId,
      reason,
      priority: reason === 'camera_offline' || reason === 'reinspection_grace' ? 'critical' : 'high',
      assignedResourceId: bestInsp?.id || deps.patrolUnits[0]?.id || 'PATROL-AUH-01',
      assignedResourceName: bestInsp?.name || deps.patrolUnits[0]?.name || 'ANPR Patrol 01',
      assignedResourceKind: bestInsp ? 'inspector' : 'patrol',
      originalCaseId: req.body?.originalCaseId ? String(req.body.originalCaseId) : undefined,
      distanceKm: Number(bestDist.toFixed(2)),
      etaMinutes: Math.max(2, Math.round(bestDist * 4)),
      status: 'dispatched',
      createdAt: new Date().toISOString(),
    };
    store.correctiveTasks.unshift(task);
    saveStore(store);
    res.json({ ok: true, task });
  });

  // Mark a bay/unit as verified with evidence method
  app.post('/api/hub/coverage/verify-bay', deps.requireRoles('admin', 'ops', 'inspector'), (req, res) => {
    const spaceId = String(req.body?.spaceId || '');
    const sp = deps.spaces.find((s) => s.id === spaceId || s.code === spaceId);
    if (!sp) return res.status(404).json({ ok: false, error: 'Bay not found' });
    const now = new Date().toISOString();
    store.bayLastVerified[sp.id] = {
      at: now,
      method: String(req.body?.method || 'photo_verified_inspector'),
      by: String(req.body?.by || 'Operations Control'),
    };
    store.correctiveTasks.forEach((t) => {
      if (t.spaceId === sp.id && t.status !== 'verified') {
        t.status = 'verified';
        t.verifiedAt = now;
      }
    });
    saveStore(store);
    res.json({ ok: true, spaceId: sp.id, verifiedAt: now });
  });

  app.post('/api/hub/coverage/recommendations/:id/action', deps.requireRoles('admin', 'ops'), (req, res) => {
    const id = req.params.id;
    const action = req.body?.action === 'dismiss' ? 'dismiss' : 'apply';
    if (action === 'apply' && !store.appliedRecommendations.includes(id)) {
      store.appliedRecommendations.push(id);
    }
    if (action === 'dismiss' && !store.dismissedRecommendations.includes(id)) {
      store.dismissedRecommendations.push(id);
    }
    saveStore(store);
    res.json({ ok: true, id, action });
  });

  app.post('/api/hub/coverage/config', deps.requireRoles('admin', 'ops'), (req, res) => {
    store.config = {
      ...store.config,
      cycleMinutes: Math.max(10, Math.min(360, Number(req.body?.cycleMinutes ?? store.config.cycleMinutes))),
      targetCoveragePct: Math.max(50, Math.min(100, Number(req.body?.targetCoveragePct ?? store.config.targetCoveragePct))),
      escalationGapThresholdPct: Math.max(1, Math.min(50, Number(req.body?.escalationGapThresholdPct ?? store.config.escalationGapThresholdPct))),
      shiftHours: Math.max(4, Math.min(12, Number(req.body?.shiftHours ?? store.config.shiftHours))),
      maxBaysPerInspectorPerCycle: Math.max(5, Number(req.body?.maxBaysPerInspectorPerCycle ?? store.config.maxBaysPerInspectorPerCycle)),
      maxBaysPerPatrolPerCycle: Math.max(20, Number(req.body?.maxBaysPerPatrolPerCycle ?? store.config.maxBaysPerPatrolPerCycle)),
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json({ ok: true, config: store.config });
  });
}
