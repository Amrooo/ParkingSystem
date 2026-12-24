export type SpaceType = 'Standard' | 'Premium' | 'POD' | 'EV' | 'Loading' | 'Restricted';

export type SpaceStatus =
  | 'free'
  | 'occupied'
  | 'awaiting_review'
  | 'violation'
  | 'unknown';

export type PaymentCompliance = 'paid' | 'permit' | 'grace_period' | 'expired' | 'unpaid' | 'na';

export type EntityType =
  | 'Government Authority'
  | 'Municipality'
  | 'Real Estate Developer'
  | 'Free Zone'
  | 'Private Operator';

export interface ParkingEntity {
  id: string;
  code: string;
  name: string;
  nameAr?: string;
  type: EntityType;
  revenueSharePct: number;
  contactEmail?: string;
  colorHex: string;
  createdAt?: string;
}

export interface ParkingArea {
  id: string;
  code: string;
  name: string;
  nameAr?: string;
  district: string;
  address?: string;
  entityId?: string;
  entityName?: string;
  lat: number;
  lng: number;
  polygon?: Array<{ lat: number; lng: number }>;
  isCustom?: boolean;
  allowedPermitTypes?: Array<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>;
  parkingMode?: 'open' | 'closed';
  operatingHoursPerDay?: number;
  requiredScansPerDay?: number;
  createdAt?: string;
}

export interface ZoneGpkgVectorFeature {
  kind: 'polygon' | 'polyline' | 'point';
  coords: Array<{ lat: number; lng: number }>;
  label?: string;
  props?: Record<string, string | number | boolean>;
}

export interface ZoneGpkgLayer {
  tableName: string;
  geometryType: string;
  featureCount: number;
  srsId: number;
  crsLabel: string;
  role: 'boundary' | 'slots' | 'cameras' | 'aisles' | 'mixed';
  colorHex: string;
  columns: string[];
  features: ZoneGpkgVectorFeature[];
}

export interface ParkingZone {
  id: string;
  code: string;
  name: string;
  areaId?: string;
  areaName?: string;
  category: 'Standard' | 'Premium' | 'Commercial' | 'EV & POD';
  tariffPeakAed: number;
  tariffOffPeakAed: number;
  maxDurationHours: number;
  gracePeriodMinutes: number;
  bounds: { x: number; y: number; w: number; h: number };
  lat?: number;
  lng?: number;
  address?: string;
  entityId?: string;
  entityName?: string;
  entityType?: EntityType;
  polygon?: Array<{ lat: number; lng: number }>;
  bayMix?: {
    standard: number;
    ev: number;
    pod: number;
    premium: number;
    loading: number;
  };
  footprintAreaSqm?: number;
  gpkgLayers?: ZoneGpkgLayer[];
  isCustom?: boolean;
  allowedPermitTypes?: Array<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>;
  parkingMode?: 'open' | 'closed';
  operatingHoursPerDay?: number;
  requiredScansPerDay?: number;
  createdAt?: string;
  createdBy?: string;
}

export interface ParkingSpace {
  id: string;
  code: string;
  zoneId: string;
  type: SpaceType;
  status: SpaceStatus;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  lat?: number;
  lng?: number;
  plate: string | null;
  vehicleType: string | null;
  motionState: 'stationary' | 'moving' | 'empty';
  paymentStatus: PaymentCompliance;
  lastObservedAt: string;
  sourceSystem: 'RMS' | 'Camera' | 'ANPR' | 'Sensor';
  sourceId: string;
  confidence: number;
  rmsSlotId?: string;
  vehicleBbox?: Array<{ lat: number; lng: number }>;
  photoUrl?: string;
}

export interface RobotUnit {
  id: string;
  name: string;
  model: string;
  status: 'patrolling' | 'reinspecting' | 'standby' | 'charging' | 'offline';
  zoneId: string;
  x: number;
  y: number;
  headingDeg: number;
  battery1: number;
  battery2: number;
  speedMps: number;
  lidarModel: string;
  gpsFix: 'RTK-Fixed' | '3D-Fix' | 'Degraded';
  computeModule: string;
  lteSignalDbm: number;
  currentTask: string;
  targetSpaceId: string | null;
  feedImage: string;
  lastHeartbeat: string;
}

