import type { InspectionCase, SpaceType } from '../src/types/parkingHub';

export interface RmsCornerPoint {
  lat: number;
  lon?: number;
  lng?: number;
}

export interface RmsPhotoItem {
  url?: string;
  sha256?: string;
  viewType?: string;
  sizeBytes?: number;
  capturedAt?: string;
  contentType?: string;
  facesMasked?: boolean;
  imageWidth?: number;
  imageHeight?: number;
}

export interface RmsSlotObservation {
  slotId: string;
  occupancy: 'occupied' | 'free' | string;
  parkingState?: 'parked' | 'unknown' | 'moving' | string;
  bindingStatus?: 'reliable' | 'unreliable' | 'uncertain' | string;
}

export interface RmsZoneObservation {
  zoneId: string;
  parkingState?: 'parked' | 'unknown' | 'moving' | string;
  bindingStatus?: 'reliable' | 'unreliable' | 'uncertain' | string;
}

export interface RmsVehiclePayload {
  region?: unknown;
  country?: unknown;
  vehicleId?: string | null;
  numberText?: unknown;
  operatorText?: string | null;
  plateFormat?: string | null;
  identityStatus?: string | null;
  vehicle_bbox?: {
    corners?: RmsCornerPoint[];
  } | null;
  vehicleBBox?: {
    corners?: Array<{ x: number; y: number }>;
  } | null;
  plateBBox?: {
    corners?: Array<{ x: number; y: number }>;
  } | null;
}

export interface RmsObservationBody {
  photos?: RmsPhotoItem[];
  zoneId?: string;
  eventId?: string;
  vehicle?: RmsVehiclePayload | null;
  eventType?: 'observation' | 'repeat_observation' | 'violation_candidate' | string;
  observedAt?: string;
  provenance?: string;
  encounterId?: string;
  mapRevision?: number;
  territoryId?: string;
  qualityFlags?: string[];
  operatorReview?: string;
  violationTypes?: string[];
  slotObservations?: RmsSlotObservation[];
  zoneObservation?: RmsZoneObservation | null;
  inspectionRequestId?: string | null;
}

export interface RmsReceiptInfo {
  receivedMessageId?: string;
  disposition?: string;
  errorCode?: string | null;
  receivedAt?: string;
  causationId?: string;
}

export class RmsContractValidationError extends Error {
  statusCode: number;
  errorCode: string;
  field?: string;

  constructor(message: string, errorCode = 'INVALID_CONTRACT_PAYLOAD', field?: string, statusCode = 422) {
    super(message);
    this.name = 'RmsContractValidationError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.field = field;
  }
}

export interface NormalizedRmsMessage {
  messageId: string;
  chatId: string;
  correlationId: string;
  messageType: string;
  contractVersion: string;
  integrationClientId: string;
  occurredAt: string;
  hasCorrections: boolean;
  envelopeFormat: 'wrapped' | 'flat';
  eventId: string;
  encounterId: string;
  eventType: string;
  observedAt: string;
  territoryId: string;
  zoneId?: string;
  mapRevision: number;
  provenance: string;
  qualityFlags: string[];
  operatorReview?: string;
  inspectionRequestId?: string;
  scenario:
    | 'manual_ping'
    | 'delivery_receipt'
    | 'departure'
    | 'moving_observation'
    | 'violation_candidate'
    | 'arrival_observation';
  slotObservations: RmsSlotObservation[];
  primarySlot: RmsSlotObservation | null;
  zoneObservation?: RmsZoneObservation;
  rawViolationTypes: string[];
  normalizedViolationType: InspectionCase['violationType'] | null;
  plateFormatted: string | null;
  rawPlate: string | null;
  country?: string;
  region?: string;
  identityStatus?: string;
  vehicleBbox?: Array<{ lat: number; lng: number }>;
  vehicleBboxCenter?: { lat: number; lng: number };
  photos: RmsPhotoItem[];
  photo?: RmsPhotoItem;
  receipt?: RmsReceiptInfo;
  warnings: string[];
}

export function normalizeRmsSlotCanonical(slotId: string): string {
  const cleaned = String(slotId || '').trim().toUpperCase();
  const match = cleaned.match(/^([A-Z]+)[_-]?0*(\d+)$/);
  if (match) {
    return `${match[1]}_${Number(match[2])}`;
  }
  return cleaned;
}

