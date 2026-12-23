import fs from 'fs';
import path from 'path';
import type {
  PaidPlateEntry,
  ParkingSpace,
  ParkingSystemConfig,
  ParkingZone,
  PaymentPermitRecord,
  PlateStatusResult,
} from '../types/parkingHub';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PAID_PLATES_FILE = path.resolve(DATA_DIR, 'paid-plates.json');

// Fixed UAE public holiday dates (MM-DD) for free-parking verification
const UAE_FIXED_HOLIDAYS_MMDD = new Set([
  '01-01', // New Year's Day
  '12-01', // Commemoration Day
  '12-02', // UAE National Day
  '12-03', // UAE National Day Holiday
]);

const EMIRATE_ALIASES: Record<string, string> = {
  AD: 'AD',
  AUH: 'AD',
  ABUDHABI: 'AD',
  DXB: 'DXB',
  DUBAI: 'DXB',
  SHJ: 'SHJ',
  SHARJAH: 'SHJ',
  AJM: 'AJM',
  AJMAN: 'AJM',
  RAK: 'RAK',
  RASALKHAIMAH: 'RAK',
  FUJ: 'FUJ',
  FUJAIRAH: 'FUJ',
  UAQ: 'UAQ',
  UMMALQUWAIN: 'UAQ',
};

export function normalizeCanonicalPlate(raw: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\bABU\s+DHABI\b/g, 'AD')
    .replace(/\bRAS\s+AL\s+KHAIMAH\b/g, 'RAK')
    .replace(/\bUMM\s+AL\s+QUWAIN\b/g, 'UAQ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  const parts = cleaned.split(' ');
  if (parts.length >= 2) {
    const first = EMIRATE_ALIASES[parts[0]];
    if (first) {
      return [first, ...parts.slice(1)].join(' ');
    }
  }
  return cleaned;
}

export function plateFingerprint(raw: string): string {
  return normalizeCanonicalPlate(raw).replace(/\s+/g, '');
}

let paidPlatesStore: PaidPlateEntry[] = [];

function assertSafeDataPath(target: string): string {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe storage path');
  }
  return resolved;
}