export interface CameraUnit {
  id: string;
  name: string;
  kind: 'Fixed ANPR' | 'PTZ Dome' | 'Vehicle-Mounted' | 'Facility Entry';
  zoneId: string;
  areaId?: string;
  x: number;
  y: number;
  lat?: number;
  lng?: number;
  status: 'online' | 'degraded' | 'maintenance' | 'offline';
  fps: number;
  bitrateKbps: number;
  resolution?: string;
  streamProtocol?: 'RTSP' | 'HLS' | 'WebRTC' | 'HTTP-MJPEG';
  streamUrl?: string;
  vendor?: string;
  anprEnabled: boolean;
  coveredSpaces: string[];
  feedImage: string;
  lastFrameAt: string;
}

export interface IncomingGisSlotFeature {
  code: string;
  type: ParkingSpace['type'];
  lat: number;
  lng: number;
  polygon?: Array<{ lat: number; lng: number }>;
  rulesNote?: string;
}

export interface IncomingGisLayerSummary {
  name: string;
  kind: 'parking_slots' | 'restricted_areas' | 'zones' | 'roads' | 'barriers' | 'other';
  featureCount: number;
  rulesApplied?: string;
}

export interface IncomingGisArea {
  id: string;
  sourceEntityId: string;
  sourceEntityName: string;
  sourceVendor: string;
  areaName: string;
  areaNameAr?: string;
  areaCode: string;
  zoneCode: string;
  emirate: string;
  mapRevision: number;
  receivedAt: string;
  status: 'pending_activation' | 'activated' | 'rejected';
  activatedAt?: string;
  activatedBy?: string;
  activatedAreaId?: string;
  activatedZoneId?: string;
  selectedConfigId?: string;
  selectedEntityId?: string;
  centerLat: number;
  centerLng: number;
  boundary?: Array<{ lat: number; lng: number }>;
  gpkgFilename?: string;
  gpkgLayers?: ZoneGpkgLayer[];
  layers: IncomingGisLayerSummary[];
  slots: IncomingGisSlotFeature[];
  bayMix: {
    standard: number;
    pod: number;
    ev: number;
    premium: number;
    restricted: number;
  };
  notes?: string;
}

export interface AnprRead {
  id: string;
  rawPlate: string;
  correctedPlate: string | null;
  confidence: number;
  exactMatchVerified: boolean;
  sourceType: 'Camera' | 'Robot' | 'Mobile Vehicle';
  sourceId: string;
  zoneId: string;
  spaceId: string | null;
  vehicleType: string;
  paymentCheck: 'Active Session' | 'Valid Permit' | 'Not Found' | 'Restricted Zone';
  timestamp: string;
  imageUrl: string;
}

export interface InspectionObservation {
  timestamp: string;
  sourceType: 'Robot' | 'Camera' | 'Mobile Vehicle';
  sourceId: string;
  plate: string;
  confidence: number;
  imageUrl: string;
  note: string;
  sha256?: string;
  facesMasked?: boolean;
}

export interface CaseCommunicationMessage {
  id: string;
  senderName: string;
  senderRole: 'admin' | 'ops' | 'inspector' | 'system';
  message: string;
  timestamp: string;
}

export interface CaseLifecycleEvent {
  id: string;
  action: string;
  actor: string;
  actorRole: 'admin' | 'ops' | 'inspector' | 'system' | 'customer';
  stage?: InspectionCase['stage'];
  details?: string;
  timestamp: string;
}