export function normalizeRmsViolationType(
  rawTypes: string[],
  slotType?: SpaceType
): InspectionCase['violationType'] | null {
  const joined = rawTypes.map((s) => String(s).toLowerCase()).join(' ');
  if (!joined) {
    if (slotType === 'POD') return 'POD misuse';
    if (slotType === 'EV') return 'EV non-charging';
    if (slotType === 'Restricted') return 'Restricted zone';
    return null;
  }
  if (/disabled_spot|accessible_without_permit|pod|handicap|wheelchair|pmr/.test(joined)) {
    return 'POD misuse';
  }
  if (/ev_non_charging|ev_misuse|ev_overstay|electric/.test(joined)) {
    return 'EV non-charging';
  }
  if (
    /restricted|no_parking|fire_lane|fire_hydrant|blocking_entrance|pedestrian_crossing|sidewalk_parking|outside_parking_zone|red_zone|prohibited/.test(
      joined
    )
  ) {
    return 'Restricted zone';
  }
  if (/multi_slot_occupation|multiple_slots|double_parking/.test(joined)) {
    return 'Double parking';
  }
  if (/no_markings|wrong_parking/.test(joined)) {
    return 'Restricted zone';
  }
  if (/overstay|expired/.test(joined)) {
    return 'Overstay';
  }
  if (/nonpayment|non_payment|unpaid/.test(joined)) {
    return 'Non-payment';
  }
  return 'Non-payment';
}

export function formatRmsPlate(vehicle?: RmsVehiclePayload | null): {
  plateFormatted: string | null;
  rawPlate: string | null;
  normalizedRegion?: string;
} {
  if (!vehicle || vehicle.numberText === undefined || vehicle.numberText === null) {
    return { plateFormatted: null, rawPlate: null };
  }
  const raw = String(vehicle.numberText).trim().toUpperCase().replace(/\s+/g, ' ');
  const regionRaw =
    typeof vehicle.region === 'string' ? vehicle.region.trim().toUpperCase() : '';
  if (!raw) return { plateFormatted: null, rawPlate: null };

  // Full UAE ISO 3166-2:AE + common emirate alias map
  const regionAliasMap: Record<string, string> = {
    AZ: 'AD',
    AD: 'AD',
    AUH: 'AD',
    ABU_DHABI: 'AD',
    DU: 'DXB',
    DXB: 'DXB',
    DUBAI: 'DXB',
    SH: 'SHJ',
    SHJ: 'SHJ',
    SHARJAH: 'SHJ',
    AJ: 'AJM',
    AJM: 'AJM',
    AJMAN: 'AJM',
    UQ: 'UAQ',
    UAQ: 'UAQ',
    UMM_AL_QUWAIN: 'UAQ',
    RK: 'RAK',
    RAK: 'RAK',
    RAS_AL_KHAIMAH: 'RAK',
    FU: 'FU',
    FUJ: 'FU',
    FUJAIRAH: 'FU',
  };
  const normRegion = regionAliasMap[regionRaw] || regionRaw;

  // Format combined letter+digits like "M88041" -> "M 88041" when UAE region is specified
  const splitNum = raw.match(/^([A-Z]{1,2})(\d+)$/)
    ? raw.replace(/^([A-Z]{1,2})(\d+)$/, '$1 $2')
    : raw;

  const alreadyHasRegion =
    normRegion &&
    (splitNum.startsWith(`${normRegion} `) ||
      splitNum === normRegion ||
      (regionRaw && splitNum.startsWith(`${regionRaw} `)));

  const plateFormatted =
    normRegion && !alreadyHasRegion ? `${normRegion} ${splitNum}` : splitNum;
  return { plateFormatted, rawPlate: raw, normalizedRegion: normRegion || undefined };
}

/**
 * Merges optional `data.payload.corrections` over `data.payload.original`.
 * Per contract spec: supplied arrays (`photos`, `slotObservations`, `violationTypes`, `qualityFlags`)
 * replace the corresponding `original` arrays in full rather than concatenating.
 */
