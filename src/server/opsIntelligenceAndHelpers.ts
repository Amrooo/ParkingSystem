import type {
  AnprRead,
  CameraUnit,
  DriverNotice,
  DriverReceipt,
  FieldFollowUp,
  InspectionCase,
  OpsRecommendation,
  PaidPlateEntry,
  ParkingSpace,
  ParkingSystemConfig,
  ParkingZone,
  PaymentPermitRecord,
  Plate360LookupResult,
} from '../types/parkingHub.ts';
import {
  evaluatePlateStatus,
  normalizeCanonicalPlate,
  plateFingerprint,
} from './plateStatusEngine.ts';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function computeOpsRecommendations(params: {
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  cameras: CameraUnit[];
  cases: InspectionCase[];
}): OpsRecommendation[] {
  const { zones, spaces, cameras, cases } = params;
  const recs: OpsRecommendation[] = [];

  const zoneStats = zones.map((z) => {
    const zs = spaces.filter((s) => s.zoneId === z.id);
    const total = zs.length;
    const occupied = zs.filter((s) => s.status !== 'free').length;
    const pct = total > 0 ? Math.round((occupied / total) * 1000) / 10 : 0;
    return { zone: z, total, occupied, pct };
  });

  // 1. Congestion diversion recommendations (>= 90% occupied -> nearest < 70% zone)
  const congested = zoneStats
    .filter((item) => item.total > 0 && item.pct >= 90)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 2);

  for (const hot of congested) {
    const alternatives = zoneStats
      .filter((cand) => cand.zone.id !== hot.zone.id && cand.total > 0 && cand.pct < 70)
      .map((cand) => {
        const distKm =
          typeof hot.zone.lat === 'number' &&
          typeof hot.zone.lng === 'number' &&
          typeof cand.zone.lat === 'number' &&
          typeof cand.zone.lng === 'number'
            ? haversineKm(hot.zone.lat, hot.zone.lng, cand.zone.lat, cand.zone.lng)
            : 999;
        return { ...cand, distKm };
      })
      .sort((a, b) => a.distKm - b.distKm);

    const bestAlt = alternatives[0];
    recs.push({
      id: `REC-DIV-${hot.zone.id}`,
      kind: 'divert',
      severity: 'critical',
      zoneId: hot.zone.id,
      zoneCode: hot.zone.code,
      targetZoneCode: bestAlt?.zone.code || null,
      title: `${hot.zone.code} at ${hot.pct}% capacity`,
      detail: bestAlt
        ? `Divert incoming traffic to ${bestAlt.zone.code} (${bestAlt.pct}% full${bestAlt.distKm < 50 ? ` · ${bestAlt.distKm.toFixed(1)} km` : ''}).`
        : 'Activate dynamic guidance signs to reduce cruising traffic.',
      actionable: false,
    });
  }

  // 2. Unpaid / active violation clusters (>= 3 active cases in a zone)
  const zoneCaseCounts = new Map<string, number>();
  for (const c of cases) {
    if (['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m', 'awaiting_review', 'disputed'].includes(c.stage)) {
      zoneCaseCounts.set(c.zoneId, (zoneCaseCounts.get(c.zoneId) || 0) + 1);
    }
  }
  const hotZones = Array.from(zoneCaseCounts.entries())
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);

  for (const [zId, count] of hotZones) {
    const z = zones.find((item) => item.id === zId);
    if (!z) continue;
    recs.push({
      id: `REC-PAT-${z.id}`,
      kind: 'patrol',
      severity: 'warning',
      zoneId: z.id,
      zoneCode: z.code,
      title: `${count} active cases clustered in ${z.code}`,
      detail: `Dispatch nearest patrol unit to verify bays and clear open citations in ${z.name}.`,
      actionable: true,
    });
  }

  // 3. Driver appeals / returned cases awaiting audit
  const disputedCount = cases.filter((c) => c.stage === 'disputed').length;
  if (disputedCount > 0) {
    recs.push({
      id: 'REC-APPEALS',
      kind: 'appeals',
      severity: 'warning',
      zoneId: null,
      zoneCode: null,
      title: `${disputedCount} driver appeal${disputedCount > 1 ? 's' : ''} awaiting decision`,
      detail: 'Review driver-submitted appeal notes and uphold or cancel the citations.',
      actionable: false,
    });
  }

  // 4. Offline / degraded cameras
  const offlineCams = cameras.filter((cam) => cam.status === 'offline' || cam.status === 'degraded');
  if (offlineCams.length > 0) {
    const first = offlineCams[0];
    recs.push({
      id: `REC-CAM-${first.id}`,
      kind: 'maintenance',
      severity: 'warning',
      zoneId: first.zoneId,
      zoneCode: zones.find((z) => z.id === first.zoneId)?.code || null,
      title: `${offlineCams.length} camera${offlineCams.length > 1 ? 's' : ''} degraded or offline`,
      detail: `Inspect ${first.id} (${first.name}) and schedule mobile patrol coverage while offline.`,
      actionable: true,
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'REC-OK',
      kind: 'ok',
      severity: 'ok',
      zoneId: null,
      zoneCode: null,
      title: 'All zones operating within normal thresholds',
      detail: 'Occupancy, camera health, and enforcement queues are balanced.',
      actionable: false,
    });
  }

  return recs;
}