export interface InspectionCase {
  id: string;
  spaceId: string;
  zoneId: string;
  plate: string;
  rawPlate: string;
  violationType:
    | 'Non-payment'
    | 'Overstay'
    | 'POD misuse'
    | 'EV non-charging'
    | 'Restricted zone'
    | 'Double parking';
  stage:
    | 'initial_capture'
    | 'system_recheck_5m'
    | 'robot_reinspect_10m'
    | 'awaiting_review'
    | 'returned'
    | 'disputed'
    | 'confirmed'
    | 'rejected'
    | 'deferred';
  graceRemainingSec: number;
  initialObservation: InspectionObservation;
  repeatObservation: InspectionObservation | null;
  paymentCheckSummary: string;
  assignedRobotId: string | null;
  decisionBy: string | null;
  decisionAt: string | null;
  notes: string | null;
  reviewRounds?: number;
  returnReason?: string | null;
  returnedAt?: string | null;
  returnedBy?: string | null;
  resubmittedAt?: string | null;
  disputedAt?: string | null;
  disputedBy?: string | null;
  disputeReason?: string | null;
  appealRef?: string | null;
  appealAttachments?: Array<{ name: string; dataUrl: string; uploadedAt: string }>;
  confidenceGateReview?: boolean;
  towingRequired?: boolean;
  towingDelayHours?: number | null;
  violationCode?: string | null;
  violationProcedure?: string | null;
  towPolicy?: ViolationProcedurePolicy | null;
  requiresHolderRequest?: boolean;
  addsParkingFees?: boolean;
  exceptionReason?: string | null;
  fineAed?: number;
  settlementStatus?: 'unpaid' | 'paid_early' | 'paid_full' | 'waived';
  settledAt?: string | null;
  settledAmountAed?: number;
  communications?: CaseCommunicationMessage[];
  lifecycleLog?: CaseLifecycleEvent[];
  rmsMeta?: {
    messageId?: string;
    encounterId?: string;
    eventId?: string;
    integrationClientId?: string;
    contractVersion?: string;
    territoryId?: string;
    mapRevision?: number;
    operatorReview?: string;
    rawViolationTypes?: string[];
    provenance?: string;
    closedReason?: 'departed' | 'paid' | 'manual';
    departedAt?: string;
  };
  anprVerification?: {
    verifiedAt: string;
    emirateCode: string;
    emirateName: string;
    formattedPlate: string;
    confidence: number;
    vehicleMakeModel?: string;
    vehicleBodyType?: string;
    vehicleColor?: string;
    vehicleConfidence?: number;
    arabicTextDetected?: string;
    reasoning?: string;
    previousPlate?: string;
    mismatchDetected?: boolean;
    applied?: boolean;
  };
}

export interface ZoneConfigOverride {
  tariffPeakAed: number;
  tariffOffPeakAed: number;
  maxDurationHours: number;
  gracePeriodMinutes: number;
  evSurchargePct: number;
  operatingHours?: string;
  inspectorRoundsPerDay?: number;
  patrolRoundsPerDay?: number;
  robotRoundsPerDay?: number;
  droneRoundsPerDay?: number;
}

export interface InspectorLibraryItem {
  id: string;
  title: string;
  titleAr: string;
  category: 'SOP' | 'Directive' | 'Safety' | 'Tariff Update';
  body: string;
  bodyAr: string;
  sender: string;
  createdAt: string;
  priority: 'normal' | 'high';
  readBy: string[];
}

export interface InspectorDirectChatMessage {
  id: string;
  channel: 'ops' | 'support';
  inspectorId: string;
  senderRole: 'inspector' | 'ops' | 'support';
  senderName: string;
  text: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  isWalkieTalkie?: boolean;
  createdAt: string;
}

export interface UnitScanRoundCoverage {
  unitType: 'inspector' | 'patrol' | 'robot' | 'drone';
  targetRoundsPerDay: number;
  completedRoundsToday: number;
  currentRoundCoveragePct: number;
  dailyProgressPct: number;
  scannedSlotsInRound: number;
  totalParkableSlots: number;
  active: boolean;
}

export interface InspectorSlotScanLog {
  id: string;
  inspectorId: string;
  inspectorName: string;
  areaId?: string;
  areaName?: string;
  zoneId: string;
  zoneCode?: string;
  zoneName?: string;
  spaceId: string;
  spaceType: string;
  slotStatus: string;
  plate?: string | null;
  lat?: number;
  lng?: number;
  scannedAt: string;
}

export type ViolationProcedurePolicy =
  | 'immediate'
  | 'after_hours'
  | 'after_3d_plus_24h_notice'
  | 'abandoned_7d_plus_15d_notice'
  | 'add_unpaid_fees'
  | 'unspecified';

export type ViolationCategory =
  | 'ticket_permit'
  | 'duration_bay'
  | 'obstruction'
  | 'safety_priority'
  | 'reserved_holder'
  | 'abandoned_plates'
  | 'barrier_fraud';

export interface ViolationRuleConfig {
  code: string;
  itemNumber: number;
  titleAr: string;
  titleEn: string;
  fineAed: number;
  category: ViolationCategory;
  towPolicy: ViolationProcedurePolicy;
  towDelayHours?: number;
  noticeAfterDays?: number;
  towAfterNoticeHours?: number;
  towAfterNoticeDays?: number;
  procedureAr: string;
  procedureEn: string;
  addsParkingFees?: boolean;
  requiresHolderRequest?: boolean;
  zeroGrace: boolean;
  enabled: boolean;
  linkedViolationType: InspectionCase['violationType'];
  sourceNote?: string;
}