function mergeObservationCorrections(
  original: RmsObservationBody,
  corrections?: Partial<RmsObservationBody> | null
): { merged: RmsObservationBody; hasCorrections: boolean } {
  if (!corrections || typeof corrections !== 'object' || Object.keys(corrections).length === 0) {
    return { merged: original, hasCorrections: false };
  }
  const merged: RmsObservationBody = {
    ...original,
    ...corrections,
    vehicle:
      corrections.vehicle === null
        ? null
        : corrections.vehicle
          ? { ...(original.vehicle || {}), ...corrections.vehicle }
          : original.vehicle,
    photos: Array.isArray(corrections.photos) ? corrections.photos : original.photos,
    slotObservations: Array.isArray(corrections.slotObservations)
      ? corrections.slotObservations
      : original.slotObservations,
    violationTypes: Array.isArray(corrections.violationTypes)
      ? corrections.violationTypes
      : original.violationTypes,
    qualityFlags: Array.isArray(corrections.qualityFlags)
      ? corrections.qualityFlags
      : original.qualityFlags,
  };
  return { merged, hasCorrections: true };
}

function validateVehicleFields(vehicle: RmsVehiclePayload | null | undefined, sourceLabel: string) {
  if (!vehicle || typeof vehicle !== 'object') return;
  if (vehicle.region !== undefined && vehicle.region !== null && typeof vehicle.region !== 'string') {
    throw new RmsContractValidationError(
      `Invalid type for ${sourceLabel}.vehicle.region: expected string or null, got ${typeof vehicle.region} (${JSON.stringify(vehicle.region)}).`,
      'INVALID_FIELD_TYPE',
      `${sourceLabel}.vehicle.region`,
      422
    );
  }
  if (vehicle.country !== undefined && vehicle.country !== null && typeof vehicle.country !== 'string') {
    throw new RmsContractValidationError(
      `Invalid type for ${sourceLabel}.vehicle.country: expected string or null, got ${typeof vehicle.country}.`,
      'INVALID_FIELD_TYPE',
      `${sourceLabel}.vehicle.country`,
      422
    );
  }
  if (
    vehicle.numberText !== undefined &&
    vehicle.numberText !== null &&
    typeof vehicle.numberText !== 'string'
  ) {
    throw new RmsContractValidationError(
      `Invalid type for ${sourceLabel}.vehicle.numberText: expected string or null, got ${typeof vehicle.numberText}.`,
      'INVALID_FIELD_TYPE',
      `${sourceLabel}.vehicle.numberText`,
      422
    );
  }
}