export function loadPaidPlatesStore(): PaidPlateEntry[] {
  try {
    const safePath = assertSafeDataPath(PAID_PLATES_FILE);
    if (fs.existsSync(safePath)) {
      const parsed = JSON.parse(fs.readFileSync(safePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        paidPlatesStore = parsed.filter((p) => p && typeof p.plate === 'string' && typeof p.reference === 'string');
      }
    }
  } catch (err) {
    console.warn('[PaidPlates] Unable to load persisted paid plates:', err instanceof Error ? err.message : err);
  }
  return paidPlatesStore;
}

function savePaidPlatesStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const safePath = assertSafeDataPath(PAID_PLATES_FILE);
    fs.writeFileSync(safePath, JSON.stringify(paidPlatesStore, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[PaidPlates] Unable to save paid plates:', err instanceof Error ? err.message : err);
  }
}

export function listPaidPlates(): PaidPlateEntry[] {
  const nowMs = Date.now();
  return paidPlatesStore
    .map((entry): PaidPlateEntry => {
      const status: PaidPlateEntry['status'] =
        entry.status === 'cancelled'
          ? 'cancelled'
          : new Date(entry.validUntil).getTime() >= nowMs
          ? 'active'
          : 'expired';
      return { ...entry, status };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export interface UpsertPaidPlateInput {
  reference?: string;
  plate: string;
  zoneId: string;
  validFrom?: string;
  validUntil: string;
  source: PaidPlateEntry['source'];
  provider?: string;
  amountAed?: number;
  note?: string;
  createdBy?: string;
}

export function upsertPaidPlate(input: UpsertPaidPlateInput): PaidPlateEntry {
  const plate = normalizeCanonicalPlate(input.plate);
  if (!plate || plate.length < 3 || plate.length > 24) {
    throw new Error('Invalid plate format');
  }
  const zoneId = String(input.zoneId || 'ALL').trim().slice(0, 40) || 'ALL';
  const validFromDate = input.validFrom ? new Date(input.validFrom) : new Date();
  const validUntilDate = new Date(input.validUntil);
  if (Number.isNaN(validFromDate.getTime()) || Number.isNaN(validUntilDate.getTime())) {
    throw new Error('Invalid validFrom or validUntil timestamp');
  }
  if (validUntilDate.getTime() <= validFromDate.getTime()) {
    throw new Error('validUntil must be after validFrom');
  }

  const ref =
    (input.reference && String(input.reference).trim().slice(0, 64)) ||
    `PP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

  const nowIso = new Date().toISOString();
  const entry: PaidPlateEntry = {
    reference: ref,
    plate,
    zoneId,
    validFrom: validFromDate.toISOString(),
    validUntil: validUntilDate.toISOString(),
    source: input.source,
    provider: input.provider ? String(input.provider).trim().slice(0, 48) : undefined,
    amountAed:
      typeof input.amountAed === 'number' && Number.isFinite(input.amountAed) && input.amountAed >= 0
        ? Math.round(input.amountAed * 100) / 100
        : undefined,
    note: input.note ? String(input.note).trim().slice(0, 140) : undefined,
    status: validUntilDate.getTime() >= Date.now() ? 'active' : 'expired',
    createdAt: nowIso,
    createdBy: input.createdBy ? String(input.createdBy).trim().slice(0, 64) : 'System',
  };

  // Idempotent upsert by reference
  const idx = paidPlatesStore.findIndex((item) => item.reference === ref);
  if (idx >= 0) {
    paidPlatesStore[idx] = entry;
  } else {
    paidPlatesStore.unshift(entry);
    if (paidPlatesStore.length > 2000) paidPlatesStore.length = 2000;
  }
  savePaidPlatesStore();
  return entry;
}

export function cancelPaidPlateByReference(reference: string): PaidPlateEntry | null {
  const ref = String(reference || '').trim();
  const item = paidPlatesStore.find((p) => p.reference === ref);
  if (!item) return null;
  item.status = 'cancelled';
  savePaidPlatesStore();
  return item;
}

export function importPaidPlatesCsv(
  csvText: string,
  defaultZoneId: string,
  actor: string
): { imported: number; skipped: number; errors: string[]; entries: PaidPlateEntry[] } {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { imported: 0, skipped: 0, errors: ['CSV content is empty'], entries: [] };
  }
  if (lines.length > 501) {
    throw new Error('CSV upload exceeds 500-row limit');
  }

  const firstLower = lines[0].toLowerCase();
  const startIdx = firstLower.includes('plate') ? 1 : 0;
  const entries: PaidPlateEntry[] = [];
  const errors: string[] = [];
  let skipped = 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const [rawPlate, rawZone, rawUntilOrHours, rawProvider, rawAmount, rawRef] = cols;
    if (!rawPlate) {
      skipped += 1;
      continue;
    }

    let validUntilIso = '';
    if (!rawUntilOrHours) {
      validUntilIso = new Date(Date.now() + 2 * 3600_000).toISOString();
    } else if (/^\d+(\.\d+)?h?$/i.test(rawUntilOrHours)) {
      const hours = Math.max(0.5, Math.min(720, parseFloat(rawUntilOrHours)));
      validUntilIso = new Date(Date.now() + hours * 3600_000).toISOString();
    } else {
      const parsed = new Date(rawUntilOrHours);
      if (Number.isNaN(parsed.getTime())) {
        errors.push(`Row ${i + 1}: invalid validUntil "${rawUntilOrHours}"`);
        skipped += 1;
        continue;
      }
      validUntilIso = parsed.toISOString();
    }

    try {
      const added = upsertPaidPlate({
        reference: rawRef || `CSV-${Date.now()}-${i}`,
        plate: rawPlate,
        zoneId: rawZone || defaultZoneId || 'ALL',
        validUntil: validUntilIso,
        source: 'csv',
        provider: rawProvider || 'CSV Import',
        amountAed: rawAmount && Number.isFinite(Number(rawAmount)) ? Number(rawAmount) : undefined,
        createdBy: actor,
      });
      entries.push(added);
    } catch (err) {
      errors.push(`Row ${i + 1}: ${err instanceof Error ? err.message : 'invalid row'}`);
      skipped += 1;
    }
  }

  return { imported: entries.length, skipped, errors: errors.slice(0, 10), entries };
}

function getUaeLocalClock(at: Date): { hour: number; dayOfWeek: number; mmdd: string } {
  // UAE Standard Time is UTC+4 (no DST)
  const uaeMs = at.getTime() + 4 * 3600_000;
  const uae = new Date(uaeMs);
  const mm = String(uae.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(uae.getUTCDate()).padStart(2, '0');
  return {
    hour: uae.getUTCHours(),
    dayOfWeek: uae.getUTCDay(), // 0 = Sunday
    mmdd: `${mm}-${dd}`,
  };
}

export interface EvaluatePlateStatusParams {
  plate: string;
  zoneId: string;
  spaceType?: ParkingSpace['type'];
  at?: Date;
  zones: ParkingZone[];
  paymentsPermits: PaymentPermitRecord[];
  activeConfig: ParkingSystemConfig;
}

/**
 * Single authoritative PlateStatus decision engine used across ANPR ingest,
 * Operator Review, Billing quick check, Field Inspector, and External REST v1 API.
 */
export function evaluatePlateStatus(params: EvaluatePlateStatusParams): PlateStatusResult {
  const checkedAt = params.at || new Date();
  const nowMs = checkedAt.getTime();
  const normalizedPlate = normalizeCanonicalPlate(params.plate);
  const targetFp = plateFingerprint(normalizedPlate);
  const spaceType = params.spaceType || 'Standard';
  const zone = params.zones.find(
    (z) => z.id === params.zoneId || z.code === params.zoneId || z.areaId === params.zoneId
  );
  const resolvedZoneId = zone?.id || params.zoneId;
  const matchesCurrentZone = (entryZoneId: string) =>
    entryZoneId === resolvedZoneId ||
    entryZoneId === 'ALL' ||
    (zone?.code && entryZoneId === zone.code) ||
    (zone?.areaId && entryZoneId === zone.areaId);
  const zoneCfg = params.activeConfig.zoneConfigs[resolvedZoneId];
  const graceMin = zoneCfg?.gracePeriodMinutes ?? zone?.gracePeriodMinutes ?? params.activeConfig.enforcement.initialGraceMin ?? 10;

  const matchingPermits = params.paymentsPermits.filter((p) => plateFingerprint(p.plate) === targetFp);
  const formatUaeTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Dubai',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso.slice(11, 16);
    }
  };
  const isZoneEligiblePermit = (p: PaymentPermitRecord) =>
    matchesCurrentZone(p.zoneId) ||
    p.type === 'All Zones Permit' ||
    p.type === 'POD Permit' ||
    p.type === 'Villa Parking' ||
    p.type === 'Company Permit';
  // Prioritize an active valid session/permit in the CURRENT zone (or city-wide) before any other-zone record
  const activePermitMatch =
    matchingPermits.find(
      (p) => p.status === 'active' && new Date(p.validUntil).getTime() >= nowMs && isZoneEligiblePermit(p)
    ) ||
    matchingPermits.find((p) => p.status === 'active' && new Date(p.validUntil).getTime() >= nowMs);

  // 1. Special Bay Enforcement (Zero-grace restricted / POD / EV rules)
  if (spaceType === 'Restricted') {
    return {
      plate: normalizedPlate,
      zoneId: resolvedZoneId,
      status: 'violation',
      compliant: false,
      zeroGrace: true,
      fineType: 'Restricted zone',
      summary: 'No-grace rule: vehicle parked in a Restricted zone.',
      checkedAt: checkedAt.toISOString(),
    };
  }

  if (spaceType === 'POD') {
    const podPermit = matchingPermits.find(
      (p) => p.status === 'active' && p.type === 'POD Permit' && new Date(p.validUntil).getTime() >= nowMs
    );
    if (podPermit) {
      return {
        plate: normalizedPlate,
        zoneId: resolvedZoneId,
        status: 'permit',
        compliant: true,
        zeroGrace: false,
        source: 'permit',
        validUntil: podPermit.validUntil,
        summary: 'Valid POD Permit verified for accessible bay.',
        checkedAt: checkedAt.toISOString(),
      };
    }
    return {
      plate: normalizedPlate,
      zoneId: resolvedZoneId,
      status: 'violation',
      compliant: false,
      zeroGrace: true,
      fineType: 'POD misuse',
      summary: 'No active POD Permit on file for accessible bay.',
      checkedAt: checkedAt.toISOString(),
    };
  }

  if (spaceType === 'EV') {
    const evPermit = matchingPermits.find(
      (p) =>
        p.status === 'active' &&
        (p.type === 'EV Pass' || p.type === 'Active Session') &&
        new Date(p.validUntil).getTime() >= nowMs
    );
    if (evPermit) {
      return {
        plate: normalizedPlate,
        zoneId: resolvedZoneId,
        status: evPermit.type === 'Active Session' ? 'paid' : 'permit',
        compliant: true,
        zeroGrace: false,
        source: evPermit.type === 'Active Session' ? 'session' : 'permit',
        validUntil: evPermit.validUntil,
        summary: `Verified ${evPermit.type} for EV charging bay.`,
        checkedAt: checkedAt.toISOString(),
      };
    }
  }

  // 2. Active Paid-Plates Register (manual, CSV, external provider API)
  const matchingPaidEntries = paidPlatesStore.filter(
    (p) => p.status !== 'cancelled' && plateFingerprint(p.plate) === targetFp
  );
  const activePaidHere = matchingPaidEntries.find(
    (p) =>
      matchesCurrentZone(p.zoneId) &&
      new Date(p.validFrom).getTime() <= nowMs &&
      new Date(p.validUntil).getTime() >= nowMs
  );
  if (activePaidHere) {
    return {
      plate: normalizedPlate,
      zoneId: resolvedZoneId,
      status: 'paid',
      compliant: true,
      zeroGrace: false,
      source: 'paid_register',
      provider: activePaidHere.provider || activePaidHere.source.toUpperCase(),
      reference: activePaidHere.reference,
      validUntil: activePaidHere.validUntil,
      summary: `Paid via ${activePaidHere.provider || activePaidHere.source.toUpperCase()} until ${activePaidHere.validUntil.slice(11, 16)} UTC.`,
      checkedAt: checkedAt.toISOString(),
    };
  }

  // 3. Active Session or Valid Permit in this zone (or city-wide All Zones / Villa / Company Permit)
  if (activePermitMatch && isZoneEligiblePermit(activePermitMatch)) {
    const isSession = activePermitMatch.type === 'Active Session';
    return {
      plate: normalizedPlate,
      zoneId: resolvedZoneId,
      status: isSession ? 'paid' : 'permit',
      compliant: true,
      zeroGrace: false,
      source: isSession ? 'session' : 'permit',
      validUntil: activePermitMatch.validUntil,
      summary: `${activePermitMatch.type} valid until ${formatUaeTime(activePermitMatch.validUntil)} UAE.`,
      checkedAt: checkedAt.toISOString(),
    };
  }

  // 4. Recently Expired Session / Paid-Plate Grace Window Tolerance
  const graceMs = graceMin * 60_000;
  const expiredCandidates: Array<{ validUntil: string; zoneId: string; label: string }> = [];
  for (const p of matchingPaidEntries) {
    const untilMs = new Date(p.validUntil).getTime();
    if (untilMs < nowMs && matchesCurrentZone(p.zoneId)) {
      expiredCandidates.push({ validUntil: p.validUntil, zoneId: p.zoneId, label: p.provider || 'Paid register' });
    }
  }
  for (const p of matchingPermits) {
    const untilMs = new Date(p.validUntil).getTime();
    if (
      untilMs < nowMs &&
      (p.zoneId === resolvedZoneId ||
        p.zoneId === 'ALL' ||
        p.type === 'All Zones Permit' ||
        p.type === 'Villa Parking' ||
        p.type === 'Company Permit')
    ) {
      expiredCandidates.push({ validUntil: p.validUntil, zoneId: p.zoneId, label: p.type });
    }
  }
  expiredCandidates.sort((a, b) => new Date(b.validUntil).getTime() - new Date(a.validUntil).getTime());
  const mostRecentExpired = expiredCandidates[0];
  if (mostRecentExpired) {
    const elapsedMs = nowMs - new Date(mostRecentExpired.validUntil).getTime();
    if (elapsedMs <= graceMs) {
      const remainingMin = Math.max(1, Math.ceil((graceMs - elapsedMs) / 60_000));
      return {
        plate: normalizedPlate,
        zoneId: resolvedZoneId,
        status: 'grace',
        compliant: true,
        zeroGrace: false,
        expiredAt: mostRecentExpired.validUntil,
        summary: `Within ${graceMin}m post-expiry grace window (${remainingMin}m left).`,
        checkedAt: checkedAt.toISOString(),
      };
    }
  }

  // 5. Free Parking Hours (Night Free Parking, Sunday, or UAE Public Holiday)
  const uaeClock = getUaeLocalClock(checkedAt);
  const isHoliday = UAE_FIXED_HOLIDAYS_MMDD.has(uaeClock.mmdd);
  const isSundayFree = uaeClock.dayOfWeek === 0 && params.activeConfig.operations.nightFreeParking;
  const isNightFree =
    params.activeConfig.operations.nightFreeParking &&
    (uaeClock.hour >= 22 || uaeClock.hour < 8);

  if (spaceType !== 'EV' && (isHoliday || isSundayFree || isNightFree)) {
    const reason = isHoliday
      ? 'UAE public holiday'
      : isSundayFree
      ? 'Sunday free parking'
      : 'Off-hours free parking (22:00–08:00 UAE)';
    return {
      plate: normalizedPlate,
      zoneId: resolvedZoneId,
      status: 'free',
      compliant: true,
      zeroGrace: false,
      summary: `${reason} — no payment required.`,
      checkedAt: checkedAt.toISOString(),
    };
  }

  // 6. Paid in ANOTHER zone ("elsewhere" detection — helps operators & field inspectors avoid unfair fines)
  const activePaidElsewhere =
    matchingPaidEntries.find(
      (p) =>
        !matchesCurrentZone(p.zoneId) &&
        new Date(p.validFrom).getTime() <= nowMs &&
        new Date(p.validUntil).getTime() >= nowMs
    ) ||
    (activePermitMatch && activePermitMatch.zoneId !== resolvedZoneId
      ? { zoneId: activePermitMatch.zoneId, validUntil: activePermitMatch.validUntil }
      : null);

  const fineType: PlateStatusResult['fineType'] =
    spaceType === 'EV'
      ? 'EV non-charging'
      : mostRecentExpired
      ? 'Overstay'
      : 'Non-payment';

  if (activePaidElsewhere) {
    const elsewhereZone = params.zones.find((z) => z.id === activePaidElsewhere.zoneId);
    const elsewhereLabel = elsewhereZone ? `${elsewhereZone.code} (${elsewhereZone.name})` : activePaidElsewhere.zoneId;
    return {
      plate: normalizedPlate,
      zoneId: resolvedZoneId,
      status: 'unpaid',
      compliant: false,
      zeroGrace: false,
      fineType,
      elsewhereZoneId: activePaidElsewhere.zoneId,
      elsewhereZoneCode: elsewhereZone?.code || activePaidElsewhere.zoneId,
      validUntil: activePaidElsewhere.validUntil,
      summary: `Unpaid in ${zone?.code || resolvedZoneId}, but active payment found in ${elsewhereLabel}.`,
      checkedAt: checkedAt.toISOString(),
    };
  }

  return {
    plate: normalizedPlate,
    zoneId: resolvedZoneId,
    status: 'unpaid',
    compliant: false,
    zeroGrace: false,
    fineType,
    expiredAt: mostRecentExpired?.validUntil,
    summary: mostRecentExpired
      ? `Session expired at ${formatUaeTime(mostRecentExpired.validUntil)} UAE — overstay outside ${graceMin}m grace.`
      : `No active payment or permit in ${zone?.code || resolvedZoneId}; ${graceMin}m grace applies.`,
    checkedAt: checkedAt.toISOString(),
  };
}