export interface ParkingSystemConfig {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  updatedBy: string;
  defaultAdminLanguage: 'en' | 'ar' | 'ur' | 'ru';
  zoneConfigs: Record<string, ZoneConfigOverride>;
  fines: {
    nonPaymentAed: number;
    overstayAed: number;
    podMisuseAed: number;
    evNonChargingAed: number;
    restrictedZoneAed: number;
    repeatOffenderMultiplier: number;
    earlyPaymentDiscountPct: number;
  };
  violationPresetName?: string;
  violationCatalog?: ViolationRuleConfig[];
  enforcement: {
    initialGraceMin: number;
    systemRecheckMin: number;
    robotReinspectMin: number;
    anprConfidenceThresholdPct: number;
    autoDispatchRobotOnUnpaid: boolean;
    autoConfirmRestrictedZone: boolean;
    speedPatrolMps: number;
    batteryReturnThresholdPct: number;
  };
  operations: {
    peakStartHour: number;
    peakEndHour: number;
    vatPct: number;
    serviceFeeAed: number;
    towingFeesAed?: {
      towing: number;
      battery: number;
      tire: number;
      fuel: number;
      lockout: number;
    };
    targetOccupancyCeilingPct: number;
    dynamicGuidanceEnabled: boolean;
    nightFreeParking: boolean;
  };
}