export function parseRmsContractMessage(rawBody: unknown): NormalizedRmsMessage {
  if (!rawBody || typeof rawBody !== 'object') {
    throw new RmsContractValidationError(
      'RMS contract payload must be a JSON object.',
      'INVALID_JSON_BODY',
      undefined,
      400
    );
  }

  const root = rawBody as Record<string, any>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Record<string, any>;
  const payloadObj =
    data.payload && typeof data.payload === 'object' ? (data.payload as Record<string, any>) : {};

  const messageType = String(data.messageType || root.text || '').trim();
  const contractVersion = String(data.contractVersion || '1.0.0-draft.6');
  const integrationClientId = String(data.integrationClientId || 'rms-ajman-01');
  const occurredAt = String(data.occurredAt || new Date().toISOString());
  const correlationId = String(data.correlationId || root.chat_id || `rms-${Date.now()}`);
  const chatId = String(root.chat_id || correlationId);
  const messageId = String(root.message_id || `${messageType || 'rms.event'}:${correlationId}`);
  const warnings: string[] = [];

  // Control Message 1: manual.ping
  if (messageType === 'manual.ping') {
    return {
      messageId,
      chatId,
      correlationId,
      messageType,
      contractVersion,
      integrationClientId,
      occurredAt,
      hasCorrections: false,
      envelopeFormat: 'flat',
      eventId: correlationId,
      encounterId: chatId,
      eventType: 'manual.ping',
      observedAt: occurredAt,
      territoryId: 'control',
      mapRevision: 1,
      provenance: 'control',
      qualityFlags: [],
      scenario: 'manual_ping',
      slotObservations: [],
      primarySlot: null,
      rawViolationTypes: [],
      normalizedViolationType: null,
      plateFormatted: null,
      rawPlate: null,
      photos: [],
      warnings,
    };
  }

  // Control Message 2: delivery.receipt
  if (messageType === 'delivery.receipt') {
    return {
      messageId,
      chatId,
      correlationId,
      messageType,
      contractVersion,
      integrationClientId,
      occurredAt,
      hasCorrections: false,
      envelopeFormat: 'flat',
      eventId: String(payloadObj.receivedMessageId || correlationId),
      encounterId: chatId,
      eventType: 'delivery.receipt',
      observedAt: String(payloadObj.receivedAt || occurredAt),
      territoryId: 'control',
      mapRevision: 1,
      provenance: 'control',
      qualityFlags: [],
      scenario: 'delivery_receipt',
      slotObservations: [],
      primarySlot: null,
      rawViolationTypes: [],
      normalizedViolationType: null,
      plateFormatted: null,
      rawPlate: null,
      photos: [],
      receipt: {
        receivedMessageId: payloadObj.receivedMessageId ? String(payloadObj.receivedMessageId) : undefined,
        disposition: payloadObj.disposition ? String(payloadObj.disposition) : undefined,
        errorCode: payloadObj.errorCode != null ? String(payloadObj.errorCode) : null,
        receivedAt: payloadObj.receivedAt ? String(payloadObj.receivedAt) : occurredAt,
        causationId: data.causationId ? String(data.causationId) : undefined,
      },
      warnings,
    };
  }

  const isWrapped = Boolean(payloadObj.original && typeof payloadObj.original === 'object');
  const original = (isWrapped ? payloadObj.original : payloadObj) as RmsObservationBody;
  const corrections = (
    payloadObj.corrections && typeof payloadObj.corrections === 'object'
      ? payloadObj.corrections
      : null
  ) as Partial<RmsObservationBody> | null;

  // Validate vehicle field types BEFORE merging so invalid correction overrides (e.g. region: 123) are caught explicitly
  validateVehicleFields(original.vehicle, isWrapped ? 'payload.original' : 'payload');
  if (corrections?.vehicle) {
    validateVehicleFields(corrections.vehicle, 'payload.corrections');
  }

  const { merged, hasCorrections } = mergeObservationCorrections(original, corrections);

  const slotObservations = Array.isArray(merged.slotObservations)
    ? merged.slotObservations.filter((s) => s && typeof s.slotId === 'string' && s.slotId.trim().length > 0)
    : [];

  const zoneObservation =
    merged.zoneObservation && typeof merged.zoneObservation === 'object' && merged.zoneObservation.zoneId
      ? {
          zoneId: String(merged.zoneObservation.zoneId),
          parkingState: merged.zoneObservation.parkingState
            ? String(merged.zoneObservation.parkingState)
            : undefined,
          bindingStatus: merged.zoneObservation.bindingStatus
            ? String(merged.zoneObservation.bindingStatus)
            : undefined,
        }
      : undefined;

  if (slotObservations.length === 0 && !zoneObservation) {
    throw new RmsContractValidationError(
      'RMS observation payload must include either slotObservations[] with slotId or zoneObservation with zoneId.',
      'MISSING_LOCATION_BINDING',
      'slotObservations',
      422
    );
  }

  // Track helpful spec warnings for RMS feedback
  if (!isWrapped) {
    warnings.push('Legacy flat payload format (missing payload.original wrapper)');
  }
  for (const s of slotObservations) {
    if (/^[A-Z]+_0\d+$/i.test(s.slotId.trim())) {
      warnings.push(
        `Zero-padded slotId "${s.slotId}" normalized to "${normalizeRmsSlotCanonical(s.slotId)}"`
      );
    }
  }
  if (merged.vehicle && (merged.vehicle.region === null || merged.vehicle.country === null)) {
    warnings.push('Vehicle region/country is null; stored plate without emirate prefix');
  }
  if (merged.vehicle?.vehicleBBox && !merged.vehicle?.vehicle_bbox) {
    warnings.push('Pixel-space vehicleBBox/plateBBox sent instead of geo vehicle_bbox');
  }

  const primarySlot = slotObservations[0] || null;
  const rawViolationTypes = Array.isArray(merged.violationTypes)
    ? merged.violationTypes.map(String)
    : [];
  const occupancyLower = primarySlot ? String(primarySlot.occupancy || '').toLowerCase() : '';
  const eventTypeLower = String(merged.eventType || 'observation').toLowerCase();
  const effectiveParkingState = String(
    primarySlot?.parkingState || zoneObservation?.parkingState || ''
  ).toLowerCase();

  if (
    messageType === 'violation.submitted' &&
    hasCorrections &&
    eventTypeLower === 'observation' &&
    rawViolationTypes.length === 0
  ) {
    warnings.push(
      'Envelope messageType is "violation.submitted" but corrections downgraded eventType to "observation" with empty violationTypes'
    );
  }
  if (
    messageType === 'nonpayment.submitted' &&
    rawViolationTypes.some((v) => v !== 'non_payment')
  ) {
    warnings.push(
      `Envelope messageType is "nonpayment.submitted" while carrying non-payment violationTypes (${rawViolationTypes.join(', ')})`
    );
  }
  if (rawViolationTypes.includes('multi_slot_occupation') || rawViolationTypes.includes('multiple_slots')) {
    warnings.push(
      `Multi-slot violation code "${rawViolationTypes.find((v) => /multi/.test(v))}" across ${slotObservations.length} slots`
    );
  }

  let scenario: NormalizedRmsMessage['scenario'];
  if (primarySlot && occupancyLower === 'free') {
    scenario = 'departure';
  } else if (!primarySlot && effectiveParkingState === 'moving' && rawViolationTypes.length === 0) {
    scenario = 'moving_observation';
  } else if (eventTypeLower === 'violation_candidate' || rawViolationTypes.length > 0) {
    scenario = 'violation_candidate';
  } else {
    scenario = 'arrival_observation';
  }

  const { plateFormatted, rawPlate, normalizedRegion } = formatRmsPlate(merged.vehicle);
  const corners = Array.isArray(merged.vehicle?.vehicle_bbox?.corners)
    ? merged.vehicle!.vehicle_bbox!.corners!
        .map((c) => ({
          lat: Number(c.lat),
          lng: Number(c.lng ?? c.lon),
        }))
        .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng))
    : undefined;

  const vehicleBbox = corners && corners.length >= 3 ? corners : undefined;
  const vehicleBboxCenter =
    vehicleBbox && vehicleBbox.length > 0
      ? {
          lat: +(vehicleBbox.reduce((a, p) => a + p.lat, 0) / vehicleBbox.length).toFixed(6),
          lng: +(vehicleBbox.reduce((a, p) => a + p.lng, 0) / vehicleBbox.length).toFixed(6),
        }
      : undefined;

  const observedAt = merged.observedAt || occurredAt;
  const eventId = merged.eventId || correlationId || `rms-${Date.now()}`;
  const encounterId = merged.encounterId || chatId || eventId;
  const resolvedMessageType =
    messageType || (scenario === 'violation_candidate' ? 'violation.submitted' : 'nonpayment.submitted');
  const photos = Array.isArray(merged.photos) ? merged.photos.filter(Boolean) : [];

  return {
    messageId,
    chatId,
    correlationId,
    messageType: resolvedMessageType,
    contractVersion,
    integrationClientId,
    occurredAt,
    hasCorrections,
    envelopeFormat: isWrapped ? 'wrapped' : 'flat',
    eventId,
    encounterId,
    eventType: String(merged.eventType || 'observation'),
    observedAt,
    territoryId: String(merged.territoryId || 'moscow-pilot'),
    zoneId: merged.zoneId
      ? String(merged.zoneId)
      : zoneObservation?.zoneId
        ? String(zoneObservation.zoneId)
        : undefined,
    mapRevision: Number(merged.mapRevision ?? 1),
    provenance: String(merged.provenance || 'live'),
    qualityFlags: Array.isArray(merged.qualityFlags) ? merged.qualityFlags.map(String) : [],
    operatorReview: merged.operatorReview ? String(merged.operatorReview) : undefined,
    inspectionRequestId: merged.inspectionRequestId ? String(merged.inspectionRequestId) : undefined,
    scenario,
    slotObservations,
    primarySlot,
    zoneObservation,
    rawViolationTypes,
    normalizedViolationType: normalizeRmsViolationType(rawViolationTypes),
    plateFormatted,
    rawPlate,
    country: typeof merged.vehicle?.country === 'string' ? merged.vehicle.country : undefined,
    region: normalizedRegion || (typeof merged.vehicle?.region === 'string' ? merged.vehicle.region : undefined),
    identityStatus: merged.vehicle?.identityStatus
      ? String(merged.vehicle.identityStatus)
      : undefined,
    vehicleBbox,
    vehicleBboxCenter,
    photos,
    photo: photos.length > 0 ? photos[0] : undefined,
    warnings,
  };
}