export function buildPlate360Lookup(params: {
  query: string;
  zoneId?: string;
  spaceType?: ParkingSpace['type'];
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  anprReads: AnprRead[];
  cases: InspectionCase[];
  paymentsPermits: PaymentPermitRecord[];
  paidPlates: PaidPlateEntry[];
  fieldFollowUps: FieldFollowUp[];
  receipts: DriverReceipt[];
  notices: DriverNotice[];
  activeConfig: ParkingSystemConfig;
}): Plate360LookupResult {
  const cleanQuery = params.query.trim();
  const canonicalPlate = normalizeCanonicalPlate(cleanQuery) || cleanQuery.toUpperCase();
  const fp = plateFingerprint(canonicalPlate);

  const matchesPlate = (candidate?: string | null): boolean => {
    if (!candidate) return false;
    const cfp = plateFingerprint(candidate);
    if (!fp) return false;
    return cfp === fp || cfp.includes(fp) || fp.includes(cfp);
  };

  const matchedSpaces = params.spaces.filter((s) => matchesPlate(s.plate));
  const resolvedZoneId =
    params.zoneId ||
    matchedSpaces[0]?.zoneId ||
    params.cases.find((c) => matchesPlate(c.plate))?.zoneId ||
    params.zones[0]?.id ||
    'PZ_K11';
  const resolvedSpaceType = params.spaceType || matchedSpaces[0]?.type || 'Standard';

  const liveStatus = evaluatePlateStatus({
    plate: canonicalPlate,
    zoneId: resolvedZoneId,
    spaceType: resolvedSpaceType,
    zones: params.zones,
    paymentsPermits: params.paymentsPermits,
    activeConfig: params.activeConfig,
  });

  const matchedReads = params.anprReads
    .filter((r) => matchesPlate(r.correctedPlate || r.rawPlate) || matchesPlate(r.rawPlate))
    .slice(0, 30);

  const matchedCases = params.cases
    .filter((c) => matchesPlate(c.plate) || matchesPlate(c.rawPlate))
    .slice(0, 25);

  const matchedPermits = params.paymentsPermits.filter((p) => matchesPlate(p.plate));
  const matchedPaid = params.paidPlates.filter((p) => matchesPlate(p.plate));
  const matchedFollowUps = params.fieldFollowUps.filter((f) => matchesPlate(f.plate));
  const matchedReceipts = params.receipts.filter((r) => matchesPlate(r.plate)).slice(0, 25);
  const matchedNotices = params.notices.filter((n) => matchesPlate(n.plate)).slice(0, 25);

  return {
    query: cleanQuery,
    canonicalPlate,
    checkedAt: new Date().toISOString(),
    liveStatus,
    anprReads: matchedReads,
    cases: matchedCases,
    paymentsPermits: matchedPermits,
    paidPlates: matchedPaid,
    fieldFollowUps: matchedFollowUps,
    receipts: matchedReceipts,
    notices: matchedNotices,
  };
}