export interface PaymentPermitRecord {
  id?: string;
  referenceId?: string;
  driverId?: string | null;
  plate: string;
  type: 'Active Session' | 'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'POD Permit' | 'Company Permit' | 'EV Pass';
  zoneId: string;
  validUntil: string;
  status: 'active' | 'expired' | 'pending_review' | 'rejected' | 'returned';
  autoRenew?: boolean;
  checkedOutAt?: string | null;
  totalPaidAed?: number;
  attachments?: Array<{ name: string; dataUrl: string; uploadedAt: string }>;
  submittedAt?: string | null;
  reviewNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface IntegrationConnector {
  id: string;
  system: 'RMS' | 'Cameras' | 'ANPR' | 'Payments';
  name: string;
  protocol: string;
  inboundEndpoint: string;
  outboundEndpoint: string;
  status: 'connected' | 'degraded' | 'disconnected';
  eventsPerMin: number;
  lastPayloadAt: string;
  errorCount: number;
}

export interface HubEvent {
  id: string;
  timestamp: string;
  source: 'RMS' | 'Cameras' | 'ANPR' | 'PMS Hub' | 'Payments';
  direction: 'inbound' | 'outbound' | 'internal';
  eventType: string;
  summary: string;
  payload: Record<string, unknown>;
  severity: 'info' | 'warning' | 'critical';
}

export interface ZoneAnalyticsSummary {
  zoneId: string;
  code: string;
  name: string;
  category: ParkingZone['category'];
  entityId: string;
  entityName: string;
  entityType: EntityType;
  entityColorHex: string;
  revenueSharePct: number;
  totalBays: number;
  freeBays: number;
  paidBays: number;
  graceBays: number;
  violationBays: number;
  occupancyPct: number;
  evBays: number;
  podBays: number;
  premiumBays: number;
  loadingBays: number;
  estimatedDailyRevenueAed: number;
  entityShareAed: number;
  operatorShareAed: number;
  avgConfidencePct: number;
}

export interface EntityAnalyticsSummary {
  entityId: string;
  code: string;
  name: string;
  nameAr?: string;
  type: EntityType;
  colorHex: string;
  revenueSharePct: number;
  zoneCount: number;
  totalBays: number;
  occupiedBays: number;
  freeBays: number;
  violationBays: number;
  occupancyPct: number;
  dailyGrossRevenueAed: number;
  entityPayoutAed: number;
  operatorNetAed: number;
  openCasesCount: number;
}

export interface HubAnalytics {
  occupancyRatePct: number;
  occupancyDetectionAccuracy: number;
  stationaryClassificationAccuracy: number;
  spaceAssignmentAccuracy: number;
  anprExactMatchRate: number;
  anprTotalReads: number;
  anprRawCorrect: number;
  inspectionCoveragePct: number;
  dailyRevenueAed: number;
  occupancyTrend: Array<{ time: string; occupancyPct: number; targetPct: number }>;
  operatorAudit: Array<{
    id: string;
    operator: string;
    action: string;
    caseId: string;
    timestamp: string;
  }>;
  zoneAnalytics?: ZoneAnalyticsSummary[];
  entityAnalytics?: EntityAnalyticsSummary[];
}

export interface PaidPlateEntry {
  reference: string;
  plate: string;
  zoneId: string;
  validFrom: string;
  validUntil: string;
  source: 'manual' | 'csv' | 'api' | 'driver_app';
  provider?: string;
  amountAed?: number;
  note?: string;
  status: 'active' | 'expired' | 'cancelled';
  createdAt: string;
  createdBy: string;
}

export interface PlateStatusResult {
  plate: string;
  zoneId: string;
  status: 'paid' | 'permit' | 'free' | 'grace' | 'unpaid' | 'violation';
  compliant: boolean;
  zeroGrace: boolean;
  source?: 'session' | 'permit' | 'paid_register';
  provider?: string;
  reference?: string;
  validUntil?: string;
  expiredAt?: string;
  elsewhereZoneId?: string;
  elsewhereZoneCode?: string;
  fineType?: InspectionCase['violationType'];
  summary: string;
  checkedAt: string;
}

export type AnprUaeEmirateCode = 'AD' | 'DXB' | 'SHJ' | 'AJM' | 'RAK' | 'FUJ' | 'UAQ';
export type AnprPlateCategory = 'private' | 'taxi' | 'commercial' | 'export' | 'motorcycle';

export interface AnprLearningSample {
  id: string;
  rawPlate: string;
  finalPlate: string;
  emirate: AnprUaeEmirateCode;
  category: AnprPlateCategory;
  wasCorrected: boolean;
  confidence?: number;
  source: 'case_review' | 'teach_panel' | 'field_inspector' | 'scanner';
  actor: string;
  caseId?: string;
  imageUrl?: string;
  createdAt: string;
}

export interface AnprLearningSummary {
  totalSamples: number;
  confirmedCount: number;
  correctedCount: number;
  exactMatchPct: number;
  curriculumPct: number;
  confidenceReviewThresholdPct: number;
  nextTarget: {
    emirate: AnprUaeEmirateCode;
    category: AnprPlateCategory;
    count: number;
    target: number;
  } | null;
  matrix: Array<{
    emirate: AnprUaeEmirateCode;
    cells: Array<{
      emirate: AnprUaeEmirateCode;
      category: AnprPlateCategory;
      count: number;
      target: number;
    }>;
  }>;
  recentSamples: AnprLearningSample[];
  externalEngine: {
    configured: boolean;
    reachable: boolean;
    lastCheckedAt: string | null;
    version?: string;
    model?: string;
  };
  nativeOnnx?: {
    emirateOnnxLoaded: boolean;
    emirateOnnxClasses: string[];
    visualDesignMemoryCount: number;
  };
}

export interface CityIntelligenceSummary {
  generatedAt: string;
  totalDailyLeakageAed: number;
  monthlyProjectedLeakageAed: number;
  heatmap: Array<{
    day: string;
    hours: Array<{ hour: number; occupancyPct: number }>;
  }>;
  forecast24h: Array<{
    hourLabel: string;
    predictedOccupancyPct: number;
    historicalAvgPct: number;
  }>;
  revenueLeakageByZone: Array<{
    zoneId: string;
    zoneCode: string;
    zoneName: string;
    occupancyPct: number;
    unpaidBays: number;
    unpaidPct: number;
    estimatedDailyLeakageAed: number;
  }>;
  pricingRecommendations: Array<{
    zoneId: string;
    zoneCode: string;
    zoneName: string;
    occupancyPct: number;
    currentPeakAed: number;
    suggestedPeakAed: number;
    direction: 'increase' | 'decrease';
    deltaLabel: string;
  }>;
  enforcementHotspots: Array<{
    zoneId: string;
    zoneCode: string;
    zoneName: string;
    totalCases: number;
    confirmedCases: number;
    pendingCases: number;
    violationRatePct: number;
  }>;
}

export interface FieldFollowUp {
  id: string;
  caseId?: string;
  plate: string;
  zoneId: string;
  spaceId: string;
  inspector: string;
  openedAt: string;
  dueAt: string;
  status: 'open' | 'cleared' | 'cited' | 'expired';
  note?: string;
  initialPhotoUrl?: string;
  reinspectPhotoUrl?: string;
  vehiclePresent?: boolean;
}

export interface RmsInspectionRequest {
  requestId: string;
  zoneId: string;
  spaceId: string;
  plate?: string;
  caseId?: string;
  reason: string;
  status: 'pending' | 'acknowledged' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  createdAt: string;
  dueAt?: string;
  acknowledgedAt?: string;
  completedAt?: string;
  robotId?: string;
}

export interface DriverNotice {
  id: string;
  driverId?: string | null;
  plate: string;
  caseId?: string | null;
  receiptId?: string | null;
  kind: 'fine_issued' | 'fine_cancelled' | 'appeal_received' | 'appeal_upheld' | 'appeal_approved' | 'refund_issued' | 'permit_activated' | 'permit_review';
  title: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
}

export interface OpsRecommendation {
  id: string;
  kind: 'divert' | 'patrol' | 'maintenance' | 'appeals' | 'ok';
  severity: 'critical' | 'warning' | 'info' | 'ok';
  zoneId?: string | null;
  zoneCode?: string | null;
  targetZoneCode?: string | null;
  title: string;
  detail: string;
  actionable?: boolean;
}

export interface Plate360LookupResult {
  query: string;
  canonicalPlate: string;
  checkedAt: string;
  liveStatus: PlateStatusResult;
  anprReads: AnprRead[];
  cases: InspectionCase[];
  paymentsPermits: PaymentPermitRecord[];
  paidPlates: PaidPlateEntry[];
  fieldFollowUps: FieldFollowUp[];
  receipts: DriverReceipt[];
  notices: DriverNotice[];
}

export interface JourneyRunStep {
  step: number;
  title: string;
  status: 'done' | 'skipped' | 'action_required';
  detail: string;
  timestamp: string;
  refId?: string;
}

export type UserRole = 'admin' | 'ops' | 'owner' | 'driver' | 'inspector' | 'towing_manager';

export interface AuthSessionUser {
  id: string;
  email: string;
  fullName: string;
  fullNameAr: string;
  role: UserRole;
  roleTitle: string;
  roleTitleAr: string;
  department: string;
  inspectorId?: string;
  driverId?: string;
  defaultRoute: string;
}

export interface FieldInspectorUnit {
  id: string;
  email: string;
  name: string;
  nameAr: string;
  fullName?: string;
  fullNameAr?: string;
  status: 'available' | 'busy' | 'break' | 'off_duty';
  areaId?: string;
  zoneId?: string;
  lat: number;
  lng: number;
  activeIncidentId?: string | null;
  completedToday: number;
  lastGpsAt: string;
  lastUpdatedAt?: string;
  isLoggedIn?: boolean;
}

export interface PatrolUnit {
  id: string;
  name: string;
  plate: string;
  vehicleModel: string;
  driverName?: string;
  status: 'patrolling' | 'dispatched' | 'standby' | 'maintenance' | 'offline';
  zoneId: string;
  areaId?: string;
  batteryOrFuelPct: number;
  anprCameras: number;
  scansToday: number;
  lastPingAt: string;
}

export type IncidentStage = 'open' | 'dispatched' | 'assigned' | 'accepted' | 'en_route' | 'arrived' | 'closed';

export type IncidentOutcome = 'resolved' | 'fine_issued' | 'no_violation' | 'escalated';

export interface OpsIncident {
  id: string;
  type: 'unpaid_cluster' | 'pod_misuse' | 'obstruction' | 'camera_fault' | 'driver_dispute' | 'field_check';
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'dispatched' | 'in_progress' | 'closed';
  title: string;
  titleAr?: string;
  description: string;
  descriptionAr?: string;
  areaId?: string;
  zoneId: string;
  zoneCode?: string;
  zoneName?: string;
  spaceId?: string | null;
  plate?: string | null;
  lat: number;
  lng: number;
  stage: IncidentStage;
  assignedInspectorId?: string | null;
  assignedInspectorEmail?: string | null;
  assignedInspectorName?: string | null;
  assignedInspectorNameAr?: string | null;
  createdAt: string;
  dispatchedAt?: string | null;
  assignedAt?: string | null;
  acceptedAt?: string | null;
  enRouteAt?: string | null;
  arrivedAt?: string | null;
  closedAt?: string | null;
  outcome?: IncidentOutcome | null;
  closeNote?: string | null;
  closePhotoUrl?: string | null;
  closePhotoUrls?: string[];
  sitePhotoUrl?: string | null;
  linkedCaseId?: string | null;
  linkedViolationId?: string | null;
  taskActionType?: 'verify_vehicle' | 'check_empty' | 'pod_audit' | 'obstruction_clear' | 'site_patrol' | 'camera_sensor_check';
  taskChecklist?: string[];
}

export interface PartnerKeySummary {
  configured: boolean;
  source: 'env' | 'rotated' | 'unconfigured';
  prefix: string | null;
  rotatedAt: string | null;
  rotatedBy: string | null;
}

export interface AnprNightlyRetrainStatus {
  scheduledTime: string;
  lastRunAt: string;
  nextRunAt: string;
  status: 'waiting_for_lessons' | 'new_model_adopted' | 'current_model_better';
  lessonsQueued: number;
  minLessonsThreshold: number;
  currentAccuracyPct: number;
  targetAccuracyPct: number;
  summary: string;
  summaryAr: string;
}

export interface AnprTestResult {
  found: boolean;
  country: string;
  emirate: string;
  emirateConfirmed: boolean;
  code: string;
  number: string;
  category: string;
  fullPlate: string;
  confidence: number;
  bbox: { x: number; y: number; w: number; h: number } | null;
  expectedPlate?: string | null;
  matchStatus: 'match' | 'mismatch' | 'no_plate' | 'not_provided';
  reviewNotice?: string | null;
  engineMode: string;
  elapsedMs: number;
}

export interface JourneyRunResult {
  scenario: 'unpaid' | 'paid' | 'left' | 'pod_misuse' | 'multi_slot' | 'restricted_zone';
  plate: string;
  zoneId: string;
  zoneCode: string;
  spaceId: string;
  secondarySpaceId?: string | null;
  caseId: string | null;
  requestId: string | null;
  receiptId: string | null;
  fineAed?: number | null;
  canPayFine: boolean;
  steps: JourneyRunStep[];
}

export interface RegisteredVehicleRecord {
  plate: string;
  model: string;
  vehicleType: string;
  color: string;
  category: 'Standard' | 'EV' | 'POD';
  ownerId: string;
  ownerNameEn: string;
  ownerNameAr: string;
  ownerPhone?: string;
  ownerEmail?: string;
  unpaidFinesCount: number;
}

export interface ObservedVehiclePlateHistory {
  rawPlate: string;
  correctedPlate: string;
  correctedBy: string;
  correctedAt: string;
}

export interface ObservedVehicleRecord {
  id: string;
  plate: string;
  rawPlate?: string;
  plateCorrected: boolean;
  plateHistory: ObservedVehiclePlateHistory[];
  emirateCode?: string;
  vehicleModel?: string;
  zoneId: string;
  areaId?: string;
  spaceId: string;
  spaceType?: ParkingSpace['type'];
  status: 'paid' | 'grace' | 'under_review' | 'violation' | 'expired' | 'rejected' | 'departed';
  source: 'robot_rms' | 'field_inspector' | 'customer_app' | 'anpr_camera';
  sourceId?: string;
  confidence?: number;
  lowConfidenceException?: boolean;
  towingRequired?: boolean;
  photoUrl?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  freshness: 'fresh' | 'stale';
  scanCount: number;
  caseIds: string[];
  activeCaseId?: string;
  activeViolationType?: InspectionCase['violationType'];
  fineAed?: number;
  summary?: string;
}

export interface ParkingHubState {
  updatedAt: string;
  parkingAreas?: ParkingArea[];
  zones: ParkingZone[];
  entities?: ParkingEntity[];
  spaces: ParkingSpace[];
  registeredVehicles?: RegisteredVehicleRecord[];
  robots: RobotUnit[];
  cameras: CameraUnit[];
  anprReads: AnprRead[];
  cases: InspectionCase[];
  paymentsPermits: PaymentPermitRecord[];
  paidPlates?: PaidPlateEntry[];
  anprLearning?: AnprLearningSummary;
  anprNightlyStatus?: AnprNightlyRetrainStatus;
  cityIntelligence?: CityIntelligenceSummary;
  fieldFollowUps?: FieldFollowUp[];
  fieldInspectors?: FieldInspectorUnit[];
  patrolUnits?: PatrolUnit[];
  opsIncidents?: OpsIncident[];
  observedVehicles?: ObservedVehicleRecord[];
  incomingGisAreas?: IncomingGisArea[];
  partnerKeyMeta?: PartnerKeySummary;
  rmsInspectionRequests?: RmsInspectionRequest[];
  driverReceipts?: DriverReceipt[];
  driverNotices?: DriverNotice[];
  opsRecommendations?: OpsRecommendation[];
  connectors: IntegrationConnector[];
  events: HubEvent[];
  analytics: HubAnalytics;
  configs: ParkingSystemConfig[];
  activeConfigId: string;
}

export interface ScenarioInput {
  tariffDeltaPct: number;
  addedSpaces: number;
  evConversionCount: number;
  enableDynamicGuidance: boolean;
}

export interface ScenarioResult {
  projectedOccupancyPct: number;
  baselineOccupancyPct: number;
  projectedTurnover: number;
  baselineTurnover: number;
  projectedDailyRevenueAed: number;
  baselineDailyRevenueAed: number;
  trafficImpactPct: number;
  serviceLevelDeltaPct: number;
  recommendation: string;
}

export interface DriverVehicleLiveStatus {
  isParked: boolean;
  zoneId: string | null;
  zoneName: string | null;
  spaceId: string | null;
  bayType: SpaceType | null;
  paymentStatus: PaymentCompliance;
  paymentLabel: string;
  permitType: PaymentPermitRecord['type'] | null;
  validUntil: string | null;
  openCaseId: string | null;
  fineAed: number | null;
}

export interface DriverVehicle {
  id: string;
  plate: string;
  emirate: 'Abu Dhabi' | 'Dubai' | 'Sharjah' | 'Ajman' | 'Umm Al Quwain' | 'Ras Al Khaimah' | 'Fujairah';
  plateCode: string;
  plateNumber: string;
  model: string;
  vehicleType?: string;
  color: string;
  category: 'Standard' | 'EV' | 'POD';
  isDefault: boolean;
  ownerId?: string;
  ownerName?: string;
  ownerPhone?: string;
  liveStatus?: DriverVehicleLiveStatus;
}

export interface RegisteredDriverOption {
  id: string;
  fullName: string;
  fullNameAr: string;
  phone: string;
  vehicleCount: number;
  primaryPlate: string;
}

export interface DriverReceipt {
  id: string;
  kind: 'parking_booking' | 'parking_extension' | 'fine_settlement' | 'wallet_topup';
  title: string;
  plate: string | null;
  zoneId: string | null;
  spaceId: string | null;
  caseId: string | null;
  durationMinutes?: number;
  bookingMode?: 'now' | 'advance';
  startsAt?: string;
  subtotalAed: number;
  vatAed: number;
  totalAed: number;
  paymentMethod: 'Apple Pay' | 'Google Pay' | 'ParkPay Wallet' | 'Visa •• 4821' | 'UAE Visa / Mastercard' | 'SMS Parking';
  referenceCode: string;
  createdAt: string;
  refunded?: boolean;
  refundedAt?: string | null;
  refundReason?: string | null;
  refundRef?: string | null;
  driverId?: string | null;
}

export interface DriverTollExemption {
  id: string;
  plate: string;
  category: 'POD' | 'EV' | 'Senior Citizen' | 'Resident';
  status: 'Active' | 'Pending Review';
  validUntil: string;
  createdAt: string;
}

export interface DriverProfileSummary {
  id: string;
  fullName: string;
  fullNameAr: string;
  phone: string;
  email: string;
  uaePassVerified: boolean;
  walletBalanceAed: number;
  smsAlertsEnabled: boolean;
  autoRenewEnabled: boolean;
  autoTopUpEnabled?: boolean;
  autoTopUpThresholdAed?: number;
  autoTopUpAmountAed?: number;
  tollExemptions?: DriverTollExemption[];
}

export interface DriverBootstrapPayload {
  updatedAt: string;
  driver: DriverProfileSummary;
  vehicles: DriverVehicle[];
  registeredDrivers?: RegisteredDriverOption[];
  receipts: DriverReceipt[];
  notices?: DriverNotice[];
  unreadNoticeCount?: number;
  parkingAreas?: ParkingArea[];
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  cases: InspectionCase[];
  unreadFineCount?: number;
  paymentsPermits: PaymentPermitRecord[];
  activeConfig: ParkingSystemConfig;
}

export type PortalNotificationCategory =
  | 'dispatch'
  | 'grace_followup'
  | 'citation'
  | 'payment'
  | 'appeal'
  | 'robot'
  | 'system';

export type PortalNotificationSeverity = 'info' | 'warning' | 'urgent' | 'success';

export interface PortalNotification {
  id: string;
  createdAt: string;
  targetRoles: UserRole[];
  targetEmail?: string | null;
  targetInspectorId?: string | null;
  targetDriverId?: string | null;
  category: PortalNotificationCategory;
  severity: PortalNotificationSeverity;
  title: string;
  titleAr: string;
  message: string;
  messageAr: string;
  plate?: string | null;
  zoneId?: string | null;
  spaceId?: string | null;
  entityId?: string | null;
  readBy: string[];
}


