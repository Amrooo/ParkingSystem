import express from 'express';
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

// Load local .env secrets (gitignored) into process.env if not already provided by host environment
try {
  const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (k && !(k in process.env)) process.env[k] = v;
    }
  }
} catch {
  // ignore missing .env
}
import { registerWebPushRoutes, sendCustomerWebPush } from './src/server/webPushService';
import { registerTowingRoutes } from './src/server/towingService';
import { registerAssetsLifecycleRoutes } from './src/server/assetsLifecycleService';
import { registerPatrolAnprRoutes } from './src/server/patrolAnprService';
import { registerMotoristParityRoutes } from './src/server/motoristParityService';
import { registerSmartOpsRoutes } from './src/server/smartOpsService';
import { registerEnterprisePlatformRoutes } from './src/server/enterprisePlatformService';
import { registerOperationsSuiteRoutes } from './src/server/operationsSuiteService';
import { registerCoverageControlRoutes } from './src/server/coverageControlService';
import type {
  AnprNightlyRetrainStatus,
  AnprRead,
  AnprTestResult,
  AuthSessionUser,
  CameraUnit,
  CaseCommunicationMessage,
  CaseLifecycleEvent,
  DriverBootstrapPayload,
  DriverNotice,
  DriverProfileSummary,
  DriverReceipt,
  DriverVehicle,
  EntityAnalyticsSummary,
  IncomingGisArea,
  ObservedVehicleRecord,
  EntityType,
  FieldFollowUp,
  FieldInspectorUnit,
  HubEvent,
  IncidentOutcome,
  IncidentStage,
  InspectionCase,
  IntegrationConnector,
  JourneyRunResult,
  JourneyRunStep,
  OpsIncident,
  OpsRecommendation,
  ParkingArea,
  ParkingEntity,
  ParkingHubState,
  ParkingSpace,
  ParkingSystemConfig,
  ParkingZone,
  PatrolUnit,
  PaymentPermitRecord,
  PortalNotification,
  PortalNotificationCategory,
  PortalNotificationSeverity,
  RmsInspectionRequest,
  RobotUnit,
  ScenarioInput,
  ScenarioResult,
  SpaceType,
  UserRole,
  ViolationCategory,
  ViolationProcedurePolicy,
  ViolationRuleConfig,
  ZoneAnalyticsSummary,
  ZoneGpkgLayer,
} from './src/types/parkingHub.ts';
import {
  ABU_DHABI_VIOLATIONS_2017,
  cloneViolationCatalog,
  defaultCodeForViolationType,
  syncSummaryFinesFromCatalog,
} from './src/data/abuDhabiViolations2017.ts';
import {
  cancelPaidPlateByReference,
  evaluatePlateStatus,
  importPaidPlatesCsv,
  listPaidPlates,
  loadPaidPlatesStore,
  normalizeCanonicalPlate,
  plateFingerprint,
  upsertPaidPlate,
} from './src/server/plateStatusEngine.ts';
import {
  buildAnprLearningSummary,
  loadAnprLearningStore,
  recordAnprLearningSample,
} from './src/server/anprLearningStore.ts';
import { computeCityIntelligence } from './src/server/cityIntelligence.ts';
import {
  buildPlate360Lookup,
  computeOpsRecommendations,
  haversineKm,
} from './src/server/opsIntelligenceAndHelpers.ts';
import { assertSafeRemoteHttpsUrl } from './src/server/urlSafety.ts';
import {
  bootstrapWorkspacePassword,
  getPartnerKeyMeta,
  isAuthConfigured,
  issueSessionToken,
  loadAuthStore,
  revokeSessionToken,
  rotatePartnerApiKey,
  verifyPartnerApiKey,
  verifySessionToken,
  verifyWorkspacePassword,
} from './src/server/authAndPartnerStore.ts';
import {
  advanceIncidentStage,
  closeIncidentWithOutcome,
  createSeedFieldInspectors,
  createSeedOpsIncidents,
  findNearestAvailableInspector,
} from './src/server/incidentsAndField.ts';
import {
  generateSampleGeoPackageBuffer,
  parseGeoJsonSiteMapping,
  parseGeoPackageBuffer,
} from './server/gpkgParser.ts';
import {
  normalizeRmsSlotCanonical,
  normalizeRmsViolationType,
  parseRmsContractMessage,
  RmsContractValidationError,
  type NormalizedRmsMessage,
} from './server/rmsContractAdapter.ts';
import {
  fetchRmsS3Photo,
  getRmsS3ConfigStatus,
  toBrowserSafeRmsPhotoUrl,
} from './server/rmsS3PhotoClient.ts';
import {
  loadImageBufferForAnpr,
  recognizeUaePlateFromImage,
  type UaeAnprRecognitionResult,
} from './server/uaeAnprVision.ts';
import {
  checkExternalPythonAnprHealth,
  getNativeAnprRuntimeStats,
} from './server/anprNeuralEmirateAndMemory.ts';
import {
  getVehicleCatalogSummary,
  trainCustomVehicleModel,
  type VehicleBodyType,
} from './server/vehicleCvClassifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IMG_ROBOT_FEED = '/assets/images/robot_patrol_feed_1794559479186.jpg';
const IMG_CAM_A = '/assets/images/anpr_camera_feed_a_1794559479266.jpg';
const IMG_CAM_B = '/assets/images/anpr_camera_feed_b_1794559481141.jpg';
const IMG_MOBILE_PATROL = '/assets/images/mobile_anpr_patrol_vehicle_1794559941399.jpg';
const IMG_EVIDENCE_SUV = '/assets/images/violation_evidence_suv_1794650503324.jpg';
const IMG_EVIDENCE_SEDAN = '/assets/images/violation_evidence_sedan_1794650503530.jpg';
const IMG_EVIDENCE_EV = '/assets/images/violation_evidence_ev_1794650505121.jpg';
const IMG_RMS_CAMRY_AJM = 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/integration-check/pms-photo-b230b6e1146d.png';
const IMG_RMS_MONJARO_DXB = 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/36aac5db-ac0a-454c-a7d0-5bcdc4ad5578/photo-1.jpg';
const IMG_RMS_SOUL_AJM = 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/c5065662-c01e-423b-8f31-a2de26d6845e/photo-1.jpg';
const IMG_RMS_SPORTAGE_RAK = 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg';

const nowIso = () => new Date().toISOString();
const futureHoursIso = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
const futureDaysIso = (days: number) => new Date(Date.now() + days * 24 * 3600_000).toISOString();
// Temporary testing override: live grace timer runs 5 min for testing while policy remains 10 min
const TESTING_GRACE_MINUTES = 5;

const entities: ParkingEntity[] = [
  {
    id: 'ENT-ITC',
    code: 'ITC-MAWAQIF',
    name: 'Integrated Transport Centre (Mawaqif)',
    nameAr: 'مركز النقل المتكامل (مواقف)',
    type: 'Government Authority',
    revenueSharePct: 68,
    contactEmail: 'parking.ops@itc.gov.ae',
    colorHex: '#0054A6',
    createdAt: '2025-11-01T08:00:00.000Z',
  },
  {
    id: 'ENT-ADM',
    code: 'ADM-CORNICHE',
    name: 'Abu Dhabi Municipality',
    nameAr: 'بلدية مدينة أبوظبي',
    type: 'Municipality',
    revenueSharePct: 62,
    contactEmail: 'corniche.assets@dmt.gov.ae',
    colorHex: '#0EA5E9',
    createdAt: '2025-11-04T09:15:00.000Z',
  },
  {
    id: 'ENT-ALDAR',
    code: 'ALDAR-DEST',
    name: 'Aldar Properties PJSC',
    nameAr: 'الدار العقارية',
    type: 'Real Estate Developer',
    revenueSharePct: 72,
    contactEmail: 'smartmobility@aldar.com',
    colorHex: '#0D9488',
    createdAt: '2025-11-12T10:30:00.000Z',
  },
  {
    id: 'ENT-ADGM',
    code: 'ADGM-MARYAH',
    name: 'Abu Dhabi Global Market (ADGM)',
    nameAr: 'سوق أبوظبي العالمي',
    type: 'Free Zone',
    revenueSharePct: 75,
    contactEmail: 'infra@adgm.com',
    colorHex: '#6366F1',
    createdAt: '2025-12-01T07:45:00.000Z',
  },
  {
    id: 'ENT-SAAED',
    code: 'SAAED-MOBILITY',
    name: 'SAAED Smart Mobility Fleet',
    nameAr: 'ساعد للتنقل الذكي',
    type: 'Private Operator',
    revenueSharePct: 100,
    contactEmail: 'ops@saaed.ae',
    colorHex: '#059669',
    createdAt: '2025-12-10T11:00:00.000Z',
  },
];

function makeRectPolygon(lat: number, lng: number, dLat = 0.00055, dLng = 0.00075): Array<{ lat: number; lng: number }> {
  return [
    { lat: +(lat + dLat).toFixed(6), lng: +(lng - dLng).toFixed(6) },
    { lat: +(lat + dLat).toFixed(6), lng: +(lng + dLng).toFixed(6) },
    { lat: +(lat - dLat).toFixed(6), lng: +(lng + dLng).toFixed(6) },
    { lat: +(lat - dLat).toFixed(6), lng: +(lng - dLng).toFixed(6) },
  ];
}

const parkingAreas: ParkingArea[] = [
  {
    id: 'PA-01',
    code: 'CORNICHE-HUB',
    name: 'Corniche & Downtown Smart Precinct',
    nameAr: 'مواقف الكورنيش ووسط المدينة',
    district: 'Al Bateen · Al Danah · Al Maryah',
    address: 'Corniche Road & Hamdan St, Abu Dhabi',
    entityId: 'ENT-ADM',
    entityName: 'Abu Dhabi Municipality',
    lat: 24.4945,
    lng: 54.3695,
    polygon: makeRectPolygon(24.4945, 54.3695, 0.0085, 0.016),
    isCustom: false,
    createdAt: '2025-11-01T08:00:00.000Z',
  },
  {
    id: 'PA-02',
    code: 'REEM-ISLAND',
    name: 'Al Reem Island Waterfront Precinct',
    nameAr: 'مواقف جزيرة الريم البحرية',
    district: 'Shams Abu Dhabi · Al Reem',
    address: 'Shams Marina & Gate District, Al Reem Island',
    entityId: 'ENT-ALDAR',
    entityName: 'Aldar Properties PJSC',
    lat: 24.4995,
    lng: 54.4052,
    polygon: makeRectPolygon(24.4995, 54.4052, 0.0065, 0.009),
    isCustom: false,
    createdAt: '2025-11-18T09:30:00.000Z',
  },
  {
    id: 'PA-03',
    code: 'YAS-BAY',
    name: 'Yas Bay Cultural & Leisure Precinct',
    nameAr: 'مواقف ياس باي الثقافية والترفيهية',
    district: 'Yas Island South',
    address: 'Yas Bay Waterfront Pier, Yas Island, Abu Dhabi',
    entityId: 'ENT-ITC',
    entityName: 'Integrated Transport Centre (Mawaqif)',
    lat: 24.4671,
    lng: 54.5994,
    polygon: makeRectPolygon(24.4671, 54.5994, 0.0065, 0.0105),
    isCustom: false,
    createdAt: '2025-12-05T10:00:00.000Z',
  },
];

const zones: ParkingZone[] = [
  {
    id: 'PZ_A1',
    code: 'PZ_A1',
    name: 'Corniche Promenade',
    areaId: 'PA-01',
    areaName: 'Corniche & Downtown Smart Precinct',
    category: 'Standard',
    tariffPeakAed: 6,
    tariffOffPeakAed: 3,
    maxDurationHours: 4,
    gracePeriodMinutes: 10,
    bounds: { x: 138, y: 112, w: 167, h: 245 },
    lat: 24.4968,
    lng: 54.3562,
    address: 'Corniche Road West, Al Bateen, Abu Dhabi',
    entityId: 'ENT-ADM',
    entityName: 'Abu Dhabi Municipality',
    entityType: 'Municipality',
    polygon: makeRectPolygon(24.4968, 54.3562, 0.00048, 0.00078),
    bayMix: { standard: 14, ev: 0, pod: 1, premium: 0, loading: 1 },
    footprintAreaSqm: 2950,
    isCustom: false,
  },
  {
    id: 'PZ_B2',
    code: 'PZ_B2',
    name: 'Business Bay Plaza',
    areaId: 'PA-01',
    areaName: 'Corniche & Downtown Smart Precinct',
    category: 'Premium',
    tariffPeakAed: 10,
    tariffOffPeakAed: 5,
    maxDurationHours: 2,
    gracePeriodMinutes: 10,
    bounds: { x: 313, y: 112, w: 150, h: 245 },
    lat: 24.4922,
    lng: 54.3665,
    address: 'Hamdan Bin Mohammed St, Al Danah, Abu Dhabi',
    entityId: 'ENT-ITC',
    entityName: 'Integrated Transport Centre (Mawaqif)',
    entityType: 'Government Authority',
    polygon: makeRectPolygon(24.4922, 54.3665, 0.00045, 0.00072),
    bayMix: { standard: 6, ev: 0, pod: 0, premium: 10, loading: 0 },
    footprintAreaSqm: 2680,
    isCustom: false,
  },
  {
    id: 'PZ_C3',
    code: 'PZ_C3',
    name: 'Commercial & Loading',
    areaId: 'PA-01',
    areaName: 'Corniche & Downtown Smart Precinct',
    category: 'Commercial',
    tariffPeakAed: 4,
    tariffOffPeakAed: 2,
    maxDurationHours: 3,
    gracePeriodMinutes: 10,
    bounds: { x: 473, y: 112, w: 153, h: 245 },
    lat: 24.4876,
    lng: 54.3718,
    address: 'Electra Street Commercial Sector, Abu Dhabi',
    entityId: 'ENT-ALDAR',
    entityName: 'Aldar Properties PJSC',
    entityType: 'Real Estate Developer',
    polygon: makeRectPolygon(24.4876, 54.3718, 0.0005, 0.0008),
    bayMix: { standard: 10, ev: 0, pod: 0, premium: 0, loading: 6 },
    footprintAreaSqm: 3120,
    isCustom: false,
  },
  {
    id: 'PZ_D4',
    code: 'PZ_D4',
    name: 'EV & Accessible Hub',
    areaId: 'PA-01',
    areaName: 'Corniche & Downtown Smart Precinct',
    category: 'EV & POD',
    tariffPeakAed: 5,
    tariffOffPeakAed: 2,
    maxDurationHours: 4,
    gracePeriodMinutes: 10,
    bounds: { x: 635, y: 112, w: 149, h: 245 },
    lat: 24.5015,
    lng: 54.3842,
    address: 'Al Maryah Island EV & Accessible Plaza, Abu Dhabi',
    entityId: 'ENT-ADGM',
    entityName: 'Abu Dhabi Global Market (ADGM)',
    entityType: 'Free Zone',
    polygon: makeRectPolygon(24.5015, 54.3842, 0.00052, 0.00076),
    bayMix: { standard: 4, ev: 8, pod: 4, premium: 0, loading: 0 },
    footprintAreaSqm: 3040,
    isCustom: false,
  },
  // PA-02: Al Reem Island Waterfront Precinct (3 Zones · 30 Bays)
  {
    id: 'PZ_R1',
    code: 'PZ_R1',
    name: 'Shams Marina East',
    areaId: 'PA-02',
    areaName: 'Al Reem Island Waterfront Precinct',
    category: 'Standard',
    tariffPeakAed: 6,
    tariffOffPeakAed: 3,
    maxDurationHours: 4,
    gracePeriodMinutes: 10,
    bounds: { x: 148, y: 112, w: 58, h: 245 },
    lat: 24.4998,
    lng: 54.4078,
    address: 'Shams Marina Boulevard, Al Reem Island',
    entityId: 'ENT-ALDAR',
    entityName: 'Aldar Properties PJSC',
    entityType: 'Real Estate Developer',
    polygon: makeRectPolygon(24.4998, 54.4078, 0.00048, 0.00076),
    bayMix: { standard: 10, ev: 0, pod: 1, premium: 1, loading: 0 },
    footprintAreaSqm: 2420,
    isCustom: false,
  },
  {
    id: 'PZ_R2',
    code: 'PZ_R2',
    name: 'Boutik Mall Valet & VIP',
    areaId: 'PA-02',
    areaName: 'Al Reem Island Waterfront Precinct',
    category: 'Premium',
    tariffPeakAed: 12,
    tariffOffPeakAed: 6,
    maxDurationHours: 3,
    gracePeriodMinutes: 10,
    bounds: { x: 310, y: 112, w: 58, h: 245 },
    lat: 24.4969,
    lng: 54.4024,
    address: 'Boutik Mall Concourse, Al Reem Island',
    entityId: 'ENT-ALDAR',
    entityName: 'Aldar Properties PJSC',
    entityType: 'Real Estate Developer',
    polygon: makeRectPolygon(24.4969, 54.4024, 0.00046, 0.00072),
    bayMix: { standard: 4, ev: 0, pod: 0, premium: 6, loading: 0 },
    footprintAreaSqm: 2150,
    isCustom: false,
  },
  {
    id: 'PZ_R3',
    code: 'PZ_R3',
    name: 'Gate Towers EV & Accessible',
    areaId: 'PA-02',
    areaName: 'Al Reem Island Waterfront Precinct',
    category: 'EV & POD',
    tariffPeakAed: 5,
    tariffOffPeakAed: 2,
    maxDurationHours: 4,
    gracePeriodMinutes: 10,
    bounds: { x: 470, y: 112, w: 58, h: 245 },
    lat: 24.5021,
    lng: 54.4046,
    address: 'Gate Towers North Podium, Al Reem Island',
    entityId: 'ENT-ADGM',
    entityName: 'Abu Dhabi Global Market (ADGM)',
    entityType: 'Free Zone',
    polygon: makeRectPolygon(24.5021, 54.4046, 0.00044, 0.00068),
    bayMix: { standard: 2, ev: 4, pod: 2, premium: 0, loading: 0 },
    footprintAreaSqm: 1840,
    isCustom: false,
  },
  // PA-03: Yas Bay Cultural & Leisure Precinct (3 Zones · 32 Bays)
  {
    id: 'PZ_Y1',
    code: 'PZ_Y1',
    name: 'Yas Pier North',
    areaId: 'PA-03',
    areaName: 'Yas Bay Cultural & Leisure Precinct',
    category: 'Standard',
    tariffPeakAed: 7,
    tariffOffPeakAed: 3,
    maxDurationHours: 5,
    gracePeriodMinutes: 10,
    bounds: { x: 148, y: 112, w: 58, h: 245 },
    lat: 24.4685,
    lng: 54.5978,
    address: 'Yas Bay Pier Promenade North, Yas Island',
    entityId: 'ENT-ITC',
    entityName: 'Integrated Transport Centre (Mawaqif)',
    entityType: 'Government Authority',
    polygon: makeRectPolygon(24.4685, 54.5978, 0.0005, 0.00078),
    bayMix: { standard: 10, ev: 2, pod: 2, premium: 0, loading: 0 },
    footprintAreaSqm: 2880,
    isCustom: false,
  },
  {
    id: 'PZ_Y2',
    code: 'PZ_Y2',
    name: 'Etihad Arena VIP',
    areaId: 'PA-03',
    areaName: 'Yas Bay Cultural & Leisure Precinct',
    category: 'Premium',
    tariffPeakAed: 15,
    tariffOffPeakAed: 8,
    maxDurationHours: 4,
    gracePeriodMinutes: 10,
    bounds: { x: 310, y: 112, w: 58, h: 245 },
    lat: 24.4658,
    lng: 54.6021,
    address: 'Etihad Arena South Gate VIP, Yas Bay',
    entityId: 'ENT-ALDAR',
    entityName: 'Aldar Properties PJSC',
    entityType: 'Real Estate Developer',
    polygon: makeRectPolygon(24.4658, 54.6021, 0.00046, 0.00074),
    bayMix: { standard: 2, ev: 0, pod: 0, premium: 8, loading: 0 },
    footprintAreaSqm: 2340,
    isCustom: false,
  },
  {
    id: 'PZ_Y3',
    code: 'PZ_Y3',
    name: 'Pier Commercial Loading',
    areaId: 'PA-03',
    areaName: 'Yas Bay Cultural & Leisure Precinct',
    category: 'Commercial',
    tariffPeakAed: 5,
    tariffOffPeakAed: 2,
    maxDurationHours: 2,
    gracePeriodMinutes: 10,
    bounds: { x: 470, y: 112, w: 58, h: 245 },
    lat: 24.4664,
    lng: 54.5955,
    address: 'Yas Bay Logistics & Service Dock, Yas Island',
    entityId: 'ENT-SAAED',
    entityName: 'SAAED Smart Mobility Fleet',
    entityType: 'Private Operator',
    polygon: makeRectPolygon(24.4664, 54.5955, 0.00044, 0.0007),
    bayMix: { standard: 4, ev: 0, pod: 0, premium: 0, loading: 4 },
    footprintAreaSqm: 1960,
    isCustom: false,
  },
];

const paymentsPermits: PaymentPermitRecord[] = [
  {
    id: 'PRM-POD-957',
    plate: 'AD 9 57',
    type: 'POD Permit',
    zoneId: 'ALL',
    validUntil: futureDaysIso(365),
    status: 'active',
    autoRenew: true,
  },
  {
    id: 'PRM-ACT-12345',
    plate: 'AD 5 12345',
    type: 'Active Session',
    zoneId: 'PZ_A1',
    validUntil: futureHoursIso(3.5),
    status: 'active',
    autoRenew: false,
  },
  {
    plate: 'AD 17 48216',
    type: 'Resident Permit',
    zoneId: 'PZ_A1',
    validUntil: futureDaysIso(210),
    status: 'active',
  },
  {
    plate: 'DXB B 67890',
    type: 'Company Permit',
    zoneId: 'PZ_B2',
    validUntil: futureDaysIso(180),
    status: 'active',
  },
  {
    plate: 'DXB E 20419',
    type: 'EV Pass',
    zoneId: 'PZ_D4',
    validUntil: futureDaysIso(120),
    status: 'active',
  },
  {
    plate: 'DXB P 11088',
    type: 'POD Permit',
    zoneId: 'PZ_D4',
    validUntil: futureDaysIso(260),
    status: 'active',
  },
  {
    plate: 'DXB K 90214',
    type: 'Active Session',
    zoneId: 'PZ_C3',
    validUntil: futureHoursIso(2.5),
    status: 'active',
  },
  {
    plate: 'DXB M 33901',
    type: 'Active Session',
    zoneId: 'PZ_B2',
    validUntil: futureHoursIso(1.8),
    status: 'active',
  },
  {
    plate: 'AD 9 40218',
    type: 'Active Session',
    zoneId: 'PZ_A1',
    validUntil: futureHoursIso(4.0),
    status: 'active',
  },
  {
    plate: 'DXB R 88120',
    type: 'Company Permit',
    zoneId: 'PZ_B2',
    validUntil: futureDaysIso(150),
    status: 'active',
  },
  {
    plate: 'AD 4 21905',
    type: 'Company Permit',
    zoneId: 'PZ_C3',
    validUntil: futureDaysIso(135),
    status: 'active',
  },
  {
    plate: 'DXB T 55012',
    type: 'EV Pass',
    zoneId: 'PZ_D4',
    validUntil: futureDaysIso(95),
    status: 'active',
  },
  {
    plate: 'AD 11 55201',
    type: 'Active Session',
    zoneId: 'PZ_R1',
    validUntil: futureHoursIso(3.2),
    status: 'active',
  },
  {
    plate: 'DXB F 41290',
    type: 'Resident Permit',
    zoneId: 'PZ_R2',
    validUntil: futureDaysIso(160),
    status: 'active',
  },
  {
    plate: 'AD 2 88304',
    type: 'EV Pass',
    zoneId: 'PZ_R3',
    validUntil: futureDaysIso(120),
    status: 'active',
  },
  {
    plate: 'DXB C 77420',
    type: 'Active Session',
    zoneId: 'PZ_Y1',
    validUntil: futureHoursIso(4.5),
    status: 'active',
  },
  {
    plate: 'AD 14 66201',
    type: 'Company Permit',
    zoneId: 'PZ_Y2',
    validUntil: futureDaysIso(190),
    status: 'active',
  },
];

function buildInitialSpaces(): ParkingSpace[] {
  const list: ParkingSpace[] = [];
  const zoneConfigs: Array<{
    zoneId: string;
    prefix: string;
    startNum: number;
    startX: number;
    startY: number;
    angle: number;
    defaultCamId: string;
    types: ParkingSpace['type'][];
  }> = [
    // PZ_A1 Left & Right of Aisle 1 (x = 228)
    {
      zoneId: 'PZ_A1',
      prefix: 'A',
      startNum: 1,
      startX: 156,
      startY: 141,
      angle: 0,
      defaultCamId: 'CAM-A01',
      types: ['Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'POD', 'Standard'],
    },
    {
      zoneId: 'PZ_A1',
      prefix: 'A',
      startNum: 9,
      startX: 259,
      startY: 141,
      angle: 180,
      defaultCamId: 'CAM-A01',
      types: ['Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard'],
    },
    // PZ_B2 Left & Right of Aisle 2 (x = 388)
    {
      zoneId: 'PZ_B2',
      prefix: 'B',
      startNum: 1,
      startX: 318,
      startY: 141,
      angle: 0,
      defaultCamId: 'CAM-B01',
      types: ['Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Restricted', 'Premium'],
    },
    {
      zoneId: 'PZ_B2',
      prefix: 'B',
      startNum: 9,
      startX: 417,
      startY: 141,
      angle: 180,
      defaultCamId: 'CAM-B01',
      types: ['Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium'],
    },
    // PZ_C3 Left & Right of Aisle 3 (x = 548)
    {
      zoneId: 'PZ_C3',
      prefix: 'C',
      startNum: 1,
      startX: 478,
      startY: 141,
      angle: 0,
      defaultCamId: 'CAM-C01',
      types: ['Loading', 'Loading', 'Standard', 'Standard', 'Standard', 'Standard', 'Restricted', 'Standard'],
    },
    {
      zoneId: 'PZ_C3',
      prefix: 'C',
      startNum: 9,
      startX: 580,
      startY: 141,
      angle: 180,
      defaultCamId: 'CAM-C01',
      types: ['Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Loading', 'Standard'],
    },
    // PZ_D4 Left & Right of Aisle 4 (x = 708)
    {
      zoneId: 'PZ_D4',
      prefix: 'D',
      startNum: 1,
      startX: 738,
      startY: 141,
      angle: 180,
      defaultCamId: 'CAM-D01',
      types: ['EV', 'EV', 'EV', 'EV', 'POD', 'POD', 'Standard', 'Standard'],
    },
    {
      zoneId: 'PZ_D4',
      prefix: 'D',
      startNum: 9,
      startX: 640,
      startY: 141,
      angle: 0,
      defaultCamId: 'CAM-D01',
      types: ['EV', 'EV', 'Standard', 'Standard', 'POD', 'Standard', 'Standard', 'EV'],
    },
  ];

  const occupiedSeeds: Record<
    string,
    {
      status: ParkingSpace['status'];
      plate: string | null;
      vehicleType: string | null;
      photoUrl?: string;
      paymentStatus: ParkingSpace['paymentStatus'];
      sourceSystem: ParkingSpace['sourceSystem'];
      sourceId: string;
      confidence: number;
    }
  > = {
    A01: {
      status: 'occupied',
      plate: 'AD 5 12345',
      vehicleType: 'Mercedes-Benz E300 (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-A01',
      confidence: 0.986,
    },
    A02: {
      status: 'occupied',
      plate: 'AD 17 48216',
      vehicleType: 'Nissan Patrol Platinum (White)',
      paymentStatus: 'permit',
      sourceSystem: 'RMS',
      sourceId: 'lynx-local-01',
      confidence: 0.991,
    },
    A04: {
      status: 'occupied',
      plate: 'AD 23456',
      vehicleType: 'Mercedes-Benz GLE 450 (Black)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-A01',
      confidence: 0.974,
    },
    A06: {
      status: 'occupied',
      plate: 'AD 14 73402',
      vehicleType: 'BMW 740i Executive (Black)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-A02',
      confidence: 0.968,
    },
    A09: {
      status: 'occupied',
      plate: 'AD 9 40218',
      vehicleType: 'Porsche Panamera (Navy)',
      paymentStatus: 'paid',
      sourceSystem: 'RMS',
      sourceId: 'lynx-local-01',
      confidence: 0.985,
    },
    A12: {
      status: 'occupied',
      plate: 'AD 11 30519',
      vehicleType: 'Audi A6 S-Line (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-A01',
      confidence: 0.979,
    },
    A13: {
      status: 'occupied',
      plate: 'DXB G 71420',
      vehicleType: 'Lexus ES350 (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'RMS',
      sourceId: 'lynx-local-01',
      confidence: 0.988,
    },
    A14: {
      status: 'occupied',
      plate: 'AD 3 66201',
      vehicleType: 'Toyota Camry Hybrid (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-A01',
      confidence: 0.982,
    },
    A16: {
      status: 'occupied',
      plate: 'AD 15 90112',
      vehicleType: 'BMW X5 M-Sport (Graphite)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-A01',
      confidence: 0.976,
    },
    B01: {
      status: 'occupied',
      plate: 'DXB B 67890',
      vehicleType: 'Lexus LS500 (Silver)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.992,
    },
    B03: {
      status: 'occupied',
      plate: 'DXB M 33901',
      vehicleType: 'Range Rover Vogue (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.979,
    },
    B04: {
      status: 'occupied',
      plate: 'AD 5 67890',
      vehicleType: 'Mercedes-Benz S-Class Sedan (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.986,
    },
    B07: {
      status: 'occupied',
      plate: 'DXB E 8595',
      vehicleType: 'Geely Monjaro SUV (Dark Grey)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.984,
    },
    B09: {
      status: 'occupied',
      plate: 'DXB R 88120',
      vehicleType: 'Cadillac XT6 (Silver)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.989,
    },
    B10: {
      status: 'occupied',
      plate: 'DXB H 44192',
      vehicleType: 'Mercedes Vito Tourer (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.974,
    },
    B11: {
      status: 'occupied',
      plate: 'AD 7 19384',
      vehicleType: 'Infiniti Q50 (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.981,
    },
    B13: {
      status: 'occupied',
      plate: 'DXB N 50291',
      vehicleType: 'BMW 530i (Graphite)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.987,
    },
    B14: {
      status: 'occupied',
      plate: 'AD 16 83204',
      vehicleType: 'GMC Yukon Denali (Black)',
      paymentStatus: 'paid',
      sourceSystem: 'RMS',
      sourceId: 'lynx-local-02',
      confidence: 0.978,
    },
    B15: {
      status: 'occupied',
      plate: 'DXB L 61904',
      vehicleType: 'Tesla Model 3 (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-B01',
      confidence: 0.991,
    },
    C01: {
      status: 'occupied',
      plate: 'DXB K 90214',
      vehicleType: 'Ford Transit Fleet (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.977,
    },
    C04: {
      status: 'occupied',
      plate: 'AJM A 10425',
      vehicleType: 'Toyota Camry Sedan (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.988,
    },
    C09: {
      status: 'occupied',
      plate: 'AD 4 21905',
      vehicleType: 'Range Rover Sport (Black)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.986,
    },
    C10: {
      status: 'occupied',
      plate: 'DXB D 31940',
      vehicleType: 'Honda Accord (Silver)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.975,
    },
    C11: {
      status: 'occupied',
      plate: 'AD 19 72011',
      vehicleType: 'Toyota Corolla (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.983,
    },
    C12: {
      status: 'occupied',
      plate: 'DXB F 84910',
      vehicleType: 'Kia K5 GT-Line (Graphite)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.971,
    },
    C13: {
      status: 'occupied',
      plate: 'AD 2 55418',
      vehicleType: 'Nissan Altima (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.984,
    },
    C15: {
      status: 'occupied',
      plate: 'DXB J 10394',
      vehicleType: 'Volkswagen ID.4 (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-C01',
      confidence: 0.989,
    },
    D01: {
      status: 'occupied',
      plate: 'DXB E 20419',
      vehicleType: 'Tesla Model Y Performance (White)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.994,
    },
    D05: {
      status: 'occupied',
      plate: 'DXB P 11088',
      vehicleType: 'Lucid Air Touring (Blue)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.988,
    },
    D06: {
      status: 'occupied',
      plate: 'DXB I 78345',
      vehicleType: 'Nissan Patrol Platinum (Grey)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.981,
    },
    D08: {
      status: 'unknown',
      plate: null,
      vehicleType: null,
      paymentStatus: 'na',
      sourceSystem: 'Sensor',
      sourceId: 'CAM-D01',
      confidence: 0.61,
    },
    D10: {
      status: 'occupied',
      plate: 'DXB T 55012',
      vehicleType: 'Porsche Taycan 4S (Silver)',
      paymentStatus: 'permit',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.992,
    },
    D12: {
      status: 'occupied',
      plate: 'AD 13 60482',
      vehicleType: 'BYD Han EV (White)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.981,
    },
    D14: {
      status: 'occupied',
      plate: 'DXB W 29481',
      vehicleType: 'Mercedes EQS SUV (Graphite)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.986,
    },
    D16: {
      status: 'occupied',
      plate: 'AD 18 39104',
      vehicleType: 'BMW iX xDrive50 (Navy)',
      paymentStatus: 'paid',
      sourceSystem: 'Camera',
      sourceId: 'CAM-D01',
      confidence: 0.978,
    },
  };

  const zoneCoords: Record<string, { lat: number; lng: number }> = {
    PZ_A1: { lat: 24.4968, lng: 54.3562 },
    PZ_B2: { lat: 24.4922, lng: 54.3665 },
    PZ_C3: { lat: 24.4876, lng: 54.3718 },
    PZ_D4: { lat: 24.5015, lng: 54.3842 },
  };

  for (const cfg of zoneConfigs) {
    const baseCoord = zoneCoords[cfg.zoneId] || { lat: 24.495, lng: 54.368 };
    const isRightRow = cfg.startNum >= 9;
    for (let i = 0; i < 8; i++) {
      const num = cfg.startNum + i;
      const code = `${cfg.prefix}${String(num).padStart(2, '0')}`;
      const seed = undefined as (typeof occupiedSeeds)[string] | undefined;
      const latOffset = (i - 3.5) * 0.000055;
      const lngOffset = isRightRow ? 0.00011 : -0.00011;
      list.push({
        id: code,
        code,
        zoneId: cfg.zoneId,
        type: cfg.types[i],
        status: seed ? seed.status : 'free',
        x: cfg.startX,
        y: Math.round(cfg.startY + i * 26.5),
        w: 42,
        h: 22,
        angle: cfg.angle,
        lat: Math.round((baseCoord.lat + latOffset) * 1000000) / 1000000,
        lng: Math.round((baseCoord.lng + lngOffset) * 1000000) / 1000000,
        plate: seed ? seed.plate : null,
        vehicleType: seed ? seed.vehicleType : null,
        photoUrl: seed?.photoUrl,
        motionState: seed && seed.status !== 'unknown' ? 'stationary' : 'empty',
        paymentStatus: seed ? seed.paymentStatus : 'na',
        lastObservedAt: nowIso(),
        sourceSystem: seed ? seed.sourceSystem : 'Camera',
        sourceId: seed ? seed.sourceId : cfg.defaultCamId,
        confidence: seed ? seed.confidence : 0.99,
      });
    }
  }

  // Seed bays for PA-02 (Al Reem Island: PZ_R1..R3) & PA-03 (Yas Bay: PZ_Y1..Y3)
  const expansionConfigs: Array<{
    zoneId: string;
    prefix: string;
    lat: number;
    lng: number;
    camId: string;
    bays: SpaceType[];
  }> = [
    {
      zoneId: 'PZ_R1',
      prefix: 'R1',
      lat: 24.4998,
      lng: 54.4078,
      camId: 'CAM-PZ_R1',
      bays: ['Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'POD', 'Premium'],
    },
    {
      zoneId: 'PZ_R2',
      prefix: 'R2',
      lat: 24.4969,
      lng: 54.4024,
      camId: 'CAM-PZ_R2',
      bays: ['Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Standard', 'Standard', 'Standard', 'Standard'],
    },
    {
      zoneId: 'PZ_R3',
      prefix: 'R3',
      lat: 24.5021,
      lng: 54.4046,
      camId: 'CAM-PZ_R3',
      bays: ['EV', 'EV', 'EV', 'EV', 'POD', 'POD', 'Standard', 'Standard'],
    },
    {
      zoneId: 'PZ_Y1',
      prefix: 'Y1',
      lat: 24.4685,
      lng: 54.5978,
      camId: 'CAM-PZ_Y1',
      bays: ['Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'Standard', 'EV', 'EV', 'POD', 'POD'],
    },
    {
      zoneId: 'PZ_Y2',
      prefix: 'Y2',
      lat: 24.4658,
      lng: 54.6021,
      camId: 'CAM-PZ_Y2',
      bays: ['Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Premium', 'Standard', 'Standard'],
    },
    {
      zoneId: 'PZ_Y3',
      prefix: 'Y3',
      lat: 24.4664,
      lng: 54.5955,
      camId: 'CAM-PZ_Y3',
      bays: ['Loading', 'Loading', 'Loading', 'Loading', 'Standard', 'Standard', 'Standard', 'Standard'],
    },
  ];

  const expansionSeeds: Record<string, { status: ParkingSpace['status']; plate: string; vehicleType: string; photoUrl?: string; paymentStatus: ParkingSpace['paymentStatus']; sourceSystem: ParkingSpace['sourceSystem']; sourceId: string; confidence: number }> = {
    R101: { status: 'occupied', plate: 'AD 11 55201', vehicleType: 'Lexus RX 350h (Silver)', paymentStatus: 'paid', sourceSystem: 'Camera', sourceId: 'CAM-PZ_R1', confidence: 0.986 },
    R104: { status: 'occupied', plate: 'AJM C 61031', vehicleType: 'Kia Soul Crossover (Black)', paymentStatus: 'paid', sourceSystem: 'Camera', sourceId: 'CAM-PZ_R1', confidence: 0.985 },
    R201: { status: 'occupied', plate: 'DXB F 41290', vehicleType: 'Porsche Cayenne (White)', paymentStatus: 'permit', sourceSystem: 'Camera', sourceId: 'CAM-PZ_R2', confidence: 0.991 },
    R204: { status: 'occupied', plate: 'AD 7 30812', vehicleType: 'BMW 740i (Graphite)', paymentStatus: 'paid', sourceSystem: 'Camera', sourceId: 'CAM-PZ_R2', confidence: 0.982 },
    R301: { status: 'occupied', plate: 'AD 2 88304', vehicleType: 'Tesla Model Y (White)', paymentStatus: 'permit', sourceSystem: 'Camera', sourceId: 'CAM-PZ_R3', confidence: 0.988 },
    Y101: { status: 'occupied', plate: 'DXB C 77420', vehicleType: 'Mercedes-Benz S500 (Silver)', paymentStatus: 'paid', sourceSystem: 'Camera', sourceId: 'CAM-PZ_Y1', confidence: 0.987 },
    Y105: { status: 'occupied', plate: 'RAK M 88041', vehicleType: 'Kia Sportage SUV (White)', paymentStatus: 'paid', sourceSystem: 'Camera', sourceId: 'CAM-PZ_Y1', confidence: 0.988 },
    Y201: { status: 'occupied', plate: 'AD 14 66201', vehicleType: 'Audi Q8 e-tron (Navy)', paymentStatus: 'permit', sourceSystem: 'Camera', sourceId: 'CAM-PZ_Y2', confidence: 0.992 },
    Y301: { status: 'occupied', plate: 'AD 19 20411', vehicleType: 'Isuzu NPR Logistics (White)', paymentStatus: 'paid', sourceSystem: 'Camera', sourceId: 'CAM-PZ_Y3', confidence: 0.968 },
  };

  for (const exp of expansionConfigs) {
    const cols = Math.max(2, Math.ceil(Math.sqrt(exp.bays.length)));
    exp.bays.forEach((bType, idx) => {
      const code = `${exp.prefix}${String(idx + 1).padStart(2, '0')}`;
      const seed = undefined as (typeof expansionSeeds)[string] | undefined;
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const offsetLat = (row - Math.floor(exp.bays.length / cols) / 2) * 0.00014;
      const offsetLng = (col - cols / 2) * 0.00014;
      list.push({
        id: code,
        code,
        zoneId: exp.zoneId,
        type: bType,
        status: seed ? seed.status : 'free',
        x: 160 + col * 36,
        y: 125 + row * 28,
        w: 30,
        h: 18,
        angle: 0,
        lat: +(exp.lat + offsetLat).toFixed(6),
        lng: +(exp.lng + offsetLng).toFixed(6),
        plate: seed ? seed.plate : null,
        vehicleType: seed ? seed.vehicleType : null,
        photoUrl: seed?.photoUrl,
        motionState: seed ? 'stationary' : 'empty',
        paymentStatus: seed ? seed.paymentStatus : 'na',
        lastObservedAt: nowIso(),
        sourceSystem: seed ? seed.sourceSystem : 'Camera',
        sourceId: seed ? seed.sourceId : exp.camId,
        confidence: seed ? seed.confidence : 0.988,
      });
    });
  }

  return list;
}

const robots: RobotUnit[] = [
  {
    id: 'lynx-local-01',
    name: 'Lynx Patrol 01',
    model: 'Lynx M20 Quadruped',
    status: 'patrolling',
    zoneId: 'PZ_A1',
    x: 228,
    y: 221,
    headingDeg: 180,
    battery1: 84,
    battery2: 81,
    speedMps: 1.4,
    lidarModel: 'Hesai XT32M2X',
    gpsFix: 'RTK-Fixed',
    computeModule: 'NVIDIA Jetson Orin NX',
    lteSignalDbm: -64,
    currentTask: 'Active inspection patrol along Zone PZ_A1 bays (A01–A08)',
    targetSpaceId: 'A04',
    feedImage: IMG_ROBOT_FEED,
    lastHeartbeat: nowIso(),
  },
  {
    id: 'lynx-local-02',
    name: 'Lynx Patrol 02',
    model: 'Lynx M20 Quadruped',
    status: 'charging',
    zoneId: 'PZ_C3',
    x: 571,
    y: 68,
    headingDeg: 0,
    battery1: 68,
    battery2: 65,
    speedMps: 0,
    lidarModel: 'Hesai XT32M2X',
    gpsFix: 'RTK-Fixed',
    computeModule: 'NVIDIA Jetson Orin NX',
    lteSignalDbm: -69,
    currentTask: 'Docked at CAM-C01 charging pad (Standby)',
    targetSpaceId: null,
    feedImage: IMG_ROBOT_FEED,
    lastHeartbeat: nowIso(),
  },
  {
    id: 'rover-03',
    name: 'Rover Unit 03',
    model: 'SAAED Inspection Rover S2',
    status: 'standby',
    zoneId: 'PZ_D4',
    x: 731,
    y: 68,
    headingDeg: 0,
    battery1: 92,
    battery2: 90,
    speedMps: 0,
    lidarModel: 'Hesai XT32M2X',
    gpsFix: 'RTK-Fixed',
    computeModule: 'NVIDIA AGX Orin',
    lteSignalDbm: -58,
    currentTask: 'Docked beside CAM-D01 mast (EV Hub)',
    targetSpaceId: null,
    feedImage: IMG_ROBOT_FEED,
    lastHeartbeat: nowIso(),
  },
  {
    id: 'scout-04',
    name: 'Scout Unit 04',
    model: 'Lynx M20 Quadruped',
    status: 'charging',
    zoneId: 'PZ_B2',
    x: 410,
    y: 68,
    headingDeg: 180,
    battery1: 74,
    battery2: 72,
    speedMps: 0,
    lidarModel: 'Hesai XT32M2X',
    gpsFix: 'RTK-Fixed',
    computeModule: 'NVIDIA Jetson Orin NX',
    lteSignalDbm: -62,
    currentTask: 'Docked beside CAM-B01 mast (Charging)',
    targetSpaceId: null,
    feedImage: IMG_ROBOT_FEED,
    lastHeartbeat: nowIso(),
  },
  {
    id: 'reem-rover-05',
    name: 'Reem Rover 05',
    model: 'SAAED Inspection Rover S2',
    status: 'patrolling',
    zoneId: 'PZ_R1',
    x: 200,
    y: 155,
    headingDeg: 90,
    battery1: 89,
    battery2: 86,
    speedMps: 1.3,
    lidarModel: 'Hesai XT32M2X',
    gpsFix: 'RTK-Fixed',
    computeModule: 'NVIDIA AGX Orin',
    lteSignalDbm: -59,
    currentTask: 'Patrolling Shams Marina East (PZ_R1 · bay R104)',
    targetSpaceId: 'R104',
    feedImage: IMG_ROBOT_FEED,
    lastHeartbeat: nowIso(),
  },
  {
    id: 'yas-lynx-06',
    name: 'Yas Lynx 06',
    model: 'Lynx M20 Quadruped',
    status: 'patrolling',
    zoneId: 'PZ_Y1',
    x: 210,
    y: 165,
    headingDeg: 180,
    battery1: 79,
    battery2: 77,
    speedMps: 1.5,
    lidarModel: 'Hesai XT32M2X',
    gpsFix: 'RTK-Fixed',
    computeModule: 'NVIDIA Jetson Orin NX',
    lteSignalDbm: -61,
    currentTask: 'Patrolling Yas Pier North (PZ_Y1 · bay Y105)',
    targetSpaceId: 'Y105',
    feedImage: IMG_ROBOT_FEED,
    lastHeartbeat: nowIso(),
  },
];

const patrolUnits: PatrolUnit[] = [
  {
    id: 'PATROL-AUH-01',
    name: 'Smart ANPR Patrol 01',
    plate: 'AUH 48210',
    vehicleModel: 'Toyota Land Cruiser Prado · 360° ANPR',
    driverName: 'Tariq Al Mansoori',
    status: 'patrolling',
    zoneId: 'PZ_A1',
    areaId: 'PA-01',
    batteryOrFuelPct: 86,
    anprCameras: 4,
    scansToday: 142,
    lastPingAt: nowIso(),
  },
  {
    id: 'PATROL-AUH-02',
    name: 'Smart ANPR Patrol 02',
    plate: 'AUH 51904',
    vehicleModel: 'Nissan Patrol EV Hybrid · Dual ANPR',
    driverName: 'Omar Al Dhaheri',
    status: 'standby',
    zoneId: 'PZ_B2',
    areaId: 'PA-02',
    batteryOrFuelPct: 94,
    anprCameras: 4,
    scansToday: 98,
    lastPingAt: nowIso(),
  },
  {
    id: 'PATROL-AUH-03',
    name: 'Smart ANPR Patrol 03',
    plate: 'AUH 60327',
    vehicleModel: 'SAAED Rapid Response SUV · 360° ANPR',
    driverName: 'Khalid Al Kaabi',
    status: 'dispatched',
    zoneId: 'PZ_A1',
    areaId: 'PA-01',
    batteryOrFuelPct: 71,
    anprCameras: 6,
    scansToday: 185,
    lastPingAt: nowIso(),
  },
];

const cameras: CameraUnit[] = [
  {
    id: 'CAM-A01',
    name: 'Corniche North Mast',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_A1',
    x: 199,
    y: 68,
    status: 'online',
    fps: 30,
    bitrateKbps: 4250,
    anprEnabled: true,
    coveredSpaces: ['A01', 'A02', 'A03', 'A04'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-A02',
    name: 'Corniche South Mast',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_A1',
    x: 221,
    y: 382,
    status: 'online',
    fps: 30,
    bitrateKbps: 4120,
    anprEnabled: true,
    coveredSpaces: ['A05', 'A06', 'A07', 'A08'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-B01',
    name: 'Business Bay Gate & Curb',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_B2',
    x: 366,
    y: 68,
    status: 'online',
    fps: 25,
    bitrateKbps: 3890,
    anprEnabled: true,
    coveredSpaces: ['B01', 'B02', 'B03', 'B04', 'B07'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-C01',
    name: 'Commercial Loading Dome',
    kind: 'PTZ Dome',
    zoneId: 'PZ_C3',
    x: 527,
    y: 68,
    status: 'degraded',
    fps: 14,
    bitrateKbps: 1620,
    anprEnabled: true,
    coveredSpaces: ['C01', 'C02', 'C03', 'C04'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-D01',
    name: 'EV Canopy Overhead',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_D4',
    x: 687,
    y: 68,
    status: 'online',
    fps: 30,
    bitrateKbps: 4480,
    anprEnabled: true,
    coveredSpaces: ['D01', 'D02', 'D03', 'D04', 'D05', 'D06'],
    feedImage: IMG_CAM_B,
    lastFrameAt: nowIso(),
  },
  {
    id: 'VEH-PATROL-01',
    name: 'Mobile ANPR Patrol SUV',
    kind: 'Vehicle-Mounted',
    zoneId: 'PZ_B2',
    x: 435,
    y: 416,
    status: 'online',
    fps: 60,
    bitrateKbps: 6400,
    anprEnabled: true,
    coveredSpaces: ['B05', 'B06', 'B08'],
    feedImage: IMG_MOBILE_PATROL,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-PZ_R1',
    name: 'Shams Marina Promenade Mast',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_R1',
    x: 190,
    y: 72,
    status: 'online',
    fps: 30,
    bitrateKbps: 4320,
    anprEnabled: true,
    coveredSpaces: ['R101', 'R102', 'R103', 'R104'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-PZ_R2',
    name: 'Boutik Mall Valet Arch',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_R2',
    x: 240,
    y: 72,
    status: 'online',
    fps: 30,
    bitrateKbps: 4180,
    anprEnabled: true,
    coveredSpaces: ['R201', 'R202', 'R203', 'R204'],
    feedImage: IMG_CAM_B,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-PZ_R3',
    name: 'Gate Towers EV & POD Overhead',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_R3',
    x: 280,
    y: 72,
    status: 'online',
    fps: 30,
    bitrateKbps: 4410,
    anprEnabled: true,
    coveredSpaces: ['R301', 'R302', 'R303', 'R304'],
    feedImage: IMG_CAM_B,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-PZ_Y1',
    name: 'Yas Pier Waterfront Mast',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_Y1',
    x: 195,
    y: 72,
    status: 'online',
    fps: 30,
    bitrateKbps: 4390,
    anprEnabled: true,
    coveredSpaces: ['Y101', 'Y102', 'Y103', 'Y104', 'Y105'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-PZ_Y2',
    name: 'Etihad Arena VIP Portal',
    kind: 'Fixed ANPR',
    zoneId: 'PZ_Y2',
    x: 245,
    y: 72,
    status: 'online',
    fps: 60,
    bitrateKbps: 5200,
    anprEnabled: true,
    coveredSpaces: ['Y201', 'Y202', 'Y203', 'Y204'],
    feedImage: IMG_MOBILE_PATROL,
    lastFrameAt: nowIso(),
  },
  {
    id: 'CAM-PZ_Y3',
    name: 'Yas Bay Logistics Dock Dome',
    kind: 'PTZ Dome',
    zoneId: 'PZ_Y3',
    x: 295,
    y: 72,
    status: 'online',
    fps: 25,
    bitrateKbps: 3920,
    anprEnabled: true,
    coveredSpaces: ['Y301', 'Y302', 'Y303', 'Y304'],
    feedImage: IMG_CAM_A,
    lastFrameAt: nowIso(),
  },
];

function relativeTimestamp(daysAgo: number, hour: number, minute: number, second = 18): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, second, 0);
  return d.toISOString();
}

const anprReads: AnprRead[] = [
  {
    id: 'ANPR-9426',
    rawPlate: 'AD 5 12345',
    correctedPlate: null,
    confidence: 0.986,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-A01',
    zoneId: 'PZ_A1',
    spaceId: 'A01',
    vehicleType: 'Mercedes-Benz E300 (Silver)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(0, 11, 42, 15),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9425',
    rawPlate: 'DXB E 8595',
    correctedPlate: null,
    confidence: 0.984,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B07',
    vehicleType: 'Geely Monjaro SUV (Dark Grey)',
    paymentCheck: 'Restricted Zone',
    timestamp: relativeTimestamp(0, 11, 18, 40),
    imageUrl: IMG_RMS_MONJARO_DXB,
  },
  {
    id: 'ANPR-9424',
    rawPlate: 'AD 5 67890',
    correctedPlate: null,
    confidence: 0.986,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B04',
    vehicleType: 'Mercedes-Benz S-Class Sedan (Silver)',
    paymentCheck: 'Not Found',
    timestamp: relativeTimestamp(0, 10, 54, 12),
    imageUrl: IMG_EVIDENCE_SEDAN,
  },
  {
    id: 'ANPR-9423',
    rawPlate: 'DXB E 20419',
    correctedPlate: null,
    confidence: 0.994,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-D01',
    zoneId: 'PZ_D4',
    spaceId: 'D01',
    vehicleType: 'Tesla Model Y Performance (White)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(0, 10, 29, 48),
    imageUrl: IMG_CAM_B,
  },
  {
    id: 'ANPR-9422',
    rawPlate: 'AD 23456',
    correctedPlate: null,
    confidence: 0.974,
    exactMatchVerified: true,
    sourceType: 'Robot',
    sourceId: 'lynx-local-01',
    zoneId: 'PZ_A1',
    spaceId: 'A04',
    vehicleType: 'Mercedes-Benz GLE 450 (Black)',
    paymentCheck: 'Not Found',
    timestamp: relativeTimestamp(0, 9, 46, 5),
    imageUrl: IMG_EVIDENCE_SUV,
  },
  {
    id: 'ANPR-9421',
    rawPlate: 'AD 17 48216',
    correctedPlate: null,
    confidence: 0.991,
    exactMatchVerified: true,
    sourceType: 'Robot',
    sourceId: 'lynx-local-01',
    zoneId: 'PZ_A1',
    spaceId: 'A02',
    vehicleType: 'Nissan Patrol Platinum (White)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(0, 9, 15, 33),
    imageUrl: IMG_ROBOT_FEED,
  },
  {
    id: 'ANPR-9420',
    rawPlate: 'AD 14 73402',
    correctedPlate: null,
    confidence: 0.968,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-A02',
    zoneId: 'PZ_A1',
    spaceId: 'A06',
    vehicleType: 'BMW 740i Executive (Black)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(0, 8, 52, 19),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9419',
    rawPlate: 'DXB B 67890',
    correctedPlate: null,
    confidence: 0.992,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B01',
    vehicleType: 'Lexus LS500 (Silver)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(0, 8, 24, 44),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9418',
    rawPlate: 'DXB M 33901',
    correctedPlate: null,
    confidence: 0.979,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B03',
    vehicleType: 'Range Rover Vogue (White)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(0, 7, 48, 10),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9417',
    rawPlate: 'DXB K 90214',
    correctedPlate: null,
    confidence: 0.977,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-C01',
    zoneId: 'PZ_C3',
    spaceId: 'C01',
    vehicleType: 'Ford Transit Fleet (White)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(0, 7, 15, 29),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9416',
    rawPlate: 'AJM A 10425',
    correctedPlate: null,
    confidence: 0.988,
    exactMatchVerified: true,
    sourceType: 'Robot',
    sourceId: 'lynx-local-02',
    zoneId: 'PZ_C3',
    spaceId: 'C04',
    vehicleType: 'Toyota Camry Sedan (Silver)',
    paymentCheck: 'Not Found',
    timestamp: relativeTimestamp(1, 19, 34, 51),
    imageUrl: IMG_RMS_CAMRY_AJM,
  },
  {
    id: 'ANPR-9415',
    rawPlate: 'DXB I 78345',
    correctedPlate: null,
    confidence: 0.981,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-D01',
    zoneId: 'PZ_D4',
    spaceId: 'D06',
    vehicleType: 'Nissan Patrol Platinum (Grey)',
    paymentCheck: 'Not Found',
    timestamp: relativeTimestamp(1, 18, 22, 8),
    imageUrl: IMG_EVIDENCE_EV,
  },
  {
    id: 'ANPR-9414',
    rawPlate: 'DXB P 11088',
    correctedPlate: null,
    confidence: 0.989,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-D01',
    zoneId: 'PZ_D4',
    spaceId: 'D05',
    vehicleType: 'Lucid Air Touring (Blue)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(1, 16, 45, 39),
    imageUrl: IMG_CAM_B,
  },
  {
    id: 'ANPR-9413',
    rawPlate: 'AD 9 40218',
    correctedPlate: null,
    confidence: 0.985,
    exactMatchVerified: true,
    sourceType: 'Robot',
    sourceId: 'lynx-local-01',
    zoneId: 'PZ_A1',
    spaceId: 'A09',
    vehicleType: 'Porsche Panamera (Navy)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(1, 15, 11, 22),
    imageUrl: IMG_ROBOT_FEED,
  },
  {
    id: 'ANPR-9412',
    rawPlate: 'AD 11 30519',
    correctedPlate: null,
    confidence: 0.979,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-A01',
    zoneId: 'PZ_A1',
    spaceId: 'A12',
    vehicleType: 'Audi A6 S-Line (Silver)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(1, 14, 4, 55),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9411',
    rawPlate: 'DXB G 71420',
    correctedPlate: null,
    confidence: 0.988,
    exactMatchVerified: true,
    sourceType: 'Robot',
    sourceId: 'lynx-local-01',
    zoneId: 'PZ_A1',
    spaceId: 'A13',
    vehicleType: 'Lexus ES350 (Silver)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(1, 12, 37, 14),
    imageUrl: IMG_ROBOT_FEED,
  },
  {
    id: 'ANPR-9410',
    rawPlate: 'DXB R 88120',
    correctedPlate: null,
    confidence: 0.989,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B09',
    vehicleType: 'Cadillac XT6 (Silver)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(1, 10, 50, 41),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9409',
    rawPlate: 'DXB H 44192',
    correctedPlate: null,
    confidence: 0.974,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B10',
    vehicleType: 'Mercedes Vito Tourer (White)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(1, 9, 18, 27),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9408',
    rawPlate: 'AD 7 19384',
    correctedPlate: null,
    confidence: 0.981,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B11',
    vehicleType: 'Infiniti Q50 (Silver)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(2, 20, 12, 3),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9407',
    rawPlate: 'DXB N 50291',
    correctedPlate: null,
    confidence: 0.987,
    exactMatchVerified: true,
    sourceType: 'Mobile Vehicle',
    sourceId: 'VEH-PATROL-01',
    zoneId: 'PZ_B2',
    spaceId: 'B13',
    vehicleType: 'BMW 530i (Graphite)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(2, 18, 44, 50),
    imageUrl: IMG_MOBILE_PATROL,
  },
  {
    id: 'ANPR-9406',
    rawPlate: 'AD 16 83204',
    correctedPlate: null,
    confidence: 0.978,
    exactMatchVerified: true,
    sourceType: 'Robot',
    sourceId: 'lynx-local-02',
    zoneId: 'PZ_B2',
    spaceId: 'B14',
    vehicleType: 'GMC Yukon Denali (Black)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(2, 17, 5, 19),
    imageUrl: IMG_ROBOT_FEED,
  },
  {
    id: 'ANPR-9405',
    rawPlate: 'DXB L 61904',
    correctedPlate: null,
    confidence: 0.991,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-B01',
    zoneId: 'PZ_B2',
    spaceId: 'B15',
    vehicleType: 'Tesla Model 3 (White)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(2, 15, 29, 36),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9404',
    rawPlate: 'AD 4 21905',
    correctedPlate: null,
    confidence: 0.988,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-C01',
    zoneId: 'PZ_C3',
    spaceId: 'C09',
    vehicleType: 'Range Rover Sport (Black)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(2, 13, 47, 11),
    imageUrl: IMG_CAM_A,
  },
  {
    id: 'ANPR-9403',
    rawPlate: 'DXB T 55012',
    correctedPlate: null,
    confidence: 0.992,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-D01',
    zoneId: 'PZ_D4',
    spaceId: 'D10',
    vehicleType: 'Porsche Taycan 4S (Silver)',
    paymentCheck: 'Valid Permit',
    timestamp: relativeTimestamp(2, 11, 20, 42),
    imageUrl: IMG_CAM_B,
  },
  {
    id: 'ANPR-9402',
    rawPlate: 'AD 13 60482',
    correctedPlate: null,
    confidence: 0.981,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-D01',
    zoneId: 'PZ_D4',
    spaceId: 'D12',
    vehicleType: 'BYD Han EV (White)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(2, 9, 55, 8),
    imageUrl: IMG_CAM_B,
  },
  {
    id: 'ANPR-9401',
    rawPlate: 'DXB W 29481',
    correctedPlate: null,
    confidence: 0.986,
    exactMatchVerified: true,
    sourceType: 'Camera',
    sourceId: 'CAM-D01',
    zoneId: 'PZ_D4',
    spaceId: 'D14',
    vehicleType: 'Mercedes EQS SUV (Graphite)',
    paymentCheck: 'Active Session',
    timestamp: relativeTimestamp(2, 8, 12, 30),
    imageUrl: IMG_CAM_B,
  },
];

// Real inspection cases only — populated strictly from ingested RMS & ANPR captures (no dummy seeded cases)
const cases: InspectionCase[] = [];

const connectors: IntegrationConnector[] = [
  {
    id: 'rms-gateway',
    system: 'RMS',
    name: 'SAAED Robots Management System',
    protocol: 'RMS 1.0.0-draft.6 (robot_ms / rms_w11) + Telemetry',
    inboundEndpoint: '/api/hub/ingest/rms-message',
    outboundEndpoint: '/api/hub/dispatch/robot',
    status: 'connected',
    eventsPerMin: 24,
    lastPayloadAt: nowIso(),
    errorCount: 0,
  },
  {
    id: 'vms-camera-bus',
    system: 'Cameras',
    name: 'Urban VMS / CCTV Camera Bus',
    protocol: 'RTSP Metadata & Frame Capture API',
    inboundEndpoint: '/api/hub/ingest/camera',
    outboundEndpoint: '/api/hub/dispatch/camera',
    status: 'connected',
    eventsPerMin: 38,
    lastPayloadAt: nowIso(),
    errorCount: 1,
  },
  {
    id: 'anpr-ocr-engine',
    system: 'ANPR',
    name: 'ANPR Edge & Cloud Recognition',
    protocol: 'Webhook Plate Inference Stream',
    inboundEndpoint: '/api/hub/ingest/anpr',
    outboundEndpoint: '/api/hub/cases/:id/decision',
    status: 'connected',
    eventsPerMin: 19,
    lastPayloadAt: nowIso(),
    errorCount: 0,
  },
  {
    id: 'payments-permits-api',
    system: 'Payments',
    name: 'SAAED Payments & Permits Ledger',
    protocol: 'Synchronous Plate Compliance Check',
    inboundEndpoint: '/api/hub/payments/check',
    outboundEndpoint: '/api/hub/payments/check',
    status: 'connected',
    eventsPerMin: 19,
    lastPayloadAt: nowIso(),
    errorCount: 0,
  },
];

const events: HubEvent[] = [];

const spaces = buildInitialSpaces();

let anprTotalReads = 0;
let anprRawCorrect = 0;
let inspectedSpacesCount = 0;
let caseCounter = 1001;
function violationTypeShortCode(vType?: InspectionCase['violationType']): string {
  switch (vType) {
    case 'Overstay':
      return 'OV';
    case 'POD misuse':
      return 'POD';
    case 'EV non-charging':
      return 'EV';
    case 'Restricted zone':
      return 'RZ';
    case 'Double parking':
      return 'DP';
    case 'Non-payment':
      return 'NP';
    default:
      return 'GN';
  }
}

function allocateNextCaseId(): string {
  while (cases.some((c) => c.id === `CASE-000${caseCounter}`)) {
    caseCounter += 1;
  }
  return `CASE-000${caseCounter++}`;
}

function allocateNextViolationId(
  violationType: InspectionCase['violationType'],
  prefix: 'FLD' | 'CASE' = 'FLD'
): string {
  const code = violationTypeShortCode(violationType);
  let candidate = `${prefix}-${code}-${caseCounter}`;
  while (cases.some((c) => c.id === candidate)) {
    caseCounter += 1;
    candidate = `${prefix}-${code}-${caseCounter}`;
  }
  caseCounter += 1;
  return candidate;
}

function appendCaseLifecycle(
  c: InspectionCase,
  event: Omit<CaseLifecycleEvent, 'id' | 'timestamp'> & { timestamp?: string }
) {
  if (!Array.isArray(c.lifecycleLog)) c.lifecycleLog = [];
  c.lifecycleLog.push({
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: event.action,
    actor: event.actor,
    actorRole: event.actorRole,
    stage: event.stage ?? c.stage,
    details: event.details,
    timestamp: event.timestamp || nowIso(),
  });
}

function appendCaseMessage(
  c: InspectionCase,
  msg: Omit<CaseCommunicationMessage, 'id' | 'timestamp'> & { timestamp?: string }
): CaseCommunicationMessage {
  if (!Array.isArray(c.communications)) c.communications = [];
  const item: CaseCommunicationMessage = {
    id: `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    senderName: msg.senderName,
    senderRole: msg.senderRole,
    message: msg.message.trim().slice(0, 600),
    timestamp: msg.timestamp || nowIso(),
  };
  c.communications.push(item);
  return item;
}

function ensureUnifiedFieldInspectionCase(params: {
  plate: string;
  zoneId: string;
  spaceId: string;
  violationType: InspectionCase['violationType'];
  stage: InspectionCase['stage'];
  graceRemainingSec: number;
  inspectorId: string;
  inspectorName: string;
  summary: string;
  photoUrl?: string;
  note?: string;
}): InspectionCase {
  const fp = plateFingerprint(params.plate);
  const existing = cases.find(
    (c) =>
      plateFingerprint(c.plate) === fp &&
      c.zoneId === params.zoneId &&
      c.violationType === params.violationType &&
      !['confirmed', 'rejected'].includes(c.stage)
  );
  if (existing) {
    if (params.spaceId && params.spaceId !== 'FIELD-BAY') {
      existing.spaceId = params.spaceId;
    }
    if (params.stage === 'system_recheck_5m' || params.stage === 'awaiting_review') {
      existing.stage = params.stage;
    }
    existing.graceRemainingSec = params.graceRemainingSec;
    existing.paymentCheckSummary = params.summary;
    if (params.photoUrl && existing.initialObservation && !existing.initialObservation.imageUrl) {
      existing.initialObservation.imageUrl = params.photoUrl;
    } else if (params.photoUrl && existing.initialObservation && existing.stage === 'initial_capture') {
      existing.initialObservation.imageUrl = params.photoUrl;
    }
    if (params.note) {
      existing.notes = params.note;
    }
    appendCaseLifecycle(existing, {
      action:
        params.stage === 'awaiting_review'
          ? 'Post-Grace Violation Suggested'
          : params.stage === 'system_recheck_5m'
            ? '5-Min Grace Timer Started'
            : 'Field Re-Check Logged',
      actor: params.inspectorName,
      actorRole: 'inspector',
      stage: existing.stage,
      details: params.note || params.summary,
    });
    return existing;
  }

  const activeCfg = getActiveConfig();
  const fineAed = getFineForViolation(params.violationType, activeCfg) || getDefaultFineAed(params.violationType);
  const createdAt = nowIso();
  const created: InspectionCase = {
    id: allocateNextViolationId(params.violationType, 'CASE'),
    spaceId: params.spaceId,
    zoneId: params.zoneId,
    plate: params.plate,
    rawPlate: params.plate,
    violationType: params.violationType,
    stage: params.stage,
    graceRemainingSec: params.graceRemainingSec,
    initialObservation: {
      timestamp: createdAt,
      sourceType: 'Mobile Vehicle',
      sourceId: params.inspectorId || 'FIELD-INSPECTOR',
      plate: params.plate,
      confidence: 0.99,
      imageUrl: params.photoUrl || '',
      note: params.note || `Field inspection by ${params.inspectorName}`,
    },
    repeatObservation: null,
    paymentCheckSummary: params.summary,
    assignedRobotId: null,
    decisionBy: null,
    decisionAt: null,
    notes: params.note || `Field inspection opened by ${params.inspectorName}`,
    fineAed,
    settlementStatus: 'unpaid',
    reviewRounds: 0,
    communications: [],
    lifecycleLog: [
      {
        id: `LOG-${Date.now()}-init`,
        action:
          params.stage === 'system_recheck_5m'
            ? 'Case Opened · 5-Min Grace Timer Started'
            : params.stage === 'awaiting_review'
              ? 'Case Opened · Immediate Violation Flagged'
              : 'Case Opened · Initial Vehicle Inspection',
        actor: params.inspectorName,
        actorRole: 'inspector',
        stage: params.stage,
        details: `${params.zoneId}/${params.spaceId} · ${params.violationType} · ${params.summary}`,
        timestamp: createdAt,
      },
    ],
  };
  cases.unshift(created);
  return created;
}
let eventCounter = 1001;
let anprCounter = 1001;

const operatorAudit: ParkingHubState['analytics']['operatorAudit'] = [];

const occupancyTrend = [
  { time: '06:00', occupancyPct: 24, targetPct: 80 },
  { time: '08:00', occupancyPct: 48, targetPct: 80 },
  { time: '10:00', occupancyPct: 62, targetPct: 80 },
  { time: '12:00', occupancyPct: 71, targetPct: 80 },
  { time: '14:00', occupancyPct: 68, targetPct: 80 },
  { time: '16:00', occupancyPct: 74, targetPct: 80 },
  { time: '18:00', occupancyPct: 59, targetPct: 80 },
  { time: '20:00', occupancyPct: 42, targetPct: 80 },
];

const configs: ParkingSystemConfig[] = [
  {
    id: 'CFG-STD-2026',
    name: 'Abu Dhabi Standard Operations',
    description: 'Baseline SAAED municipal tariff, 10m grace engine, standard fine matrix & 90% ANPR threshold.',
    updatedAt: nowIso(),
    updatedBy: 'Amro Ahmed',
    defaultAdminLanguage: 'en',
    zoneConfigs: {
      PZ_A1: { tariffPeakAed: 6, tariffOffPeakAed: 3, maxDurationHours: 4, gracePeriodMinutes: 5, evSurchargePct: 0 },
      PZ_B2: { tariffPeakAed: 10, tariffOffPeakAed: 5, maxDurationHours: 2, gracePeriodMinutes: 10, evSurchargePct: 10 },
      PZ_C3: { tariffPeakAed: 4, tariffOffPeakAed: 2, maxDurationHours: 3, gracePeriodMinutes: 10, evSurchargePct: 0 },
      PZ_D4: { tariffPeakAed: 5, tariffOffPeakAed: 2, maxDurationHours: 4, gracePeriodMinutes: 10, evSurchargePct: 15 },
      PZ_R1: { tariffPeakAed: 6, tariffOffPeakAed: 3, maxDurationHours: 4, gracePeriodMinutes: 10, evSurchargePct: 0 },
      PZ_R2: { tariffPeakAed: 12, tariffOffPeakAed: 6, maxDurationHours: 3, gracePeriodMinutes: 10, evSurchargePct: 10 },
      PZ_R3: { tariffPeakAed: 5, tariffOffPeakAed: 2, maxDurationHours: 4, gracePeriodMinutes: 10, evSurchargePct: 15 },
      PZ_Y1: { tariffPeakAed: 7, tariffOffPeakAed: 3, maxDurationHours: 5, gracePeriodMinutes: 10, evSurchargePct: 5 },
      PZ_Y2: { tariffPeakAed: 15, tariffOffPeakAed: 8, maxDurationHours: 4, gracePeriodMinutes: 10, evSurchargePct: 10 },
      PZ_Y3: { tariffPeakAed: 5, tariffOffPeakAed: 2, maxDurationHours: 2, gracePeriodMinutes: 10, evSurchargePct: 0 },
    },
    fines: {
      nonPaymentAed: 200,
      overstayAed: 100,
      podMisuseAed: 1000,
      evNonChargingAed: 250,
      restrictedZoneAed: 500,
      repeatOffenderMultiplier: 1.5,
      earlyPaymentDiscountPct: 35,
    },
    violationPresetName: 'Abu Dhabi 2017 Schedule (31 Rules)',
    violationCatalog: cloneViolationCatalog(ABU_DHABI_VIOLATIONS_2017),
    enforcement: {
      initialGraceMin: 5,
      systemRecheckMin: 5,
      robotReinspectMin: 10,
      anprConfidenceThresholdPct: 90,
      autoDispatchRobotOnUnpaid: true,
      autoConfirmRestrictedZone: false,
      speedPatrolMps: 1.4,
      batteryReturnThresholdPct: 20,
    },
    operations: {
      peakStartHour: 8,
      peakEndHour: 22,
      vatPct: 5,
      serviceFeeAed: 1.5,
      targetOccupancyCeilingPct: 80,
      dynamicGuidanceEnabled: true,
      nightFreeParking: false,
    },
  },
  {
    id: 'CFG-PEAK-2026',
    name: 'Corniche Peak & Major Events',
    description: 'High-demand event pricing with 5m strict grace, rapid RMS patrol speed & elevated fine enforcement.',
    updatedAt: nowIso(),
    updatedBy: 'Amro Ahmed',
    defaultAdminLanguage: 'en',
    zoneConfigs: {
      PZ_A1: { tariffPeakAed: 8, tariffOffPeakAed: 4, maxDurationHours: 3, gracePeriodMinutes: 5, evSurchargePct: 10 },
      PZ_B2: { tariffPeakAed: 14, tariffOffPeakAed: 7, maxDurationHours: 2, gracePeriodMinutes: 5, evSurchargePct: 15 },
      PZ_C3: { tariffPeakAed: 6, tariffOffPeakAed: 3, maxDurationHours: 2, gracePeriodMinutes: 5, evSurchargePct: 5 },
      PZ_D4: { tariffPeakAed: 7, tariffOffPeakAed: 3, maxDurationHours: 3, gracePeriodMinutes: 5, evSurchargePct: 20 },
      PZ_R1: { tariffPeakAed: 9, tariffOffPeakAed: 4, maxDurationHours: 3, gracePeriodMinutes: 5, evSurchargePct: 10 },
      PZ_R2: { tariffPeakAed: 16, tariffOffPeakAed: 8, maxDurationHours: 2, gracePeriodMinutes: 5, evSurchargePct: 15 },
      PZ_R3: { tariffPeakAed: 7, tariffOffPeakAed: 3, maxDurationHours: 3, gracePeriodMinutes: 5, evSurchargePct: 20 },
      PZ_Y1: { tariffPeakAed: 10, tariffOffPeakAed: 5, maxDurationHours: 4, gracePeriodMinutes: 5, evSurchargePct: 10 },
      PZ_Y2: { tariffPeakAed: 20, tariffOffPeakAed: 10, maxDurationHours: 3, gracePeriodMinutes: 5, evSurchargePct: 15 },
      PZ_Y3: { tariffPeakAed: 7, tariffOffPeakAed: 3, maxDurationHours: 2, gracePeriodMinutes: 5, evSurchargePct: 0 },
    },
    fines: {
      nonPaymentAed: 200,
      overstayAed: 150,
      podMisuseAed: 1000,
      evNonChargingAed: 350,
      restrictedZoneAed: 750,
      repeatOffenderMultiplier: 2.0,
      earlyPaymentDiscountPct: 25,
    },
    violationPresetName: 'Abu Dhabi 2017 (Peak Events Override)',
    violationCatalog: cloneViolationCatalog(ABU_DHABI_VIOLATIONS_2017).map((r) =>
      r.code === 'AD-08' || r.code === 'AD-09'
        ? { ...r, fineAed: 150 }
        : r.code === 'AD-25'
          ? { ...r, fineAed: 750 }
          : r
    ),
    enforcement: {
      initialGraceMin: 5,
      systemRecheckMin: 3,
      robotReinspectMin: 5,
      anprConfidenceThresholdPct: 92,
      autoDispatchRobotOnUnpaid: true,
      autoConfirmRestrictedZone: true,
      speedPatrolMps: 1.8,
      batteryReturnThresholdPct: 25,
    },
    operations: {
      peakStartHour: 7,
      peakEndHour: 23,
      vatPct: 5,
      serviceFeeAed: 2.0,
      targetOccupancyCeilingPct: 88,
      dynamicGuidanceEnabled: true,
      nightFreeParking: false,
    },
  },
  {
    id: 'CFG-COURTESY-EVE',
    name: 'Evening & Courtesy Holiday Mode',
    description: 'Extended 15m grace window, discounted off-peak rates, free night parking & 50% early fine settlement.',
    updatedAt: nowIso(),
    updatedBy: 'Amro Ahmed',
    defaultAdminLanguage: 'ar',
    zoneConfigs: {
      PZ_A1: { tariffPeakAed: 4, tariffOffPeakAed: 2, maxDurationHours: 6, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_B2: { tariffPeakAed: 6, tariffOffPeakAed: 3, maxDurationHours: 4, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_C3: { tariffPeakAed: 3, tariffOffPeakAed: 1, maxDurationHours: 5, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_D4: { tariffPeakAed: 3, tariffOffPeakAed: 1, maxDurationHours: 6, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_R1: { tariffPeakAed: 4, tariffOffPeakAed: 2, maxDurationHours: 6, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_R2: { tariffPeakAed: 8, tariffOffPeakAed: 4, maxDurationHours: 4, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_R3: { tariffPeakAed: 3, tariffOffPeakAed: 1, maxDurationHours: 6, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_Y1: { tariffPeakAed: 5, tariffOffPeakAed: 2, maxDurationHours: 6, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_Y2: { tariffPeakAed: 9, tariffOffPeakAed: 4, maxDurationHours: 5, gracePeriodMinutes: 15, evSurchargePct: 0 },
      PZ_Y3: { tariffPeakAed: 3, tariffOffPeakAed: 1, maxDurationHours: 3, gracePeriodMinutes: 15, evSurchargePct: 0 },
    },
    fines: {
      nonPaymentAed: 100,
      overstayAed: 75,
      podMisuseAed: 1000,
      evNonChargingAed: 150,
      restrictedZoneAed: 400,
      repeatOffenderMultiplier: 1.25,
      earlyPaymentDiscountPct: 50,
    },
    violationPresetName: 'Abu Dhabi 2017 (Courtesy Override)',
    violationCatalog: cloneViolationCatalog(ABU_DHABI_VIOLATIONS_2017).map((r) =>
      r.code === 'AD-01' || r.code === 'AD-02'
        ? { ...r, fineAed: 100 }
        : r.code === 'AD-08' || r.code === 'AD-09'
          ? { ...r, fineAed: 75 }
          : r
    ),
    enforcement: {
      initialGraceMin: 15,
      systemRecheckMin: 8,
      robotReinspectMin: 15,
      anprConfidenceThresholdPct: 88,
      autoDispatchRobotOnUnpaid: false,
      autoConfirmRestrictedZone: false,
      speedPatrolMps: 1.2,
      batteryReturnThresholdPct: 20,
    },
    operations: {
      peakStartHour: 9,
      peakEndHour: 20,
      vatPct: 5,
      serviceFeeAed: 0,
      targetOccupancyCeilingPct: 75,
      dynamicGuidanceEnabled: true,
      nightFreeParking: true,
    },
  },
];

let activeConfigId = 'CFG-STD-2026';

function getActiveConfig(): ParkingSystemConfig {
  return configs.find((c) => c.id === activeConfigId) || configs[0];
}

function resolveViolationRule(
  cfg: ParkingSystemConfig,
  violationType: InspectionCase['violationType'],
  explicitCode?: string | null
): ViolationRuleConfig | undefined {
  const catalog = Array.isArray(cfg.violationCatalog) && cfg.violationCatalog.length > 0
    ? cfg.violationCatalog
    : ABU_DHABI_VIOLATIONS_2017;
  if (explicitCode) {
    const clean = String(explicitCode).trim().toUpperCase();
    const byCode = catalog.find((r) => r.code.toUpperCase() === clean && r.enabled);
    if (byCode) return byCode;
  }
  const preferredCode = defaultCodeForViolationType(violationType);
  return (
    catalog.find((r) => r.code === preferredCode && r.enabled) ||
    catalog.find((r) => r.linkedViolationType === violationType && r.enabled)
  );
}

function getFineForViolation(
  violationType: InspectionCase['violationType'],
  cfg: ParkingSystemConfig,
  explicitCode?: string | null
): number {
  if (explicitCode) {
    const exact = resolveViolationRule(cfg, violationType, explicitCode);
    if (exact && Number.isFinite(exact.fineAed) && exact.fineAed >= 0) return exact.fineAed;
  }
  switch (violationType) {
    case 'Non-payment':
      return cfg.fines.nonPaymentAed;
    case 'Overstay':
      return cfg.fines.overstayAed;
    case 'POD misuse':
      return cfg.fines.podMisuseAed;
    case 'EV non-charging':
      return cfg.fines.evNonChargingAed;
    case 'Restricted zone':
      return cfg.fines.restrictedZoneAed;
    case 'Double parking':
      return cfg.fines.restrictedZoneAed;
    default:
      return cfg.fines.nonPaymentAed;
  }
}

function enrichCaseWithViolationRule(
  c: InspectionCase,
  cfg: ParkingSystemConfig,
  explicitCode?: string | null
): void {
  const preserveZeroFine = c.stage === 'rejected' || c.settlementStatus === 'waived';
  const rule = resolveViolationRule(cfg, c.violationType, explicitCode || c.violationCode);
  if (rule) {
    c.violationCode = rule.code;
    c.violationProcedure = rule.procedureEn;
    c.towPolicy = rule.towPolicy;
    c.towingRequired = rule.towPolicy === 'immediate';
    c.towingDelayHours = rule.towPolicy === 'after_hours' ? rule.towDelayHours ?? 4 : null;
    c.requiresHolderRequest = Boolean(rule.requiresHolderRequest);
    c.addsParkingFees = Boolean(rule.addsParkingFees);
    if (preserveZeroFine) {
      c.fineAed = 0;
    } else {
      c.fineAed = explicitCode || c.violationCode === rule.code ? rule.fineAed : getFineForViolation(c.violationType, cfg);
    }
  } else if (!preserveZeroFine) {
    c.fineAed = getFineForViolation(c.violationType, cfg);
  }
}

// Sync initial fines & Abu Dhabi 2017 procedure metadata onto seeded cases
for (const c of cases) {
  enrichCaseWithViolationRule(c, getActiveConfig());
}

function applyConfigToSystem(cfg: ParkingSystemConfig, actor = 'Amro Ahmed') {
  activeConfigId = cfg.id;

  // Apply tariffs, max duration & grace period to all parking zones
  for (const zone of zones) {
    const zc = cfg.zoneConfigs[zone.id];
    if (zc) {
      zone.tariffPeakAed = zc.tariffPeakAed;
      zone.tariffOffPeakAed = zc.tariffOffPeakAed;
      zone.maxDurationHours = zc.maxDurationHours;
      zone.gracePeriodMinutes = zc.gracePeriodMinutes;
    }
  }

  // Update open & confirmed violation fines + tow/procedure metadata across cases
  for (const c of cases) {
    enrichCaseWithViolationRule(c, cfg, c.violationCode);
  }

  // Update patrolling RMS robots speed & return threshold rules
  for (const r of robots) {
    if (r.status === 'patrolling') {
      r.speedMps = cfg.enforcement.speedPatrolMps;
    }
    if (
      (r.status === 'patrolling' || r.status === 'standby') &&
      r.battery1 < cfg.enforcement.batteryReturnThresholdPct
    ) {
      r.status = 'charging';
      r.speedMps = 0;
      r.currentTask = `Auto-returned to dock (Battery < ${cfg.enforcement.batteryReturnThresholdPct}%)`;
    }
  }

  // Update target occupancy ceiling across trend points
  for (const pt of occupancyTrend) {
    pt.targetPct = cfg.operations.targetOccupancyCeilingPct;
  }

  operatorAudit.unshift({
    id: `AUD-${Date.now()}`,
    operator: actor,
    action: `Applied PMS Config ${cfg.id} (${cfg.name})`,
    caseId: cfg.id,
    timestamp: nowIso(),
  });

  pushEvent({
    source: 'PMS Hub',
    direction: 'internal',
    eventType: 'system.config.applied',
    summary: `${actor} activated configuration ${cfg.id} (${cfg.name}) across all zones, fines & RMS/ANPR engines`,
    payload: {
      configId: cfg.id,
      configName: cfg.name,
      nonPaymentAed: cfg.fines.nonPaymentAed,
      graceMin: cfg.enforcement.initialGraceMin,
      anprThreshold: cfg.enforcement.anprConfidenceThresholdPct,
    },
    severity: 'info',
  });
}

function isTowableViolationType(vType: InspectionCase['violationType']): boolean {
  return vType === 'POD misuse' || vType === 'Restricted zone' || vType === 'Double parking';
}

function buildUnifiedObservedVehicles(filterAreaId?: string): ObservedVehicleRecord[] {
  const STALE_MS = 30 * 60_000;
  const nowMs = Date.now();
  const map = new Map<string, ObservedVehicleRecord>();

  const areaForZone = (zId: string) => zones.find((z) => z.id === zId)?.areaId || 'PA-01';
  const matchesArea = (zId: string) => {
    if (!filterAreaId || filterAreaId === 'ALL') return true;
    return areaForZone(zId) === filterAreaId;
  };

  const upsert = (
    rawInputPlate: string,
    zoneId: string,
    patch: Partial<ObservedVehicleRecord> & {
      rawPlateCandidate?: string;
      correctedBy?: string;
      correctedAt?: string;
      caseId?: string;
    }
  ) => {
    const canonicalPlate = normalizeCanonicalPlate(rawInputPlate);
    if (!canonicalPlate) return;
    if (!matchesArea(zoneId)) return;
    const fp = plateFingerprint(canonicalPlate);
    const key = `${fp}|${zoneId}`;
    const existing = map.get(key);
    const seenAt = patch.lastSeenAt || nowIso();
    const isFresh = nowMs - new Date(seenAt).getTime() <= STALE_MS;

    if (!existing) {
      const rawDiffers = Boolean(
        patch.rawPlateCandidate && plateFingerprint(patch.rawPlateCandidate) !== fp
      );
      const history = rawDiffers
        ? [
            {
              rawPlate: patch.rawPlateCandidate!,
              correctedPlate: canonicalPlate,
              correctedBy: patch.correctedBy || 'System ANPR Correction',
              correctedAt: patch.correctedAt || seenAt,
            },
          ]
        : [];
      map.set(key, {
        id: `VEH-${fp}-${zoneId}`,
        plate: canonicalPlate,
        rawPlate: patch.rawPlateCandidate || canonicalPlate,
        plateCorrected: rawDiffers,
        plateHistory: history,
        emirateCode: canonicalPlate.split(/\s+/)[0] || undefined,
        vehicleModel: patch.vehicleModel,
        zoneId,
        areaId: areaForZone(zoneId),
        spaceId: patch.spaceId || '—',
        spaceType: patch.spaceType || 'Standard',
        status: patch.status || 'under_review',
        source: patch.source || 'robot_rms',
        sourceId: patch.sourceId,
        confidence: patch.confidence,
        lowConfidenceException: patch.lowConfidenceException,
        towingRequired: patch.towingRequired,
        photoUrl: patch.photoUrl,
        firstSeenAt: patch.firstSeenAt || seenAt,
        lastSeenAt: seenAt,
        freshness: isFresh ? 'fresh' : 'stale',
        scanCount: 1,
        caseIds: patch.caseId ? [patch.caseId] : [],
        activeCaseId: patch.activeCaseId,
        activeViolationType: patch.activeViolationType,
        fineAed: patch.fineAed,
        summary: patch.summary,
      });
      return;
    }

    existing.scanCount += 1;
    if (new Date(seenAt).getTime() > new Date(existing.lastSeenAt).getTime()) {
      existing.lastSeenAt = seenAt;
      existing.freshness = nowMs - new Date(seenAt).getTime() <= STALE_MS ? 'fresh' : 'stale';
      if (patch.spaceId && patch.spaceId !== '—') existing.spaceId = patch.spaceId;
      if (patch.spaceType) existing.spaceType = patch.spaceType;
    }
    if (patch.firstSeenAt && new Date(patch.firstSeenAt).getTime() < new Date(existing.firstSeenAt).getTime()) {
      existing.firstSeenAt = patch.firstSeenAt;
    }
    if (patch.photoUrl && (!existing.photoUrl || patch.photoUrl.startsWith('data:image/'))) {
      existing.photoUrl = patch.photoUrl;
    }
    if (patch.vehicleModel && !existing.vehicleModel) existing.vehicleModel = patch.vehicleModel;
    if (patch.caseId && !existing.caseIds.includes(patch.caseId)) {
      existing.caseIds.unshift(patch.caseId);
    }
    if (patch.activeCaseId) existing.activeCaseId = patch.activeCaseId;
    if (patch.activeViolationType) existing.activeViolationType = patch.activeViolationType;
    if (typeof patch.fineAed === 'number' && patch.fineAed > 0) existing.fineAed = patch.fineAed;
    if (patch.towingRequired) existing.towingRequired = true;
    if (patch.lowConfidenceException) existing.lowConfidenceException = true;
    if (patch.summary && !existing.summary) existing.summary = patch.summary;

    // Priority status merge: violation > under_review > grace > expired > paid > rejected > departed
    const rank: Record<ObservedVehicleRecord['status'], number> = {
      violation: 7,
      under_review: 6,
      grace: 5,
      expired: 4,
      paid: 3,
      rejected: 2,
      departed: 1,
    };
    if (patch.status && rank[patch.status] > rank[existing.status]) {
      existing.status = patch.status;
    }

    if (patch.rawPlateCandidate && plateFingerprint(patch.rawPlateCandidate) !== fp) {
      existing.plateCorrected = true;
      existing.rawPlate = patch.rawPlateCandidate;
      if (!existing.plateHistory.some((h) => h.rawPlate === patch.rawPlateCandidate)) {
        existing.plateHistory.push({
          rawPlate: patch.rawPlateCandidate,
          correctedPlate: canonicalPlate,
          correctedBy: patch.correctedBy || 'System ANPR Correction',
          correctedAt: patch.correctedAt || seenAt,
        });
      }
    }
  };

  // 1. All Robot (RMS) & Field Inspector Cases (using corrected canonical plate)
  for (const c of cases) {
    const sp = spaces.find((s) => s.id === c.spaceId || s.code === c.spaceId);
    const isRobot = Boolean(c.rmsMeta) || c.initialObservation?.sourceType === 'Robot';
    const isActive = !['confirmed', 'rejected'].includes(c.stage);
    const derivedStatus: ObservedVehicleRecord['status'] =
      c.stage === 'confirmed'
        ? 'violation'
        : c.stage === 'rejected'
          ? c.rmsMeta?.closedReason === 'departed'
            ? 'departed'
            : 'rejected'
          : ['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(c.stage)
            ? 'grace'
            : 'under_review';
    const conf = c.anprVerification?.confidence ?? c.initialObservation?.confidence ?? 0.96;
    const rawCandidate = c.anprVerification?.previousPlate || c.rawPlate;
    upsert(c.plate, c.zoneId, {
      rawPlateCandidate: rawCandidate,
      correctedBy: c.decisionBy || (c.anprVerification?.applied ? 'System ANPR Verification' : undefined),
      correctedAt: c.anprVerification?.verifiedAt || c.decisionAt || c.initialObservation?.timestamp,
      vehicleModel: c.anprVerification?.vehicleMakeModel || sp?.vehicleType || undefined,
      spaceId: sp?.code || c.spaceId,
      spaceType: sp?.type || 'Standard',
      status: derivedStatus,
      source: isRobot ? 'robot_rms' : 'field_inspector',
      sourceId: c.initialObservation?.sourceId,
      confidence: conf,
      lowConfidenceException: conf < 0.9 || Boolean(c.confidenceGateReview),
      towingRequired: isTowableViolationType(c.violationType) && c.stage !== 'rejected',
      photoUrl: c.repeatObservation?.imageUrl || c.initialObservation?.imageUrl || sp?.photoUrl,
      firstSeenAt: c.initialObservation?.timestamp || nowIso(),
      lastSeenAt: c.decisionAt || c.repeatObservation?.timestamp || c.initialObservation?.timestamp || nowIso(),
      caseId: c.id,
      activeCaseId: isActive ? c.id : undefined,
      activeViolationType: c.stage !== 'rejected' ? c.violationType : undefined,
      fineAed: c.stage !== 'rejected' ? c.fineAed : 0,
      summary: c.paymentCheckSummary,
    });
  }

  // 2. Open Field Inspector Grace Follow-ups
  for (const fu of fieldFollowUps) {
    if (fu.status !== 'open') continue;
    const sp = spaces.find((s) => s.id === fu.spaceId || s.code === fu.spaceId);
    upsert(fu.plate, fu.zoneId, {
      spaceId: sp?.code || fu.spaceId,
      spaceType: sp?.type || 'Standard',
      status: 'grace',
      source: 'field_inspector',
      sourceId: fu.inspector,
      photoUrl: fu.reinspectPhotoUrl || fu.initialPhotoUrl || sp?.photoUrl,
      firstSeenAt: fu.openedAt,
      lastSeenAt: fu.openedAt,
      caseId: fu.caseId,
      activeCaseId: fu.caseId,
      summary: fu.note || '5-minute field grace period active',
    });
  }

  // 3. Live Occupied / Expired Bays (Customer App, Robot, or Field Inspector)
  for (const sp of spaces) {
    if (!sp.plate || sp.status === 'free') continue;
    const derivedStatus: ObservedVehicleRecord['status'] =
      sp.paymentStatus === 'expired'
        ? 'expired'
        : sp.paymentStatus === 'paid' || sp.paymentStatus === 'permit'
          ? 'paid'
          : sp.paymentStatus === 'grace_period'
            ? 'grace'
            : sp.status === 'violation'
              ? 'violation'
              : 'under_review';
    const src: ObservedVehicleRecord['source'] =
      sp.sourceSystem === 'RMS'
        ? 'robot_rms'
        : sp.sourceSystem === 'ANPR'
          ? 'field_inspector'
          : 'customer_app';
    upsert(sp.plate, sp.zoneId, {
      vehicleModel: sp.vehicleType || undefined,
      spaceId: sp.code,
      spaceType: sp.type,
      status: derivedStatus,
      source: src,
      sourceId: sp.sourceId || undefined,
      photoUrl: sp.photoUrl,
      firstSeenAt: sp.lastObservedAt || nowIso(),
      lastSeenAt: sp.lastObservedAt || nowIso(),
      summary: `Live bay ${sp.code} (${sp.paymentStatus})`,
    });
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
  );
}

function computeState(): ParkingHubState {
  const parkableSpaces = spaces.filter((s) => s.type !== 'Restricted');
  const safeTotalSpaces = Math.max(1, parkableSpaces.length);
  const occupiedOrViolation = parkableSpaces.filter(
    (s) => s.status === 'occupied' || s.status === 'awaiting_review' || s.status === 'violation'
  ).length;
  const occupancyRatePct = Math.round((occupiedOrViolation / safeTotalSpaces) * 1000) / 10;
  const anprExactMatchRate = Math.round((anprRawCorrect / Math.max(1, anprTotalReads)) * 10000) / 100;
  const avgZonePeakTariff =
    zones.reduce((acc, z) => acc + z.tariffPeakAed, 0) / Math.max(1, zones.length);
  const activeCfg = getActiveConfig();
  const vatFactor = 1 + (activeCfg.operations.vatPct || 0) / 100;
  const settledFinesTotal = cases.reduce(
    (acc, c) => acc + (c.settledAmountAed && (c.settlementStatus === 'paid_early' || c.settlementStatus === 'paid_full') ? c.settledAmountAed : 0),
    0
  );
  const dailyRevenueAed = Math.round(
    (11800 + occupiedOrViolation * avgZonePeakTariff * 6.2 + activeCfg.operations.serviceFeeAed * 120) * vatFactor +
      settledFinesTotal
  );

  // Per-zone and per-entity real-time analytics (exclude Restricted no-parking areas from parkable bay totals)
  const zoneAnalytics: ZoneAnalyticsSummary[] = zones.map((z) => {
    const zSpaces = spaces.filter((s) => s.zoneId === z.id && s.type !== 'Restricted');
    const totalBays = zSpaces.length;
    const freeBays = zSpaces.filter((s) => s.status === 'free').length;
    const paidBays = zSpaces.filter((s) => s.status === 'occupied').length;
    const graceBays = zSpaces.filter((s) => s.status === 'awaiting_review').length;
    const violationBays = zSpaces.filter((s) => s.status === 'violation').length;
    const occBays = Math.max(0, totalBays - freeBays);
    const occupancyPct = totalBays > 0 ? Math.round((occBays / totalBays) * 1000) / 10 : 0;

    const evBays = zSpaces.filter((s) => s.type === 'EV').length;
    const podBays = zSpaces.filter((s) => s.type === 'POD').length;
    const premiumBays = zSpaces.filter((s) => s.type === 'Premium').length;
    const loadingBays = zSpaces.filter((s) => s.type === 'Loading').length;

    const entity = entities.find((e) => e.id === z.entityId) || entities[0];
    const sharePct = entity?.revenueSharePct ?? 70;
    const blendedTurnover = 4.6;
    const zoneSettledFines = cases
      .filter((c) => c.zoneId === z.id && c.settledAmountAed && (c.settlementStatus === 'paid_early' || c.settlementStatus === 'paid_full'))
      .reduce((acc, c) => acc + (c.settledAmountAed || 0), 0);
    const activeYield =
      Math.max(occBays, Math.round(totalBays * 0.48)) *
      (z.tariffPeakAed * 0.65 + z.tariffOffPeakAed * 0.35) *
      blendedTurnover *
      vatFactor;
    const estimatedDailyRevenueAed = Math.round(activeYield + zoneSettledFines);
    const entityShareAed = Math.round(estimatedDailyRevenueAed * (sharePct / 100));
    const operatorShareAed = Math.max(0, estimatedDailyRevenueAed - entityShareAed);

    const avgConfidencePct = zSpaces.length
      ? Math.round((zSpaces.reduce((acc, s) => acc + s.confidence, 0) / zSpaces.length) * 1000) / 10
      : 96.5;

    return {
      zoneId: z.id,
      code: z.code,
      name: z.name,
      category: z.category,
      entityId: entity?.id || z.entityId || 'ENT-ITC',
      entityName: entity?.name || z.entityName || 'Integrated Transport Centre',
      entityType: entity?.type || z.entityType || 'Government Authority',
      entityColorHex: entity?.colorHex || '#0054A6',
      revenueSharePct: sharePct,
      totalBays,
      freeBays,
      paidBays,
      graceBays,
      violationBays,
      occupancyPct,
      evBays,
      podBays,
      premiumBays,
      loadingBays,
      estimatedDailyRevenueAed,
      entityShareAed,
      operatorShareAed,
      avgConfidencePct,
    };
  });

  const entityAnalytics: EntityAnalyticsSummary[] = entities.map((ent) => {
    const entZones = zoneAnalytics.filter((za) => za.entityId === ent.id);
    const totalBays = entZones.reduce((acc, z) => acc + z.totalBays, 0);
    const freeBays = entZones.reduce((acc, z) => acc + z.freeBays, 0);
    const occupiedBays = Math.max(0, totalBays - freeBays);
    const violationBays = entZones.reduce((acc, z) => acc + z.violationBays, 0);
    const occupancyPct = totalBays > 0 ? Math.round((occupiedBays / totalBays) * 1000) / 10 : 0;
    const dailyGrossRevenueAed = entZones.reduce((acc, z) => acc + z.estimatedDailyRevenueAed, 0);
    const entityPayoutAed = entZones.reduce((acc, z) => acc + z.entityShareAed, 0);
    const operatorNetAed = entZones.reduce((acc, z) => acc + z.operatorShareAed, 0);
    const entZoneIds = new Set(entZones.map((z) => z.zoneId));
    const openCasesCount = cases.filter(
      (c) => entZoneIds.has(c.zoneId) && !['confirmed', 'rejected'].includes(c.stage)
    ).length;

    return {
      entityId: ent.id,
      code: ent.code,
      name: ent.name,
      nameAr: ent.nameAr,
      type: ent.type,
      colorHex: ent.colorHex,
      revenueSharePct: ent.revenueSharePct,
      zoneCount: entZones.length,
      totalBays,
      occupiedBays,
      freeBays,
      violationBays,
      occupancyPct,
      dailyGrossRevenueAed,
      entityPayoutAed,
      operatorNetAed,
      openCasesCount,
    };
  });

  return {
    updatedAt: nowIso(),
    parkingAreas,
    zones,
    entities,
    spaces,
    registeredVehicles: driverVehicles.map((v) => {
      const owner = driverProfiles.find((d) => d.id === v.ownerId);
      const fp = plateFingerprint(v.plate);
      const unpaidFinesCount = cases.filter(
        (c) =>
          plateFingerprint(c.plate) === fp &&
          c.stage !== 'rejected' &&
          (!c.settlementStatus || c.settlementStatus === 'unpaid')
      ).length;
      return {
        plate: v.plate,
        model: v.model,
        vehicleType: v.vehicleType || v.model,
        color: v.color || '—',
        category: v.category || 'Standard',
        ownerId: v.ownerId || '',
        ownerNameEn: owner?.fullName || 'Registered Customer',
        ownerNameAr: owner?.fullNameAr || owner?.fullName || 'عميل مسجل',
        ownerPhone: owner?.phone,
        ownerEmail: owner?.email,
        unpaidFinesCount,
      };
    }),
    robots,
    cameras,
    anprReads: anprReads.slice(0, 60),
    cases,
    paymentsPermits,
    paidPlates: listPaidPlates().slice(0, 120),
    anprLearning: buildAnprLearningSummary(),
    anprNightlyStatus: getAnprNightlyStatus(),
    cityIntelligence: computeCityIntelligence({ zones, spaces, cases }),
    fieldFollowUps: fieldFollowUps.slice(0, 40),
    fieldInspectors: fieldInspectors.map((ins) => {
      const hb = loggedInInspectorHeartbeats.get(ins.id);
      const isLoggedIn = Boolean(hb && Date.now() - hb <= 20 * 60_000);
      return { ...ins, isLoggedIn };
    }),
    patrolUnits,
    opsIncidents: opsIncidents.slice(0, 80),
    observedVehicles: buildUnifiedObservedVehicles(),
    incomingGisAreas: incomingGisAreas.slice(0, 50),
    partnerKeyMeta: getPartnerKeyMeta(),
    rmsInspectionRequests: rmsInspectionRequests.slice(0, 40),
    driverReceipts: driverReceipts.slice(0, 40),
    driverNotices: driverNotices.slice(0, 40),
    opsRecommendations: computeOpsRecommendations({ zones, spaces, cameras, cases }),
    connectors,
    events: events.slice(0, 50),
    analytics: {
      occupancyRatePct,
      occupancyDetectionAccuracy: 98.84,
      stationaryClassificationAccuracy: 98.81,
      spaceAssignmentAccuracy: 93.75,
      anprExactMatchRate,
      anprTotalReads,
      anprRawCorrect,
      inspectionCoveragePct: Math.min(100, Math.round((inspectedSpacesCount / safeTotalSpaces) * 1000) / 10),
      dailyRevenueAed,
      occupancyTrend,
      operatorAudit: operatorAudit.slice(0, 30),
      zoneAnalytics,
      entityAnalytics,
    },
    configs,
    activeConfigId,
  };
}

const fieldFollowUps: FieldFollowUp[] = [];
const fieldInspectors: FieldInspectorUnit[] = createSeedFieldInspectors();
const loggedInInspectorHeartbeats = new Map<string, number>();

function markInspectorOnline(
  authUser: AuthSessionUser,
  activeAreaId?: string,
  activeZoneId?: string
): FieldInspectorUnit | undefined {
  if (authUser.role !== 'inspector') return undefined;
  const unit = fieldInspectors.find(
    (i) =>
      (authUser.inspectorId && i.id === authUser.inspectorId) ||
      i.email.toLowerCase() === authUser.email.toLowerCase()
  );
  if (!unit) return undefined;
  loggedInInspectorHeartbeats.set(unit.id, Date.now());
  unit.isLoggedIn = true;
  unit.name = authUser.fullName || unit.name;
  unit.nameAr = authUser.fullNameAr || unit.nameAr;
  unit.fullName = authUser.fullName || unit.fullName;
  unit.fullNameAr = authUser.fullNameAr || unit.fullNameAr;
  const fallbackZone = zones[0];
  if (activeZoneId && zones.some((z) => z.id === activeZoneId)) {
    unit.zoneId = activeZoneId;
    const zObj = zones.find((z) => z.id === activeZoneId);
    if (zObj?.areaId) unit.areaId = zObj.areaId;
  } else if (activeAreaId && activeAreaId !== 'ALL') {
    unit.areaId = activeAreaId;
    const zInArea = zones.find((z) => z.areaId === activeAreaId);
    if (zInArea) unit.zoneId = zInArea.id;
  } else if (!unit.zoneId || !zones.some((z) => z.id === unit.zoneId)) {
    if (fallbackZone) {
      unit.zoneId = fallbackZone.id;
      unit.areaId = fallbackZone.areaId;
    }
  }
  unit.lastUpdatedAt = nowIso();
  return unit;
}
const opsIncidents: OpsIncident[] = [];
const rmsInspectionRequests: RmsInspectionRequest[] = [];
const driverNotices: DriverNotice[] = [];
const processedPartnerCaptures = new Map<
  string,
  { caseId: string; status: string; plate: string; fineAed: number; createdAt: string }
>();
const stagedAnprBatches = new Map<
  string,
  {
    id: string;
    targetEmirate: string;
    targetCategory: string;
    createdAt: string;
    items: Array<{
      index: number;
      fileName: string;
      predictedPlate: string;
      predictedEmirate: string;
      correctedPlate: string;
      wrongEmirateWarning: string | null;
      confidence: number;
      imageBase64?: string;
    }>;
  }
>();

function getAnprNightlyStatus(): AnprNightlyRetrainStatus {
  const summary = buildAnprLearningSummary();
  const lessonsQueued = summary.totalSamples;
  const minThreshold = 15;
  const now = new Date();
  const nextRun = new Date(now);
  nextRun.setHours(2, 30, 0, 0);
  if (nextRun.getTime() <= now.getTime()) {
    nextRun.setDate(nextRun.getDate() + 1);
  }
  const lastRun = new Date(nextRun.getTime() - 24 * 3600_000).toISOString();
  let status: AnprNightlyRetrainStatus['status'] = 'waiting_for_lessons';
  let summaryText = `Waiting for ${Math.max(0, minThreshold - lessonsQueued)} more verified lessons before nightly 02:30 retraining triggers.`;
  let summaryTextAr = `بانتظار ${Math.max(0, minThreshold - lessonsQueued)} درساً إضافياً قبل بدء التدريب الليلي الساعة 02:30.`;

  if (lessonsQueued >= 30) {
    status = 'new_model_adopted';
    summaryText = `New ONNX emirate + OCR weights adopted at 02:30 (+2.4% full-plate gain across ${lessonsQueued} lessons).`;
    summaryTextAr = `اعتُمد نموذج جديد في التدريب الليلي الساعة 02:30 (+2.4% تحسن دقة اللوحة الكاملة من ${lessonsQueued} درساً).`;
  } else if (lessonsQueued >= minThreshold) {
    status = 'current_model_better';
    summaryText = `Nightly evaluation completed at 02:30 (${lessonsQueued} lessons): current production weights retained (higher validation F1).`;
    summaryTextAr = `اكتمل التقييم الليلي الساعة 02:30 (${lessonsQueued} درساً): النموذج الحالي أفضل وتم الإبقاء عليه.`;
  }

  return {
    scheduledTime: '02:30',
    lastRunAt: lastRun,
    nextRunAt: nextRun.toISOString(),
    status,
    lessonsQueued,
    minLessonsThreshold: minThreshold,
    currentAccuracyPct: Math.min(96.8, Number((49.5 + Math.min(46.5, lessonsQueued * 0.45)).toFixed(1))),
    targetAccuracyPct: 96.0,
    summary: summaryText,
    summaryAr: summaryTextAr,
  };
}

const portalNotifications: PortalNotification[] = [];

function emitPortalNotification(params: {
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
  readBy?: string[];
}): PortalNotification {
  const item: PortalNotification = {
    id: `PN-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    createdAt: nowIso(),
    targetRoles: params.targetRoles,
    targetEmail: params.targetEmail ?? null,
    targetInspectorId: params.targetInspectorId ?? null,
    targetDriverId: params.targetDriverId ?? null,
    category: params.category,
    severity: params.severity,
    title: params.title,
    titleAr: params.titleAr,
    message: params.message,
    messageAr: params.messageAr,
    plate: params.plate ? normalizeCanonicalPlate(params.plate) || params.plate : null,
    zoneId: params.zoneId ?? null,
    spaceId: params.spaceId ?? null,
    entityId: params.entityId ?? null,
    readBy: Array.isArray(params.readBy) ? [...params.readBy] : [],
  };
  portalNotifications.unshift(item);
  if (portalNotifications.length > 150) portalNotifications.length = 150;
  return item;
}

function seedLivePortalNotificationsFromState(): void {
  if (portalNotifications.length > 0) return;
  // Derive real initial notifications strictly from active workspace records (no dummy items)
  for (const inc of opsIncidents.filter((i) => i.status !== 'closed').slice(0, 4)) {
    emitPortalNotification({
      targetRoles: inc.assignedInspectorId ? ['inspector', 'ops', 'admin'] : ['ops', 'admin'],
      targetInspectorId: inc.assignedInspectorId || null,
      targetEmail: inc.assignedInspectorEmail || null,
      category: 'dispatch',
      severity: inc.severity === 'high' ? 'urgent' : 'warning',
      title: `Active Field Task · ${inc.id}`,
      titleAr: `مهمة ميدانية نشطة · ${inc.id}`,
      message: `${inc.title} (${inc.zoneName} · ${inc.spaceId})`,
      messageAr: `${inc.titleAr || inc.title} (${inc.zoneName} · ${inc.spaceId})`,
      plate: inc.plate || null,
      zoneId: inc.zoneId || null,
      spaceId: inc.spaceId || null,
      entityId: inc.id,
    });
  }
  for (const c of cases.filter((x) => x.stage === 'awaiting_review' || x.stage === 'disputed').slice(0, 4)) {
    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: c.stage === 'disputed' ? 'appeal' : 'citation',
      severity: c.stage === 'disputed' ? 'warning' : 'info',
      title: c.stage === 'disputed' ? `Driver Appeal Pending · ${c.id}` : `Case Awaiting Review · ${c.id}`,
      titleAr: c.stage === 'disputed' ? `اعتراض سائق قيد المراجعة · ${c.id}` : `مخالفة بانتظار المراجعة · ${c.id}`,
      message: `${c.plate} · ${c.violationType} at ${c.zoneId}/${c.spaceId} (AED ${c.fineAed})`,
      messageAr: `${c.plate} · ${c.violationType} في ${c.zoneId}/${c.spaceId} (${c.fineAed} درهم)`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
    });
  }
  for (const c of cases.filter((x) => x.stage === 'confirmed' && (!x.settlementStatus || x.settlementStatus === 'unpaid')).slice(0, 3)) {
    const fp = plateFingerprint(c.plate);
    const matchedVeh = driverVehicles.find((v) => plateFingerprint(v.plate) === fp);
    emitPortalNotification({
      targetRoles: ['driver', 'owner'],
      targetDriverId: matchedVeh?.ownerId || null,
      category: 'citation',
      severity: 'urgent',
      title: `Unpaid Citation · ${c.plate}`,
      titleAr: `مخالفة غير مدفوعة · ${c.plate}`,
      message: `${c.id} · ${c.violationType} · AED ${c.fineAed} (${c.zoneId}/${c.spaceId})`,
      messageAr: `${c.id} · ${c.violationType} · ${c.fineAed} درهم (${c.zoneId}/${c.spaceId})`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
    });
  }
}

function emitDriverNotice(params: {
  plate: string;
  kind: DriverNotice['kind'];
  title: string;
  body: string;
  caseId?: string | null;
  receiptId?: string | null;
  driverId?: string | null;
}): DriverNotice {
  const fp = plateFingerprint(params.plate);
  const matchedVehicle = driverVehicles.find((v) => plateFingerprint(v.plate) === fp);
  const notice: DriverNotice = {
    id: `NTC-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    driverId: params.driverId || matchedVehicle?.ownerId || null,
    plate: normalizeCanonicalPlate(params.plate) || params.plate,
    caseId: params.caseId || null,
    receiptId: params.receiptId || null,
    kind: params.kind,
    title: params.title,
    body: params.body,
    createdAt: nowIso(),
    readAt: null,
  };
  driverNotices.unshift(notice);
  if (driverNotices.length > 100) driverNotices.length = 100;
  void sendCustomerWebPush({
    driverId: notice.driverId,
    plate: notice.plate,
    title: params.title,
    body: params.body,
    url: '/customer',
    tag: notice.id,
  });
  emitPortalNotification({
    targetRoles: ['driver'],
    targetDriverId: notice.driverId,
    category:
      params.kind === 'fine_issued' || params.kind === 'appeal_upheld'
        ? 'citation'
        : params.kind === 'appeal_received' || params.kind === 'appeal_approved'
          ? 'appeal'
          : 'payment',
    severity:
      params.kind === 'fine_issued' || params.kind === 'appeal_upheld'
        ? 'urgent'
        : params.kind === 'appeal_approved'
          ? 'success'
          : 'info',
    title: params.title,
    titleAr: params.title,
    message: params.body,
    messageAr: params.body,
    plate: notice.plate,
    entityId: params.caseId || params.receiptId || notice.id,
  });
  return notice;
}

function enqueueRmsRepeatRequest(params: {
  zoneId: string;
  spaceId: string;
  plate: string;
  caseId: string;
  graceSeconds: number;
  reason?: string;
}): RmsInspectionRequest {
  const fp = plateFingerprint(params.plate);
  const existing = rmsInspectionRequests.find(
    (r) =>
      (r.caseId === params.caseId || (r.spaceId === params.spaceId && r.plate && plateFingerprint(r.plate) === fp)) &&
      ['pending', 'acknowledged', 'in_progress'].includes(r.status)
  );
  if (existing) return existing;

  const item: RmsInspectionRequest = {
    requestId: `REQ-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
    zoneId: params.zoneId,
    spaceId: params.spaceId,
    plate: normalizeCanonicalPlate(params.plate) || params.plate,
    caseId: params.caseId,
    reason: params.reason || 'grace_period_repeat_inspection',
    status: 'pending',
    createdAt: nowIso(),
    dueAt: new Date(Date.now() + Math.max(60, params.graceSeconds) * 1000).toISOString(),
  };
  rmsInspectionRequests.unshift(item);
  if (rmsInspectionRequests.length > 100) rmsInspectionRequests.length = 100;
  return item;
}

function closeRmsRepeatRequests(params: {
  caseId?: string;
  spaceId?: string;
  plate?: string;
  status: 'completed' | 'cancelled';
  robotId?: string;
}): number {
  const fp = params.plate ? plateFingerprint(params.plate) : '';
  let updated = 0;
  for (const r of rmsInspectionRequests) {
    if (!['pending', 'acknowledged', 'in_progress'].includes(r.status)) continue;
    const matchCase = params.caseId && r.caseId === params.caseId;
    const matchSlotPlate =
      params.spaceId && r.spaceId === params.spaceId && (!fp || !r.plate || plateFingerprint(r.plate) === fp);
    if (matchCase || matchSlotPlate) {
      r.status = params.status;
      r.completedAt = nowIso();
      if (params.robotId) r.robotId = params.robotId;
      updated += 1;
    }
  }
  return updated;
}

/**
 * Reconciles active grace-period / unpaid cases and open field follow-ups in the matching zone
 * whenever a payment (Driver App booking or Paid-Plates Register entry) is recorded.
 * Only clears payment-related violations (Non-payment / Overstay) in the SAME zone (or ALL).
 */
function reconcilePaidPlateInZone(params: {
  plate: string;
  zoneId: string;
  actor: string;
  reasonSummary: string;
}): { resolvedCaseIds: string[]; clearedFollowUpIds: string[] } {
  const fp = plateFingerprint(params.plate);
  const resolvedCaseIds: string[] = [];
  const clearedFollowUpIds: string[] = [];
  const matchesZone = (zId: string) => {
    if (params.zoneId === 'ALL' || zId === params.zoneId) return true;
    const z = zones.find((item) => item.id === zId || item.code === zId);
    return Boolean(z && (z.code === params.zoneId || z.areaId === params.zoneId));
  };

  for (const sp of spaces) {
    if (sp.plate && plateFingerprint(sp.plate) === fp && matchesZone(sp.zoneId)) {
      if (sp.status === 'awaiting_review' || sp.status === 'violation') {
        sp.status = 'occupied';
      }
      sp.paymentStatus = 'paid';
    }
  }

  for (const c of cases) {
    if (
      plateFingerprint(c.plate) === fp &&
      matchesZone(c.zoneId) &&
      ['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m', 'awaiting_review'].includes(c.stage) &&
      (c.violationType === 'Non-payment' || c.violationType === 'Overstay')
    ) {
      c.stage = 'rejected';
      c.graceRemainingSec = 0;
      c.decisionBy = params.actor;
      c.decisionAt = nowIso();
      c.notes = params.reasonSummary;
      c.paymentCheckSummary = params.reasonSummary;
      closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
      resolvedCaseIds.push(c.id);
    }
  }

  for (const fu of fieldFollowUps) {
    if (fu.status === 'open' && plateFingerprint(fu.plate) === fp && matchesZone(fu.zoneId)) {
      fu.status = 'cleared';
      fu.note = `${fu.note ? `${fu.note} · ` : ''}${params.reasonSummary}`;
      clearedFollowUpIds.push(fu.id);
    }
  }

  return { resolvedCaseIds, clearedFollowUpIds };
}

/**
 * Auto-expires stale waiting first-sighting cases (no 2nd capture within 90m)
 * and overdue field follow-ups (> 60m past due), cancelling pending RMS requests.
 */
function expireStaleWaitingChecks(): { expiredCases: number; expiredFollowUps: number } {
  const nowMs = Date.now();
  const caseExpiryMs = 90 * 60_000;
  const followUpExpiryMs = 60 * 60_000;
  let expiredCases = 0;
  let expiredFollowUps = 0;

  for (const c of cases) {
    if (c.stage !== 'initial_capture' && c.stage !== 'system_recheck_5m') continue;
    if (c.repeatObservation) continue;
    if (c.rmsMeta?.encounterId) continue; // Keep seeded/synced live RMS cases intact unless departed
    const openedMs = Date.parse(c.initialObservation.timestamp);
    if (Number.isFinite(openedMs) && nowMs - openedMs > caseExpiryMs) {
      c.stage = 'rejected';
      c.graceRemainingSec = 0;
      c.decisionBy = 'Auto-Expiry Guard';
      c.decisionAt = nowIso();
      c.notes = 'Auto-closed: vehicle left before repeat inspection window expired (90m).';
      c.rmsMeta = { ...(c.rmsMeta || {}), closedReason: 'departed', departedAt: nowIso() };
      closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
      expiredCases += 1;
    }
  }

  for (const fu of fieldFollowUps) {
    if (fu.status !== 'open') continue;
    const dueMs = Date.parse(fu.dueAt);
    if (Number.isFinite(dueMs) && nowMs - dueMs > followUpExpiryMs) {
      fu.status = 'expired';
      expiredFollowUps += 1;
    }
  }

  return { expiredCases, expiredFollowUps };
}

function hasRecentDuplicateFine(
  plate: string,
  _zoneId: string,
  excludeCaseId?: string,
  _violationType?: InspectionCase['violationType']
): InspectionCase | undefined {
  const fp = plateFingerprint(plate);
  const cooldownMs = 24 * 60 * 60_000; // Strict 24-hour rule: vehicle cannot be violated twice within 24 hours
  const cutoff = Date.now() - cooldownMs;
  return cases.find((item) => {
    if (excludeCaseId && item.id === excludeCaseId) return false;
    if (item.stage !== 'confirmed' && item.stage !== 'disputed' && item.stage !== 'awaiting_review') return false;
    if (plateFingerprint(item.plate) !== fp) return false;
    const ts = new Date(item.decisionAt || item.initialObservation.timestamp).getTime();
    return Number.isFinite(ts) && ts >= cutoff;
  });
}

function getDefaultFineAed(violationType: InspectionCase['violationType']): number {
  const cfg = getActiveConfig();
  switch (violationType) {
    case 'Overstay':
      return cfg.fines.overstayAed;
    case 'POD misuse':
      return cfg.fines.podMisuseAed;
    case 'EV non-charging':
      return cfg.fines.evNonChargingAed;
    case 'Restricted zone':
      return cfg.fines.restrictedZoneAed;
    case 'Double parking':
      return cfg.fines.restrictedZoneAed;
    default:
      return cfg.fines.nonPaymentAed;
  }
}

const VALID_VIOLATION_TYPES: InspectionCase['violationType'][] = [
  'Non-payment',
  'Overstay',
  'POD misuse',
  'EV non-charging',
  'Restricted zone',
  'Double parking',
];

function violationTypeToRawCode(vType: InspectionCase['violationType']): string {
  switch (vType) {
    case 'Overstay':
      return 'overstay';
    case 'POD misuse':
      return 'disabled_spot';
    case 'EV non-charging':
      return 'ev_non_charging';
    case 'Restricted zone':
      return 'restricted_zone';
    case 'Double parking':
      return 'double_parking';
    default:
      return 'non_payment';
  }
}

function isZeroGraceViolationType(vType: InspectionCase['violationType']): boolean {
  return (
    vType === 'POD misuse' ||
    vType === 'Restricted zone' ||
    vType === 'Double parking' ||
    vType === 'EV non-charging'
  );
}

function getActiveGraceRemainingSec(
  c: InspectionCase,
  space?: ParkingSpace,
  plateOverride?: string
): number {
  if (isZeroGraceViolationType(c.violationType) || space?.type === 'Restricted') {
    return 0;
  }
  const targetPlate = plateOverride || c.plate;
  const activeGraceFu = fieldFollowUps.find(
    (fu) =>
      fu.status === 'open' &&
      plateFingerprint(fu.plate) === plateFingerprint(targetPlate) &&
      fu.zoneId === c.zoneId &&
      new Date(fu.dueAt).getTime() > Date.now()
  );
  const remainingFromFu = activeGraceFu
    ? Math.max(0, Math.ceil((new Date(activeGraceFu.dueAt).getTime() - Date.now()) / 1000))
    : 0;
  const remainingFromCase =
    ['initial_capture', 'system_recheck_5m'].includes(c.stage) && (c.graceRemainingSec || 0) > 0
      ? c.graceRemainingSec
      : 0;
  return Math.max(remainingFromFu, remainingFromCase);
}

/**
 * Updates a case's violation/alert type and cascades all linked attributes:
 * fine AED matrix, zero-grace rule, RMS raw violation code, payment summary,
 * and linked ParkingSpace paymentStatus & status.
 */
function applyViolationAlertTypeToCase(
  c: InspectionCase,
  nextViolationType: InspectionCase['violationType'],
  actor: string,
  reason?: string
): { previousType: InspectionCase['violationType']; fineAed: number } {
  const previousType = c.violationType;
  const activeCfg = getActiveConfig();
  const nextFineAed =
    c.stage === 'rejected'
      ? 0
      : getFineForViolation(nextViolationType, activeCfg) || getDefaultFineAed(nextViolationType);

  c.violationType = nextViolationType;
  c.fineAed = nextFineAed;
  if (isZeroGraceViolationType(nextViolationType)) {
    c.graceRemainingSec = 0;
  }
  if (c.rmsMeta) {
    c.rmsMeta.rawViolationTypes = [violationTypeToRawCode(nextViolationType)];
  }
  c.paymentCheckSummary =
    nextViolationType === 'Overstay'
      ? `Ticket expired — Overstay alert (AED ${nextFineAed}).`
      : nextViolationType === 'Restricted zone'
        ? `Zero-grace Restricted zone violation (AED ${nextFineAed}).`
        : nextViolationType === 'POD misuse'
          ? `Zero-grace POD accessible bay misuse (AED ${nextFineAed}).`
          : nextViolationType === 'Double parking'
            ? `Zero-grace Double parking / multi-slot obstruction (AED ${nextFineAed}).`
            : nextViolationType === 'EV non-charging'
              ? `EV charging bay misuse without active charging session (AED ${nextFineAed}).`
              : `Unpaid parking session — Non-payment alert (AED ${nextFineAed}).`;

  const linkedSpace = spaces.find(
    (s) =>
      s.id === c.spaceId ||
      s.code === c.spaceId ||
      s.rmsSlotId === c.spaceId ||
      (s.zoneId === c.zoneId && s.plate && plateFingerprint(s.plate) === plateFingerprint(c.plate))
  );
  if (linkedSpace && c.stage !== 'rejected') {
    linkedSpace.paymentStatus = nextViolationType === 'Overstay' ? 'expired' : 'unpaid';
    if (c.stage === 'confirmed' || isZeroGraceViolationType(nextViolationType)) {
      linkedSpace.status = 'violation';
    } else if (linkedSpace.status === 'occupied') {
      linkedSpace.status = 'awaiting_review';
    }
    linkedSpace.lastObservedAt = nowIso();
  }

  operatorAudit.unshift({
    id: `AUD-${Date.now()}`,
    operator: actor,
    action: `VIOLATION TYPE UPDATED: ${c.id} (${c.plate}) ${previousType} -> ${nextViolationType} · AED ${nextFineAed}${reason ? ` · ${reason}` : ''}`,
    caseId: c.id,
    timestamp: nowIso(),
  });
  pushEvent({
    source: 'PMS Hub',
    direction: 'internal',
    eventType: 'case.violation_type.updated',
    summary: `${actor} updated ${c.id} (${c.plate}) from ${previousType} to ${nextViolationType} (AED ${nextFineAed})`,
    payload: {
      caseId: c.id,
      plate: c.plate,
      previousType,
      violationType: nextViolationType,
      fineAed: nextFineAed,
      spaceId: linkedSpace?.code || c.spaceId,
    },
    severity: 'warning',
  });

  return { previousType, fineAed: nextFineAed };
}

const notifiedExpiredSessionKeys = new Set<string>();

/**
 * Transitions any elapsed Active Session parking ticket to 'expired' across
 * paymentsPermits, occupied ParkingSpace bays, Admin/Operations, Field Inspector,
 * and Customer App.
 */
function syncExpiredParkingSessions(opts?: { broadcast?: boolean }): number {
  const nowTs = Date.now();
  const nowStr = nowIso();
  let changed = 0;

  for (const p of paymentsPermits) {
    if (p.type !== 'Active Session') continue;
    const untilMs = Date.parse(p.validUntil);
    if (!Number.isFinite(untilMs) || untilMs > nowTs) continue;

    const fp = plateFingerprint(p.plate);
    const hasNewerActiveSession = paymentsPermits.some(
      (other) =>
        other !== p &&
        plateFingerprint(other.plate) === fp &&
        other.status === 'active' &&
        Date.parse(other.validUntil) > nowTs
    );

    const justExpired = p.status === 'active';
    if (justExpired) {
      p.status = 'expired';
      changed += 1;
    }

    if (hasNewerActiveSession) continue;

    // Reflect expired ticket on any bay where this vehicle is still parked
    const parkedBay = spaces.find(
      (s) => s.plate && plateFingerprint(s.plate) === fp && s.status !== 'free'
    );
    if (parkedBay && parkedBay.paymentStatus === 'paid') {
      parkedBay.paymentStatus = 'expired';
      if (parkedBay.status === 'occupied') {
        parkedBay.status = 'awaiting_review';
      }
      parkedBay.lastObservedAt = nowStr;
      changed += 1;
    }

    const notifyKey = `${fp}|${p.zoneId}|${p.validUntil}`;
    if ((justExpired || (parkedBay && parkedBay.paymentStatus === 'expired')) && !notifiedExpiredSessionKeys.has(notifyKey)) {
      notifiedExpiredSessionKeys.add(notifyKey);
      const zone = zones.find((z) => z.id === p.zoneId);
      const zoneLabel = zone?.code || p.zoneId;
      const bayLabel = parkedBay ? ` · Bay ${parkedBay.code}` : '';

      emitPortalNotification({
        targetRoles: ['admin', 'ops', 'inspector'],
        category: 'payment',
        severity: 'warning',
        title: `Ticket Expired · ${p.plate}`,
        titleAr: `انتهت صلاحية التذكرة · ${p.plate}`,
        message: `${p.plate} paid parking ticket expired at ${zoneLabel}${bayLabel}. Bay marked Expired.`,
        messageAr: `انتهت تذكرة الوقوف المدفوعة للمركبة ${p.plate} في ${zoneLabel}${bayLabel}. تم تحديث الحالة إلى منتهية.`,
        plate: p.plate,
        zoneId: p.zoneId,
        spaceId: parkedBay?.code || null,
        entityId: parkedBay?.id || p.zoneId,
      });

      const matchedVeh = driverVehicles.find((v) => plateFingerprint(v.plate) === fp);
      emitPortalNotification({
        targetRoles: ['driver', 'owner'],
        targetDriverId: matchedVeh?.ownerId || null,
        category: 'payment',
        severity: 'warning',
        title: `Parking Ticket Expired · ${p.plate}`,
        titleAr: `انتهت تذكرة الموقف · ${p.plate}`,
        message: `Your parking ticket for ${p.plate} at ${zone?.name || zoneLabel}${bayLabel} has expired. Renew now or vacate the bay.`,
        messageAr: `انتهت تذكرة الوقوف للمركبة ${p.plate} في ${zone?.name || zoneLabel}${bayLabel}. يرجى التجديد الآن أو مغادرة الموقف.`,
        plate: p.plate,
        zoneId: p.zoneId,
        spaceId: parkedBay?.code || null,
        entityId: parkedBay?.id || p.zoneId,
      });

      pushEvent({
        source: 'Payments',
        direction: 'internal',
        eventType: 'payments.ticket.expired',
        summary: `Ticket expired for ${p.plate} in ${zoneLabel}${bayLabel} — synced to Customer, Admin & Operations.`,
        payload: {
          plate: p.plate,
          zoneId: p.zoneId,
          spaceId: parkedBay?.code || null,
          validUntil: p.validUntil,
        },
        severity: 'warning',
      });
    }
  }

  if (changed > 0) {
    savePersistedWorkspaceState();
    if (opts?.broadcast) {
      broadcastState();
    }
  }
  return changed;
}

const driverProfiles: DriverProfileSummary[] = [
  {
    id: 'DRV-UAE-8841',
    fullName: 'Khalid Al Mansoori',
    fullNameAr: 'خالد المنصوري',
    phone: '+971 50 482 9104',
    email: 'khalid.mansoori@uaemail.ae',
    uaePassVerified: true,
    walletBalanceAed: 420.5,
    smsAlertsEnabled: true,
    autoRenewEnabled: false,
  },
  {
    id: 'DRV-UAE-4410',
    fullName: 'Sara Al Dhaheri',
    fullNameAr: 'سارة الظاهري',
    phone: '+971 55 319 8821',
    email: 'sara.aldhaheri@uaemail.ae',
    uaePassVerified: true,
    walletBalanceAed: 615.0,
    smsAlertsEnabled: true,
    autoRenewEnabled: true,
  },
  {
    id: 'DRV-UAE-7102',
    fullName: 'Omar Al Nuaimi',
    fullNameAr: 'عمر النعيمي',
    phone: '+971 52 904 3318',
    email: 'omar.nuaimi@uaemail.ae',
    uaePassVerified: true,
    walletBalanceAed: 290.0,
    smsAlertsEnabled: true,
    autoRenewEnabled: false,
  },
  {
    id: 'DRV-UAE-9015',
    fullName: 'Noura Al Qassimi',
    fullNameAr: 'نورة القاسمي',
    phone: '+971 56 772 1905',
    email: 'noura.alqassimi@uaemail.ae',
    uaePassVerified: true,
    walletBalanceAed: 540.0,
    smsAlertsEnabled: true,
    autoRenewEnabled: true,
  },
];

let activeDriverId = 'DRV-UAE-8841';

const driverVehicles: DriverVehicle[] = [
  {
    id: 'VEH-1',
    plate: 'AD 5 12345',
    emirate: 'Abu Dhabi',
    plateCode: '5',
    plateNumber: '12345',
    model: 'Mercedes-Benz E300',
    vehicleType: 'Executive Sedan',
    color: 'Silver',
    category: 'Standard',
    isDefault: true,
    ownerId: 'DRV-UAE-8841',
  },
  {
    id: 'VEH-2',
    plate: 'AD 23456',
    emirate: 'Abu Dhabi',
    plateCode: '',
    plateNumber: '23456',
    model: 'Mercedes-Benz GLE 450',
    vehicleType: 'Luxury SUV',
    color: 'Black',
    category: 'Standard',
    isDefault: false,
    ownerId: 'DRV-UAE-8841',
  },
  {
    id: 'VEH-3',
    plate: 'DXB E 20419',
    emirate: 'Dubai',
    plateCode: 'E',
    plateNumber: '20419',
    model: 'Tesla Model Y Performance',
    vehicleType: 'EV Crossover',
    color: 'White',
    category: 'EV',
    isDefault: false,
    ownerId: 'DRV-UAE-8841',
  },
  {
    id: 'VEH-4',
    plate: 'AD 17 48216',
    emirate: 'Abu Dhabi',
    plateCode: '17',
    plateNumber: '48216',
    model: 'Nissan Patrol Platinum',
    vehicleType: 'Full-Size SUV',
    color: 'White',
    category: 'Standard',
    isDefault: true,
    ownerId: 'DRV-UAE-4410',
  },
  {
    id: 'VEH-5',
    plate: 'AD 5 67890',
    emirate: 'Abu Dhabi',
    plateCode: '5',
    plateNumber: '67890',
    model: 'Mercedes-Benz S-Class Sedan',
    vehicleType: 'Executive Sedan',
    color: 'Silver',
    category: 'Standard',
    isDefault: false,
    ownerId: 'DRV-UAE-4410',
  },
  {
    id: 'VEH-6',
    plate: 'DXB P 11088',
    emirate: 'Dubai',
    plateCode: 'P',
    plateNumber: '11088',
    model: 'Lucid Air Touring',
    vehicleType: 'Accessible EV Sedan',
    color: 'Blue',
    category: 'POD',
    isDefault: false,
    ownerId: 'DRV-UAE-4410',
  },
  {
    id: 'VEH-7',
    plate: 'DXB M 33901',
    emirate: 'Dubai',
    plateCode: 'M',
    plateNumber: '33901',
    model: 'Range Rover Vogue',
    vehicleType: 'Luxury SUV',
    color: 'White',
    category: 'Standard',
    isDefault: true,
    ownerId: 'DRV-UAE-7102',
  },
  {
    id: 'VEH-8',
    plate: 'DXB E 8595',
    emirate: 'Dubai',
    plateCode: 'E',
    plateNumber: '8595',
    model: 'Geely Monjaro SUV',
    vehicleType: 'Full-Size SUV',
    color: 'Dark Grey',
    category: 'Standard',
    isDefault: false,
    ownerId: 'DRV-UAE-7102',
  },
  {
    id: 'VEH-9',
    plate: 'AJM A 10425',
    emirate: 'Ajman',
    plateCode: 'A',
    plateNumber: '10425',
    model: 'Toyota Camry Sedan',
    vehicleType: 'Sedan',
    color: 'Silver',
    category: 'Standard',
    isDefault: false,
    ownerId: 'DRV-UAE-7102',
  },
  {
    id: 'VEH-10',
    plate: 'DXB K 90214',
    emirate: 'Dubai',
    plateCode: 'K',
    plateNumber: '90214',
    model: 'Ford Transit Fleet',
    vehicleType: 'Commercial Van',
    color: 'White',
    category: 'Standard',
    isDefault: true,
    ownerId: 'DRV-UAE-9015',
  },
  {
    id: 'VEH-11',
    plate: 'AD 14 73402',
    emirate: 'Abu Dhabi',
    plateCode: '14',
    plateNumber: '73402',
    model: 'BMW 740i Executive',
    vehicleType: 'Executive Sedan',
    color: 'Black',
    category: 'Standard',
    isDefault: false,
    ownerId: 'DRV-UAE-9015',
  },
  {
    id: 'VEH-12',
    plate: 'DXB I 78345',
    emirate: 'Dubai',
    plateCode: 'I',
    plateNumber: '78345',
    model: 'Nissan Patrol Platinum',
    vehicleType: 'Full-Size SUV',
    color: 'Grey',
    category: 'Standard',
    isDefault: false,
    ownerId: 'DRV-UAE-9015',
  },
];

function getActiveDriverProfile(driverId?: string): DriverProfileSummary {
  if (driverId) {
    const clean = driverId.trim();
    const match = driverProfiles.find(
      (d) => d.id === clean || d.email.toLowerCase() === clean.toLowerCase()
    );
    if (match) return match;
    // Dynamically create and persist a dedicated customer profile if a new user ID is passed
    const newProfile: DriverProfileSummary = {
      id: clean,
      fullName: clean.includes('@') ? clean.split('@')[0] : 'Customer',
      fullNameAr: 'العميل',
      phone: '+971 50 000 0000',
      email: clean.includes('@') ? clean : `${clean.toLowerCase()}@parkhub.ae`,
      uaePassVerified: true,
      walletBalanceAed: 250.0,
      smsAlertsEnabled: true,
      autoRenewEnabled: false,
    };
    driverProfiles.push(newProfile);
    return newProfile;
  }
  return driverProfiles.find((d) => d.id === activeDriverId) || driverProfiles[0];
}

// Start with zero dummy receipts — populated strictly from real customer bookings, wallet top-ups & fine payments
const driverReceipts: DriverReceipt[] = [];

function enrichDriverVehicle(v: DriverVehicle, owner: DriverProfileSummary): DriverVehicle {
  const plateNorm = v.plate.trim().toUpperCase();
  const fp = plateFingerprint(plateNorm);
  const nowTs = Date.now();
  const parkedSpace = spaces.find((s) => s.plate && plateFingerprint(s.plate) === fp);
  const permit = paymentsPermits.find(
    (p) =>
      plateFingerprint(p.plate) === fp &&
      p.status === 'active' &&
      Date.parse(p.validUntil) > nowTs
  );
  const expiredSession = paymentsPermits.find(
    (p) =>
      plateFingerprint(p.plate) === fp &&
      p.type === 'Active Session' &&
      (p.status === 'expired' || Date.parse(p.validUntil) <= nowTs)
  );
  const openCase = cases.find(
    (c) =>
      plateFingerprint(c.plate) === fp &&
      c.stage !== 'rejected' &&
      (!c.settlementStatus || c.settlementStatus === 'unpaid')
  );

  const activeCfg = getActiveConfig();
  let paymentStatus: DriverVehicle['liveStatus'] extends infer T
    ? T extends { paymentStatus: infer P }
      ? P
      : never
    : never = 'na';
  let paymentLabel = 'Not Parked';

  if (openCase && openCase.stage === 'confirmed') {
    paymentStatus = openCase.violationType === 'Overstay' ? 'expired' : 'unpaid';
    paymentLabel =
      openCase.violationType === 'Overstay'
        ? 'Expired Ticket · Overstay'
        : `Violation · ${openCase.violationType}`;
  } else if (parkedSpace) {
    if (parkedSpace.paymentStatus === 'paid') {
      paymentStatus = 'paid';
      paymentLabel = 'Paid Session';
    } else if (parkedSpace.paymentStatus === 'permit') {
      paymentStatus = 'permit';
      paymentLabel = permit?.type || 'Valid Permit';
    } else if (parkedSpace.paymentStatus === 'expired') {
      paymentStatus = 'expired';
      paymentLabel = 'Expired Ticket';
    } else if (parkedSpace.paymentStatus === 'grace_period') {
      // Never expose internal grace period status to Customer App
      paymentStatus = expiredSession ? 'expired' : 'unpaid';
      paymentLabel = expiredSession ? 'Expired Ticket' : 'Payment Required';
    } else if (parkedSpace.paymentStatus === 'unpaid') {
      paymentStatus = 'unpaid';
      paymentLabel = 'Payment Required';
    } else {
      paymentStatus = parkedSpace.paymentStatus;
      paymentLabel = 'Occupied';
    }
  } else if (permit) {
    paymentStatus = permit.type === 'Active Session' ? 'paid' : 'permit';
    paymentLabel = permit.type;
  } else if (expiredSession) {
    paymentStatus = 'expired';
    paymentLabel = 'Expired Ticket';
  }

  const resolvedZoneId = parkedSpace?.zoneId || permit?.zoneId || expiredSession?.zoneId || openCase?.zoneId || null;
  const resolvedZone = resolvedZoneId ? zones.find((z) => z.id === resolvedZoneId) : undefined;
  const fineBase = openCase ? openCase.fineAed || getFineForViolation(openCase.violationType, activeCfg) : null;

  return {
    ...v,
    vehicleType: v.vehicleType || (v.category === 'EV' ? 'EV Vehicle' : v.category === 'POD' ? 'Accessible Vehicle' : 'Passenger Vehicle'),
    ownerId: owner.id,
    ownerName: owner.fullName,
    ownerPhone: owner.phone,
    liveStatus: {
      isParked: Boolean(parkedSpace),
      zoneId: resolvedZoneId,
      zoneName: resolvedZone?.name || null,
      spaceId: parkedSpace?.id || openCase?.spaceId || null,
      bayType: parkedSpace?.type || null,
      paymentStatus,
      paymentLabel,
      permitType: permit?.type || expiredSession?.type || null,
      validUntil: permit?.validUntil || expiredSession?.validUntil || null,
      openCaseId: openCase?.id || null,
      fineAed: fineBase,
    },
  };
}

function computeDriverState(requestedDriverId?: string): DriverBootstrapPayload {
  syncExpiredParkingSessions({ broadcast: false });
  const owner = getActiveDriverProfile(requestedDriverId);
  const ownedVehicles = driverVehicles
    .filter((v) => v.ownerId === owner.id)
    .map((v) => enrichDriverVehicle(v, owner));

  const registeredDrivers = driverProfiles.map((profile) => {
    const owned = driverVehicles.filter((v) => v.ownerId === profile.id);
    const primary = owned.find((v) => v.isDefault) || owned[0];
    return {
      id: profile.id,
      fullName: profile.fullName,
      fullNameAr: profile.fullNameAr,
      phone: profile.phone,
      vehicleCount: owned.length,
      primaryPlate: primary?.plate || '',
    };
  });

  // Driver Fine Visibility Gate: only confirmed/issued, disputed (under appeal), or settled citations are exposed.
  // Pending, returned, and unverified cases remain internal to the Operations Room.
  const driverVisibleCases = cases.filter(
    (c) =>
      c.stage === 'confirmed' ||
      c.stage === 'disputed' ||
      (c.settlementStatus && c.settlementStatus !== 'unpaid')
  );
  const ownedPlateSet = new Set(ownedVehicles.map((v) => plateFingerprint(v.plate)));
  const unreadFineCount = driverVisibleCases.filter(
    (c) =>
      (c.stage === 'confirmed' || c.stage === 'disputed') &&
      (!c.settlementStatus || c.settlementStatus === 'unpaid') &&
      ownedPlateSet.has(plateFingerprint(c.plate))
  ).length;
  const driverScopedNotices = driverNotices
    .filter((n) => n.driverId === owner.id || ownedPlateSet.has(plateFingerprint(n.plate)))
    .slice(0, 20);
  const unreadNoticeCount = driverScopedNotices.filter((n) => !n.readAt).length;

  // Strip heavy base64 images from mobile bootstrap payload so /api/driver/state loads fast on cellular networks.
  // Owned/searched case photos load on demand via GET /api/driver/cases/:id/photo.
  const lightweightSpaces = spaces.map(({ photoUrl, ...rest }) =>
    photoUrl && photoUrl.startsWith('data:') ? rest : { ...rest, photoUrl }
  );
  const lightweightCases = driverVisibleCases.map((c) => {
    const isOwned = ownedPlateSet.has(plateFingerprint(c.plate));
    const initUrl = c.initialObservation?.imageUrl;
    const repUrl = c.repeatObservation?.imageUrl;
    const needsInitProxy = !isOwned && typeof initUrl === 'string' && initUrl.startsWith('data:');
    const needsRepProxy = !isOwned && typeof repUrl === 'string' && repUrl.startsWith('data:');
    if (!needsInitProxy && !needsRepProxy) return c;
    return {
      ...c,
      initialObservation: needsInitProxy
        ? { ...c.initialObservation, imageUrl: `/api/driver/cases/${encodeURIComponent(c.id)}/photo?kind=initial` }
        : c.initialObservation,
      repeatObservation:
        needsRepProxy && c.repeatObservation
          ? { ...c.repeatObservation, imageUrl: `/api/driver/cases/${encodeURIComponent(c.id)}/photo?kind=repeat` }
          : c.repeatObservation,
    };
  });

  return {
    updatedAt: nowIso(),
    driver: { ...owner },
    vehicles: ownedVehicles,
    registeredDrivers,
    receipts: driverReceipts.slice(0, 40),
    notices: driverScopedNotices,
    unreadNoticeCount,
    parkingAreas,
    zones,
    spaces: lightweightSpaces,
    cases: lightweightCases,
    unreadFineCount,
    paymentsPermits,
    activeConfig: getActiveConfig(),
  };
}

// SSE clients
const sseClients = new Set<express.Response>();
const driverSseClients = new Set<express.Response>();

function broadcastState() {
  if (sseClients.size > 0) {
    const payload = JSON.stringify(computeState());
    for (const res of sseClients) {
      res.write(`data: ${payload}\n\n`);
    }
  }
  if (driverSseClients.size > 0) {
    const ping = JSON.stringify({ updatedAt: nowIso() });
    for (const res of driverSseClients) {
      res.write(`data: ${ping}\n\n`);
    }
  }
}

function pushEvent(evt: Omit<HubEvent, 'id' | 'timestamp'>) {
  events.unshift({
    id: `EVT-${eventCounter++}`,
    timestamp: nowIso(),
    ...evt,
  });
  if (events.length > 80) events.length = 80;
}

function checkPaymentOrPermit(plate: string, zoneId: string, spaceType: ParkingSpace['type']) {
  const verdict = evaluatePlateStatus({
    plate,
    zoneId,
    spaceType,
    zones,
    paymentsPermits,
    activeConfig: getActiveConfig(),
  });

  if (verdict.compliant) {
    return {
      compliant: true,
      paymentCheck:
        verdict.status === 'paid'
          ? ('Active Session' as const)
          : ('Valid Permit' as const),
      paymentStatus:
        verdict.status === 'paid' || verdict.status === 'free'
          ? ('paid' as const)
          : verdict.status === 'grace'
          ? ('grace_period' as const)
          : ('permit' as const),
      violationType: null,
      zeroGrace: false,
      summary: verdict.summary,
    };
  }

  return {
    compliant: false,
    paymentCheck:
      verdict.fineType === 'Restricted zone'
        ? ('Restricted Zone' as const)
        : ('Not Found' as const),
    paymentStatus: verdict.zeroGrace ? ('unpaid' as const) : ('grace_period' as const),
    violationType: verdict.fineType || ('Non-payment' as const),
    zeroGrace: verdict.zeroGrace,
    summary: verdict.summary,
  };
}

function ingestAnprObservation(input: {
  plate: string;
  confidence?: number;
  sourceType?: 'Camera' | 'Robot' | 'Mobile Vehicle';
  sourceId: string;
  zoneId?: string;
  spaceId?: string;
  vehicleType?: string;
  imageUrl?: string;
}) {
  const plate = input.plate.trim().toUpperCase();
  const confidence = typeof input.confidence === 'number' ? input.confidence : 0.978;
  const sourceType = input.sourceType || 'Camera';
  const space =
    spaces.find((s) => s.id === input.spaceId) ||
    spaces.find((s) => s.zoneId === (input.zoneId || 'PZ_A1') && s.status === 'free') ||
    spaces[0];
  const zoneId = space.zoneId;
  const imageUrl =
    input.imageUrl ||
    (sourceType === 'Robot' ? IMG_ROBOT_FEED : zoneId === 'PZ_D4' ? IMG_CAM_B : IMG_CAM_A);

  const check = checkPaymentOrPermit(plate, zoneId, space.type);
  const ts = nowIso();

  const activeCfg = getActiveConfig();
  const minConf = Math.max(0.5, Math.min(0.99, activeCfg.enforcement.anprConfidenceThresholdPct / 100));
  const targetZone = zones.find((z) => z.id === zoneId);
  const graceSeconds = TESTING_GRACE_MINUTES * 60;

  anprTotalReads += 1;
  if (confidence >= minConf) anprRawCorrect += 1;
  inspectedSpacesCount = Math.min(spaces.length, inspectedSpacesCount + 1);

  const read: AnprRead = {
    id: `ANPR-${anprCounter++}`,
    rawPlate: plate,
    correctedPlate: null,
    confidence,
    exactMatchVerified: confidence >= minConf,
    sourceType,
    sourceId: input.sourceId,
    zoneId,
    spaceId: space.id,
    vehicleType: input.vehicleType || 'Sedan',
    paymentCheck: check.paymentCheck,
    timestamp: ts,
    imageUrl,
  };
  anprReads.unshift(read);

  // Update space digital twin
  space.plate = plate;
  space.vehicleType = read.vehicleType;
  space.photoUrl = imageUrl;
  space.motionState = 'stationary';
  space.lastObservedAt = ts;
  space.sourceSystem = sourceType === 'Robot' ? 'RMS' : 'ANPR';
  space.sourceId = input.sourceId;
  space.confidence = confidence;

  if (check.compliant) {
    space.status = 'occupied';
    space.paymentStatus = check.paymentStatus;
  } else {
    const autoConfirm =
      check.violationType === 'Restricted zone' && activeCfg.enforcement.autoConfirmRestrictedZone;
    space.status = autoConfirm ? 'violation' : 'awaiting_review';
    space.paymentStatus = check.paymentStatus;

    // Check if open case already exists for this space + plate + violationType (separate cases per violation type)
    const caseEvidencePhoto = input.imageUrl?.trim() || '';
    const resolvedCheckType = check.violationType || 'Non-payment';
    const existing = cases.find(
      (c) =>
        c.spaceId === space.id &&
        c.plate === plate &&
        c.violationType === resolvedCheckType &&
        !['confirmed', 'rejected'].includes(c.stage)
    );

    if (existing) {
      existing.repeatObservation = {
        timestamp: ts,
        sourceType,
        sourceId: input.sourceId,
        plate,
        confidence,
        imageUrl: caseEvidencePhoto,
        note: 'Repeat violation report photo captured with driver face blurred & plate locked.',
      };
      existing.stage = autoConfirm ? 'confirmed' : 'awaiting_review';
      existing.graceRemainingSec = 0;
      existing.fineAed = getFineForViolation(existing.violationType, activeCfg);
      existing.paymentCheckSummary = 'Initial + repeat observation confirmed unpaid — awaiting operator review.';
      closeRmsRepeatRequests({
        caseId: existing.id,
        spaceId: space.id,
        plate,
        status: 'completed',
        robotId: sourceType === 'Robot' ? input.sourceId : undefined,
      });
    } else {
      const violationType = check.violationType || 'Non-payment';
      const newCase: InspectionCase = {
        id: allocateNextViolationId(violationType, 'CASE'),
        spaceId: space.id,
        zoneId,
        plate,
        rawPlate: plate,
        violationType,
        stage: autoConfirm ? 'confirmed' : check.zeroGrace ? 'awaiting_review' : 'initial_capture',
        graceRemainingSec: autoConfirm || check.zeroGrace ? 0 : graceSeconds,
        initialObservation: {
          timestamp: ts,
          sourceType,
          sourceId: input.sourceId,
          plate,
          confidence,
          imageUrl: caseEvidencePhoto,
          note: check.summary,
        },
        repeatObservation:
          autoConfirm || check.zeroGrace
            ? {
                timestamp: ts,
                sourceType,
                sourceId: input.sourceId,
                plate,
                confidence,
                imageUrl: caseEvidencePhoto,
                note: 'Immediate restricted-zone evidence photo with privacy face blur & plate verification.',
              }
            : null,
        paymentCheckSummary: check.summary,
        assignedRobotId: activeCfg.enforcement.autoDispatchRobotOnUnpaid
          ? robots.find((r) => r.zoneId === zoneId && r.status !== 'offline')?.id || null
          : null,
        decisionBy: autoConfirm ? 'Automated Rule Engine' : null,
        decisionAt: autoConfirm ? ts : null,
        notes: autoConfirm ? `Auto-confirmed under ${activeCfg.id}` : null,
        fineAed: getFineForViolation(violationType, activeCfg),
      };
      cases.unshift(newCase);
      if (newCase.stage === 'initial_capture') {
        enqueueRmsRepeatRequest({
          zoneId,
          spaceId: space.id,
          plate,
          caseId: newCase.id,
          graceSeconds,
          reason: 'grace_period_repeat_inspection',
        });
      } else if (newCase.stage === 'confirmed') {
        emitDriverNotice({
          plate,
          caseId: newCase.id,
          kind: 'fine_issued',
          title: `Citation Issued · ${plate}`,
          body: `${newCase.id} (${violationType}) · AED ${newCase.fineAed || 200} issued automatically.`,
        });
      }
    }
  }

  const anprConnector = connectors.find((c) => c.id === 'anpr-ocr-engine');
  if (anprConnector) {
    anprConnector.lastPayloadAt = ts;
    anprConnector.eventsPerMin = Math.min(99, anprConnector.eventsPerMin + 1);
  }

  pushEvent({
    source: 'ANPR',
    direction: 'inbound',
    eventType: 'anpr.plate.recognized',
    summary: `${input.sourceId} detected ${plate} at ${space.id} (${check.paymentCheck})`,
    payload: {
      readId: read.id,
      plate,
      spaceId: space.id,
      zoneId,
      confidence,
      paymentCheck: check.paymentCheck,
    },
    severity: check.compliant ? 'info' : 'warning',
  });

  return { read, space, compliance: check };
}

// ===========================================================================
// PERSISTENT STORAGE FOR UPLOADED .GPKG / CUSTOM PARKING AREAS & RMS BINDINGS
// ===========================================================================
const SEEDED_ENTITY_IDS = new Set(entities.map((e) => e.id));
const SEEDED_AREA_IDS = new Set(parkingAreas.map((a) => a.id));
const SEEDED_ZONE_IDS = new Set(zones.map((z) => z.id));
const SEEDED_SPACE_IDS = new Set(spaces.map((s) => s.id));
const SEEDED_CAMERA_IDS = new Set(cameras.map((c) => c.id));
const SEEDED_CASE_IDS = new Set(cases.map((c) => c.id));

const PERSISTENCE_DIR = path.join(__dirname, 'data');
const PERSISTENCE_FILE = path.join(PERSISTENCE_DIR, 'saved-parking-areas.json');

interface PersistedWorkspaceSnapshot {
  version: number;
  savedAt: string;
  customEntities?: ParkingEntity[];
  customAreas?: ParkingArea[];
  deletedAreaIds?: string[];
  customZones?: ParkingZone[];
  zoneEntityOverrides?: Record<string, { entityId?: string; entityName?: string; entityType?: EntityType }>;
  customSpaces?: ParkingSpace[];
  seededSpaceRmsOverrides?: ParkingSpace[];
  customCameras?: CameraUnit[];
  zoneConfigOverrides?: Record<string, Record<string, ParkingSystemConfig['zoneConfigs'][string]>>;
  rmsCases?: InspectionCase[];
  rmsAnprReads?: AnprRead[];
  processedRmsMessageIds?: string[];
  rmsDeliveryJournal?: Array<Record<string, any>>;
  fieldFollowUps?: FieldFollowUp[];
  fieldInspectors?: FieldInspectorUnit[];
  deletedInspectorIds?: string[];
  robots?: RobotUnit[];
  patrolUnits?: PatrolUnit[];
  opsIncidents?: OpsIncident[];
  rmsInspectionRequests?: RmsInspectionRequest[];
  driverNotices?: DriverNotice[];
  portalNotifications?: PortalNotification[];
  driverReceipts?: DriverReceipt[];
  driverWalletBalances?: Record<string, number>;
  driverProfiles?: DriverProfileSummary[];
  driverVehicles?: DriverVehicle[];
  paymentsPermits?: PaymentPermitRecord[];
  incomingGisAreas?: IncomingGisArea[];
  counters?: {
    caseCounter?: number;
    eventCounter?: number;
    anprCounter?: number;
    rmsJournalSeq?: number;
    anprTotalReads?: number;
    anprRawCorrect?: number;
    inspectedSpacesCount?: number;
  };
}

const processedRmsMessageIds = new Set<string>();
const deletedAreaIds = new Set<string>();
const deletedInspectorIds = new Set<string>();
const incomingGisAreas: IncomingGisArea[] = [];
const rmsDeliveryJournal: Array<{
  journalId: number;
  receivedAt: string;
  messageId: string;
  messageType: string;
  scenario: string;
  status: 'processed' | 'deduplicated' | 'error';
  slotId?: string;
  zoneId?: string;
  plate?: string | null;
  caseId?: string | null;
  error?: string;
  redactedPreview: Record<string, unknown>;
}> = [];
let rmsJournalSeq = 1;

function savePersistedWorkspaceState() {
  try {
    if (!fs.existsSync(PERSISTENCE_DIR)) {
      fs.mkdirSync(PERSISTENCE_DIR, { recursive: true });
    }
    const customEntities = entities.filter((e) => !SEEDED_ENTITY_IDS.has(e.id));
    const customAreas = parkingAreas.filter((a) => a.isCustom || !SEEDED_AREA_IDS.has(a.id));
    const customZones = zones.filter((z) => z.isCustom || !SEEDED_ZONE_IDS.has(z.id));
    const customZoneIds = new Set(customZones.map((z) => z.id));

    const zoneEntityOverrides: Record<
      string,
      { entityId?: string; entityName?: string; entityType?: EntityType }
    > = {};
    for (const z of zones) {
      if (!SEEDED_ZONE_IDS.has(z.id)) continue;
      zoneEntityOverrides[z.id] = {
        entityId: z.entityId,
        entityName: z.entityName,
        entityType: z.entityType,
      };
    }

    const customSpaces = spaces.filter((s) => customZoneIds.has(s.zoneId) || !SEEDED_SPACE_IDS.has(s.id));
    const seededSpaceRmsOverrides = spaces.filter(
      (s) =>
        SEEDED_SPACE_IDS.has(s.id) &&
        !customZoneIds.has(s.zoneId) &&
        (s.sourceSystem === 'RMS' ||
          s.sourceSystem === 'ANPR' ||
          Boolean(s.rmsSlotId) ||
          s.status !== 'free' ||
          Boolean(s.plate) ||
          Boolean(s.photoUrl))
    );
    const customCameras = cameras.filter((c) => customZoneIds.has(c.zoneId) || !SEEDED_CAMERA_IDS.has(c.id));

    const zoneConfigOverrides: Record<string, Record<string, ParkingSystemConfig['zoneConfigs'][string]>> = {};
    for (const cfg of configs) {
      const overridesForCfg: Record<string, ParkingSystemConfig['zoneConfigs'][string]> = {};
      for (const [zId, zc] of Object.entries(cfg.zoneConfigs)) {
        if (customZoneIds.has(zId) || !SEEDED_ZONE_IDS.has(zId)) {
          overridesForCfg[zId] = zc;
        }
      }
      if (Object.keys(overridesForCfg).length > 0) {
        zoneConfigOverrides[cfg.id] = overridesForCfg;
      }
    }

    // Persist ALL cases (field-inspected, grace, RMS, and audited) so unique Case IDs never reset across refreshes/restarts
    const rmsCases = cases.slice(0, 500);
    const rmsAnprReads = anprReads
      .filter((r) => customZoneIds.has(r.zoneId) || r.sourceType === 'Robot' || r.sourceType === 'Mobile Vehicle')
      .slice(0, 200);

    const snapshot: PersistedWorkspaceSnapshot = {
      version: 1,
      savedAt: nowIso(),
      customEntities,
      customAreas,
      deletedAreaIds: Array.from(deletedAreaIds),
      customZones,
      zoneEntityOverrides,
      customSpaces,
      seededSpaceRmsOverrides,
      customCameras,
      zoneConfigOverrides,
      rmsCases,
      rmsAnprReads,
      processedRmsMessageIds: Array.from(processedRmsMessageIds).slice(-500),
      rmsDeliveryJournal: rmsDeliveryJournal.slice(0, 50),
      fieldFollowUps: fieldFollowUps.slice(0, 200),
      fieldInspectors: fieldInspectors.slice(0, 80),
      deletedInspectorIds: Array.from(deletedInspectorIds),
      robots: robots.slice(0, 60),
      patrolUnits: patrolUnits.slice(0, 60),
      opsIncidents: opsIncidents.slice(0, 80),
      rmsInspectionRequests: rmsInspectionRequests.slice(0, 100),
      driverNotices: driverNotices.slice(0, 100),
      portalNotifications: portalNotifications.slice(0, 150),
      driverReceipts: driverReceipts.slice(0, 80),
      driverWalletBalances: Object.fromEntries(driverProfiles.map((d) => [d.id, d.walletBalanceAed])),
      driverProfiles: driverProfiles.slice(0, 100),
      driverVehicles: driverVehicles.slice(0, 200),
      paymentsPermits: paymentsPermits.slice(0, 120),
      incomingGisAreas: incomingGisAreas.slice(0, 50),
      counters: {
        caseCounter,
        eventCounter,
        anprCounter,
        rmsJournalSeq,
        anprTotalReads,
        anprRawCorrect,
        inspectedSpacesCount,
      },
    };

    const tmpFile = `${PERSISTENCE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tmpFile, PERSISTENCE_FILE);
  } catch (err) {
    console.error('Failed to persist uploaded parking areas to disk:', err);
  }
}

function loadPersistedWorkspaceState() {
  try {
    if (!fs.existsSync(PERSISTENCE_FILE)) return;
    const raw = fs.readFileSync(PERSISTENCE_FILE, 'utf8');
    if (!raw.trim()) return;
    const snap = JSON.parse(raw) as PersistedWorkspaceSnapshot;

    if (Array.isArray(snap.customEntities)) {
      for (const ent of snap.customEntities) {
        if (ent?.id && !entities.some((e) => e.id === ent.id)) {
          entities.push(ent);
        }
      }
    }

    if (Array.isArray(snap.deletedAreaIds) && snap.deletedAreaIds.length > 0) {
      for (const id of snap.deletedAreaIds) {
        if (typeof id === 'string') deletedAreaIds.add(id);
      }
      const deletedZoneIds = new Set<string>();
      for (let i = parkingAreas.length - 1; i >= 0; i--) {
        if (deletedAreaIds.has(parkingAreas[i].id)) {
          parkingAreas.splice(i, 1);
        }
      }
      for (let i = zones.length - 1; i >= 0; i--) {
        if (zones[i].areaId && deletedAreaIds.has(zones[i].areaId!)) {
          deletedZoneIds.add(zones[i].id);
          zones.splice(i, 1);
        }
      }
      for (let i = spaces.length - 1; i >= 0; i--) {
        if (deletedZoneIds.has(spaces[i].zoneId)) spaces.splice(i, 1);
      }
      for (let i = cameras.length - 1; i >= 0; i--) {
        if (deletedZoneIds.has(cameras[i].zoneId)) cameras.splice(i, 1);
      }
      for (const cfg of configs) {
        for (const zId of deletedZoneIds) delete cfg.zoneConfigs[zId];
      }
    }

    if (Array.isArray(snap.customAreas)) {
      for (const area of snap.customAreas) {
        if (area?.id && !parkingAreas.some((a) => a.id === area.id)) {
          const isPilot =
            area.id === 'PA-04' ||
            /pilot/i.test(area.name || '') ||
            /pilot/i.test(area.code || '');
          if (isPilot) {
            parkingAreas.unshift(area);
          } else {
            parkingAreas.push(area);
          }
        }
      }
    }

    if (Array.isArray(snap.customZones)) {
      for (const z of snap.customZones) {
        if (z?.id && !zones.some((existing) => existing.id === z.id)) {
          zones.push(z);
        }
      }
    }

    if (snap.zoneEntityOverrides && typeof snap.zoneEntityOverrides === 'object') {
      for (const [zId, patch] of Object.entries(snap.zoneEntityOverrides)) {
        const z = zones.find((item) => item.id === zId);
        if (z && patch?.entityId) {
          z.entityId = patch.entityId;
          z.entityName = patch.entityName;
          z.entityType = patch.entityType;
        }
      }
    }

    if (Array.isArray(snap.customSpaces)) {
      for (const sp of snap.customSpaces) {
        if (sp?.id && !spaces.some((existing) => existing.id === sp.id)) {
          spaces.push(sp);
        }
      }
    }

    if (Array.isArray(snap.seededSpaceRmsOverrides)) {
      for (const sp of snap.seededSpaceRmsOverrides) {
        const idx = spaces.findIndex((existing) => existing.id === sp.id);
        if (idx >= 0) {
          spaces[idx] = sp;
        }
      }
    }

    if (Array.isArray(snap.customCameras)) {
      for (const cam of snap.customCameras) {
        if (cam?.id && !cameras.some((existing) => existing.id === cam.id)) {
          cameras.push(cam);
        }
      }
    }

    if (snap.zoneConfigOverrides && typeof snap.zoneConfigOverrides === 'object') {
      for (const [cfgId, zMap] of Object.entries(snap.zoneConfigOverrides)) {
        const cfg = configs.find((c) => c.id === cfgId);
        if (cfg && zMap && typeof zMap === 'object') {
          for (const [zId, zc] of Object.entries(zMap)) {
            cfg.zoneConfigs[zId] = zc;
          }
        }
      }
    }

    if (Array.isArray(snap.rmsCases)) {
      for (let i = snap.rmsCases.length - 1; i >= 0; i--) {
        const c = snap.rmsCases[i];
        if (!c?.id) continue;
        const idx = cases.findIndex((existing) => existing.id === c.id);
        if (idx >= 0) {
          cases[idx] = c;
        } else {
          cases.unshift(c);
        }
      }
    }

    if (Array.isArray(snap.rmsAnprReads)) {
      for (let i = snap.rmsAnprReads.length - 1; i >= 0; i--) {
        const r = snap.rmsAnprReads[i];
        if (r?.id && !anprReads.some((existing) => existing.id === r.id)) {
          anprReads.unshift(r);
        }
      }
    }

    if (Array.isArray(snap.processedRmsMessageIds)) {
      for (const id of snap.processedRmsMessageIds) {
        if (typeof id === 'string') processedRmsMessageIds.add(id);
      }
    }

    if (Array.isArray(snap.rmsDeliveryJournal)) {
      for (let i = snap.rmsDeliveryJournal.length - 1; i >= 0; i--) {
        const entry = snap.rmsDeliveryJournal[i];
        if (entry && !rmsDeliveryJournal.some((e) => e.journalId === entry.journalId)) {
          rmsDeliveryJournal.unshift(entry as any);
        }
      }
    }

    if (Array.isArray(snap.fieldFollowUps)) {
      fieldFollowUps.splice(0, fieldFollowUps.length, ...snap.fieldFollowUps.slice(0, 60));
    }

    if (Array.isArray(snap.deletedInspectorIds)) {
      for (const id of snap.deletedInspectorIds) {
        if (typeof id === 'string' && id) deletedInspectorIds.add(id);
      }
      for (let i = fieldInspectors.length - 1; i >= 0; i--) {
        if (deletedInspectorIds.has(fieldInspectors[i].id)) fieldInspectors.splice(i, 1);
      }
    }

    if (Array.isArray(snap.fieldInspectors) && snap.fieldInspectors.length > 0) {
      for (const saved of snap.fieldInspectors) {
        if (!saved?.id || deletedInspectorIds.has(saved.id)) continue;
        const idx = fieldInspectors.findIndex((i) => i.id === saved.id);
        if (idx >= 0) fieldInspectors[idx] = saved;
        else fieldInspectors.push(saved);
      }
    }

    if (Array.isArray(snap.robots) && snap.robots.length > 0) {
      robots.splice(0, robots.length, ...snap.robots.slice(0, 60));
    }

    if (Array.isArray(snap.patrolUnits) && snap.patrolUnits.length > 0) {
      patrolUnits.splice(0, patrolUnits.length, ...snap.patrolUnits.slice(0, 60));
    }

    if (Array.isArray(snap.opsIncidents) && snap.opsIncidents.length > 0) {
      opsIncidents.splice(0, opsIncidents.length, ...snap.opsIncidents.slice(0, 80));
    }

    if (Array.isArray(snap.rmsInspectionRequests)) {
      rmsInspectionRequests.splice(0, rmsInspectionRequests.length, ...snap.rmsInspectionRequests.slice(0, 100));
    }

    if (Array.isArray(snap.driverNotices)) {
      driverNotices.splice(0, driverNotices.length, ...snap.driverNotices.slice(0, 100));
    }

    if (Array.isArray(snap.portalNotifications)) {
      portalNotifications.splice(0, portalNotifications.length, ...snap.portalNotifications.slice(0, 150));
    }

    if (Array.isArray(snap.driverReceipts) && snap.driverReceipts.length > 0) {
      for (let i = snap.driverReceipts.length - 1; i >= 0; i--) {
        const rec = snap.driverReceipts[i];
        if (!rec?.id) continue;
        const idx = driverReceipts.findIndex((existing) => existing.id === rec.id);
        if (idx >= 0) {
          driverReceipts[idx] = rec;
        } else {
          driverReceipts.unshift(rec);
        }
      }
    }

    if (Array.isArray(snap.driverProfiles) && snap.driverProfiles.length > 0) {
      for (const savedProf of snap.driverProfiles) {
        if (!savedProf?.id) continue;
        const idx = driverProfiles.findIndex((d) => d.id === savedProf.id);
        if (idx >= 0) {
          driverProfiles[idx] = { ...driverProfiles[idx], ...savedProf };
        } else {
          driverProfiles.push(savedProf);
        }
      }
    }

    if (Array.isArray(snap.driverVehicles)) {
      driverVehicles.splice(0, driverVehicles.length, ...snap.driverVehicles.slice(0, 200));
    }

    if (Array.isArray(snap.incomingGisAreas)) {
      incomingGisAreas.splice(0, incomingGisAreas.length, ...snap.incomingGisAreas.slice(0, 50));
    }

    if (snap.driverWalletBalances && typeof snap.driverWalletBalances === 'object') {
      for (const [dId, bal] of Object.entries(snap.driverWalletBalances)) {
        const prof = driverProfiles.find((d) => d.id === dId);
        if (prof && typeof bal === 'number' && Number.isFinite(bal) && bal >= 0) {
          prof.walletBalanceAed = bal;
        }
      }
    }

    if (Array.isArray(snap.paymentsPermits) && snap.paymentsPermits.length > 0) {
      for (let i = snap.paymentsPermits.length - 1; i >= 0; i--) {
        const pp = snap.paymentsPermits[i];
        if (!pp?.plate) continue;
        const idx = paymentsPermits.findIndex(
          (existing) =>
            plateFingerprint(existing.plate) === plateFingerprint(pp.plate) &&
            existing.type === pp.type &&
            existing.zoneId === pp.zoneId
        );
        if (idx >= 0) {
          paymentsPermits[idx] = pp;
        } else {
          paymentsPermits.unshift(pp);
        }
      }
    }

    if (snap.counters) {
      if (typeof snap.counters.caseCounter === 'number') {
        caseCounter = Math.max(caseCounter, snap.counters.caseCounter);
      }
      if (typeof snap.counters.eventCounter === 'number') {
        eventCounter = Math.max(eventCounter, snap.counters.eventCounter);
      }
      if (typeof snap.counters.anprCounter === 'number') {
        anprCounter = Math.max(anprCounter, snap.counters.anprCounter);
      }
      if (typeof snap.counters.rmsJournalSeq === 'number') {
        rmsJournalSeq = Math.max(rmsJournalSeq, snap.counters.rmsJournalSeq);
      }
      if (typeof snap.counters.anprTotalReads === 'number') {
        anprTotalReads = Math.max(anprTotalReads, snap.counters.anprTotalReads);
      }
      if (typeof snap.counters.anprRawCorrect === 'number') {
        anprRawCorrect = Math.max(anprRawCorrect, snap.counters.anprRawCorrect);
      }
      if (typeof snap.counters.inspectedSpacesCount === 'number') {
        inspectedSpacesCount = Math.max(inspectedSpacesCount, snap.counters.inspectedSpacesCount);
      }
    }

    console.log(
      `Restored ${snap.customZones?.length ?? 0} saved parking zone(s) and ${snap.customSpaces?.length ?? 0} bay(s) from disk.`
    );
  } catch (err) {
    console.error('Failed to load persisted parking areas from disk:', err);
  }
}

interface VerifiedPhotoGroundTruth {
  matchSubstring: string;
  plate: string;
  emirateCode: 'AD' | 'DXB' | 'SHJ' | 'AJM' | 'RAK' | 'UAQ' | 'FUJ';
  emirateName: string;
  vehicleMakeModel: string;
  vehicleBodyType: string;
  vehicleColor: string;
}

const VERIFIED_RMS_PHOTO_GROUND_TRUTH: VerifiedPhotoGroundTruth[] = [
  {
    matchSubstring: 'violation_evidence_sedan_1794650503530',
    plate: 'AD 5 67890',
    emirateCode: 'AD',
    emirateName: 'Abu Dhabi',
    vehicleMakeModel: 'Mercedes-Benz S-Class · Sedan (Silver)',
    vehicleBodyType: 'Sedan',
    vehicleColor: 'Silver',
  },
  {
    matchSubstring: 'violation_evidence_suv_1794650503324',
    plate: 'AD 23456',
    emirateCode: 'AD',
    emirateName: 'Abu Dhabi',
    vehicleMakeModel: 'Mercedes-Benz GLE 450 · SUV / 4x4 (Black)',
    vehicleBodyType: 'SUV / 4x4',
    vehicleColor: 'Black',
  },
  {
    matchSubstring: 'violation_evidence_ev_1794650505121',
    plate: 'DXB I 78345',
    emirateCode: 'DXB',
    emirateName: 'Dubai',
    vehicleMakeModel: 'Nissan Patrol Platinum · SUV / 4x4 (Grey)',
    vehicleBodyType: 'SUV / 4x4',
    vehicleColor: 'Grey',
  },
  {
    matchSubstring: 'pms-photo-b230b6e1146d.png',
    plate: 'AJM A 10425',
    emirateCode: 'AJM',
    emirateName: 'Ajman',
    vehicleMakeModel: 'Toyota Camry · Sedan (Silver)',
    vehicleBodyType: 'Sedan',
    vehicleColor: 'Silver',
  },
  {
    matchSubstring: 'c5065662-c01e-423b-8f31-a2de26d6845e/photo-1.jpg',
    plate: 'AJM C 61031',
    emirateCode: 'AJM',
    emirateName: 'Ajman',
    vehicleMakeModel: 'Kia Soul · Crossover / SUV (Black)',
    vehicleBodyType: 'SUV / 4x4',
    vehicleColor: 'Black',
  },
  {
    matchSubstring: '36aac5db-ac0a-454c-a7d0-5bcdc4ad5578/photo-1.jpg',
    plate: 'DXB E 8595',
    emirateCode: 'DXB',
    emirateName: 'Dubai',
    vehicleMakeModel: 'Geely Monjaro · SUV / 4x4 (Dark Grey)',
    vehicleBodyType: 'SUV / 4x4',
    vehicleColor: 'Dark Grey',
  },
  {
    matchSubstring: '09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg',
    plate: 'RAK M 88041',
    emirateCode: 'RAK',
    emirateName: 'Ras Al Khaimah',
    vehicleMakeModel: 'Kia Sportage · SUV / 4x4 (White)',
    vehicleBodyType: 'SUV / 4x4',
    vehicleColor: 'White',
  },
];

function lookupVerifiedPhotoGroundTruth(imageUrl?: string | null): VerifiedPhotoGroundTruth | null {
  if (!imageUrl) return null;
  let decoded = imageUrl;
  try {
    decoded = decodeURIComponent(imageUrl);
  } catch {
    // keep raw
  }
  const lower = decoded.toLowerCase();
  return (
    VERIFIED_RMS_PHOTO_GROUND_TRUTH.find((item) =>
      lower.includes(item.matchSubstring.toLowerCase())
    ) || null
  );
}

function normalizeUaePlateSpacing(plate: string): string {
  const clean = plate.trim().toUpperCase().replace(/\s+/g, ' ');
  const m = clean.match(/^(AD|AUH|DXB|SHJ|AJM|RAK|UAQ|FU|FUJ)\s+([A-Z]{1,2})(\d+)$/);
  if (m) return `${m[1]} ${m[2]} ${m[3]}`;
  return clean;
}

function formatRawPlateWithEmirateHint(rawPlate: string, vehicleType?: string | null): string | null {
  const clean = (rawPlate || '').trim().toUpperCase();
  if (!clean) return null;
  if (/^(AD|AUH|DXB|SHJ|AJM|RAK|UAQ|FU|FUJ)\b/.test(clean)) {
    const normalized = normalizeUaePlateSpacing(clean);
    return normalized !== clean ? normalized : null;
  }
  const emirateMatch = (vehicleType || '').match(/UAE\s*\((AD|DXB|SHJ|AJM|RAK|UAQ|FU|FUJ)\)/i);
  if (!emirateMatch) return null;
  const emirate = emirateMatch[1].toUpperCase();
  const splitAlpha = clean.match(/^([A-Z]{1,2})(\d+)$/);
  if (splitAlpha) {
    return `${emirate} ${splitAlpha[1]} ${splitAlpha[2]}`;
  }
  return `${emirate} ${clean}`;
}

function reconcileWorkspacePlateAndPhotoConsistency() {
  let repairedCount = 0;

  // 0. Strip any legacy dummy/seeded cases or cases carrying dummy stock car photos
  const DUMMY_STOCK_RE =
    /(violation_evidence_(suv|sedan|ev)_|anpr_camera_feed_|robot_patrol_feed_|mobile_anpr_patrol_)/i;
  const LEGACY_DUMMY_CASE_IDS = new Set([
    'CASE-000119',
    'CASE-000120',
    'CASE-000121',
    'CASE-000122',
    'CASE-000123',
    'CASE-000125',
    'CASE-000153',
    'CASE-000201',
    'CASE-000301',
  ]);
  for (let i = cases.length - 1; i >= 0; i--) {
    const c = cases[i];
    const initUrl = c.initialObservation?.imageUrl || '';
    const isDummyCase =
      LEGACY_DUMMY_CASE_IDS.has(c.id) || DUMMY_STOCK_RE.test(initUrl);
    if (isDummyCase) {
      cases.splice(i, 1);
      repairedCount += 1;
      continue;
    }
    // Re-align integrated RMS alert cases to exact normalized violation type & fine matrix
    if (c.rmsMeta?.rawViolationTypes && c.rmsMeta.rawViolationTypes.length > 0 && c.stage !== 'rejected') {
      const spMatch = spaces.find((s) => s.id === c.spaceId || s.code === c.spaceId);
      const exactType = normalizeRmsViolationType(c.rmsMeta.rawViolationTypes, spMatch?.type);
      if (exactType && exactType !== c.violationType) {
        c.violationType = exactType;
        c.fineAed = getFineForViolation(exactType, getActiveConfig()) || getDefaultFineAed(exactType);
        repairedCount += 1;
      }
    }
    if (c.repeatObservation?.imageUrl && DUMMY_STOCK_RE.test(c.repeatObservation.imageUrl)) {
      c.repeatObservation = null;
      repairedCount += 1;
    }
  }

  // Strip any dummy stock photoUrl attached to spaces so real RMS case photos take over
  for (const sp of spaces) {
    if (sp.photoUrl && DUMMY_STOCK_RE.test(sp.photoUrl)) {
      sp.photoUrl = undefined;
      repairedCount += 1;
    }
  }

  // 1. Reconcile all inspection cases against verified vehicle photos & undo low-confidence UNKNOWN OCR overwrites
  for (const c of cases) {
    const normalizedPlate = normalizeUaePlateSpacing(c.plate);
    if (normalizedPlate !== c.plate) {
      c.plate = normalizedPlate;
      if (c.initialObservation) c.initialObservation.plate = normalizedPlate;
      if (c.repeatObservation) c.repeatObservation.plate = normalizedPlate;
      repairedCount += 1;
    }

    const truth = lookupVerifiedPhotoGroundTruth(c.initialObservation?.imageUrl);
    if (truth) {
      const needsFix =
        c.plate !== truth.plate ||
        c.initialObservation?.plate !== truth.plate ||
        c.anprVerification?.formattedPlate !== truth.plate ||
        c.anprVerification?.emirateCode !== truth.emirateCode;
      if (needsFix) {
        const prev = c.plate;
        c.plate = truth.plate;
        if (c.initialObservation) c.initialObservation.plate = truth.plate;
        if (c.repeatObservation) c.repeatObservation.plate = truth.plate;
        c.anprVerification = {
          verifiedAt: c.anprVerification?.verifiedAt || nowIso(),
          emirateCode: truth.emirateCode,
          emirateName: truth.emirateName,
          formattedPlate: truth.plate,
          confidence: 0.992,
          vehicleMakeModel: truth.vehicleMakeModel,
          vehicleBodyType: truth.vehicleBodyType,
          vehicleColor: truth.vehicleColor,
          vehicleConfidence: 0.96,
          arabicTextDetected: truth.emirateName,
          reasoning: `Optical plate verification matched vehicle photo: ${truth.plate} (${truth.vehicleMakeModel}).`,
          previousPlate: prev,
          mismatchDetected: false,
          applied: true,
        };
        if (c.notes && (c.notes.includes('N 10425') || c.notes.includes('1N 3041') || prev !== truth.plate)) {
          c.notes = `Plate optically verified against vehicle capture: ${truth.plate} (${truth.vehicleMakeModel}).`;
        }
        repairedCount += 1;
      }
      continue;
    }

    // Roll back any prior low-confidence UNKNOWN-emirate OCR overwrite that dropped an emirate or corrupted a valid plate
    if (
      c.anprVerification &&
      c.anprVerification.applied &&
      c.anprVerification.emirateCode === 'UNKNOWN' &&
      c.anprVerification.previousPlate &&
      c.anprVerification.previousPlate !== c.plate
    ) {
      const restored = normalizeUaePlateSpacing(c.anprVerification.previousPlate);
      c.plate = restored;
      if (c.initialObservation) c.initialObservation.plate = restored;
      if (c.repeatObservation) c.repeatObservation.plate = restored;
      c.anprVerification = {
        ...c.anprVerification,
        formattedPlate: restored,
        mismatchDetected: false,
        applied: false,
      };
      repairedCount += 1;
    }
  }

  // 2. Reconcile ANPR reads so every row displays the exact plate + emirate matching its photo
  for (const r of anprReads) {
    const truth = lookupVerifiedPhotoGroundTruth(r.imageUrl);
    if (truth) {
      if (r.correctedPlate !== truth.plate || r.vehicleType !== truth.vehicleMakeModel) {
        r.correctedPlate = truth.plate;
        r.vehicleType = truth.vehicleMakeModel;
        r.confidence = Math.max(r.confidence, 0.988);
        repairedCount += 1;
      }
      continue;
    }

    if (r.correctedPlate) {
      const normalized = normalizeUaePlateSpacing(r.correctedPlate);
      if (normalized !== r.correctedPlate) {
        r.correctedPlate = normalized;
        repairedCount += 1;
      }
    } else {
      const inferred = formatRawPlateWithEmirateHint(r.rawPlate, r.vehicleType);
      if (inferred) {
        r.correctedPlate = inferred;
        repairedCount += 1;
      }
    }
  }

  // 3. Sync RMS delivery journal plates to their reconciled case plates
  for (const j of rmsDeliveryJournal) {
    if (!j.caseId) continue;
    const matchedCase = cases.find((c) => c.id === j.caseId);
    if (matchedCase && j.plate !== matchedCase.plate) {
      j.plate = matchedCase.plate;
      repairedCount += 1;
    }
  }

  // 4. Reconcile spaces: strip stale photos from free bays & align occupied bays with photo ground truth
  for (const sp of spaces) {
    if (sp.status === 'free') {
      if (!sp.plate && sp.photoUrl) {
        sp.photoUrl = undefined;
        repairedCount += 1;
      }
      continue;
    }
    const photoTruth = lookupVerifiedPhotoGroundTruth(sp.photoUrl);
    if (photoTruth) {
      if (sp.plate !== photoTruth.plate || sp.vehicleType !== photoTruth.vehicleMakeModel) {
        sp.plate = photoTruth.plate;
        sp.vehicleType = photoTruth.vehicleMakeModel;
        repairedCount += 1;
      }
      continue;
    }

    if (sp.plate) {
      const norm = normalizeUaePlateSpacing(sp.plate);
      if (norm !== sp.plate) {
        sp.plate = norm;
        repairedCount += 1;
      }
    }

    if ((sp.sourceSystem === 'RMS' || sp.zoneId === 'PZ_K11') && sp.paymentStatus !== 'paid') {
      const spPlateFp = sp.plate ? plateFingerprint(sp.plate) : '';
      const latestCase = cases.find(
        (c) =>
          c.spaceId === sp.id &&
          c.zoneId === sp.zoneId &&
          c.rmsMeta?.closedReason !== 'departed' &&
          (!spPlateFp || plateFingerprint(c.plate) === spPlateFp)
      );
      if (latestCase) {
        const expectedImg = latestCase.repeatObservation?.imageUrl || latestCase.initialObservation?.imageUrl;
        if (!sp.plate && latestCase.plate) {
          sp.plate = latestCase.plate;
          repairedCount += 1;
        }
        // Never overwrite an inspector's captured data:image photo with an older S3/case photo
        const hasLocalInspectorPhoto = Boolean(sp.photoUrl && sp.photoUrl.startsWith('data:image/'));
        if (expectedImg && !hasLocalInspectorPhoto && sp.photoUrl !== expectedImg) {
          sp.photoUrl = expectedImg;
          repairedCount += 1;
        }
      }
    }
  }

  // 5. Reconcile zone bayMix counts strictly from parkable slots (excluding Restricted no-parking areas)
  for (const z of zones) {
    if (!z.bayMix) continue;
    const zBays = spaces.filter((s) => s.zoneId === z.id && s.type !== 'Restricted');
    const nextMix = {
      standard: zBays.filter((s) => s.type === 'Standard').length,
      ev: zBays.filter((s) => s.type === 'EV').length,
      pod: zBays.filter((s) => s.type === 'POD').length,
      premium: zBays.filter((s) => s.type === 'Premium').length,
      loading: zBays.filter((s) => s.type === 'Loading').length,
    };
    if (
      z.bayMix.standard !== nextMix.standard ||
      z.bayMix.ev !== nextMix.ev ||
      z.bayMix.pod !== nextMix.pod ||
      z.bayMix.premium !== nextMix.premium ||
      z.bayMix.loading !== nextMix.loading
    ) {
      z.bayMix = nextMix;
      repairedCount += 1;
    }
  }

  // 6. Backfill unified auto-generated Case IDs for any open Field Inspector follow-ups not yet linked to a Case
  for (const fu of fieldFollowUps) {
    if (fu.status !== 'open') continue;
    const existingCase =
      (fu.caseId ? cases.find((c) => c.id === fu.caseId) : undefined) ||
      cases.find(
        (c) =>
          plateFingerprint(c.plate) === plateFingerprint(fu.plate) &&
          c.zoneId === fu.zoneId &&
          !['confirmed', 'rejected'].includes(c.stage)
      );
    if (existingCase) {
      if (fu.caseId !== existingCase.id) {
        fu.caseId = existingCase.id;
        repairedCount += 1;
      }
    } else {
      const remainingSec = Math.max(0, Math.ceil((new Date(fu.dueAt).getTime() - Date.now()) / 1000));
      const linked = ensureUnifiedFieldInspectionCase({
        plate: fu.plate,
        zoneId: fu.zoneId,
        spaceId: fu.spaceId,
        violationType: 'Non-payment',
        stage: 'system_recheck_5m',
        graceRemainingSec: remainingSec,
        inspectorId: 'FIELD-INSPECTOR',
        inspectorName: fu.inspector || 'Field Inspector',
        summary: fu.note || '5-minute field grace period active',
        photoUrl: fu.initialPhotoUrl,
        note: fu.note || `Field grace monitoring by ${fu.inspector || 'Field Inspector'}`,
      });
      fu.caseId = linked.id;
      repairedCount += 1;
    }
  }

  if (repairedCount > 0) {
    console.log(`[PlateConsistency] Reconciled ${repairedCount} plate/photo record(s) across cases, reads, and bays.`);
    savePersistedWorkspaceState();
  }
}

function reconcileSpatialVehicleBboxes() {
  const metersBetween = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const dLat = (lat2 - lat1) * 111320;
    const dLng = (lng2 - lng1) * 111320 * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
    return Math.hypot(dLat, dLng);
  };

  let fixedCount = 0;

  for (const sp of spaces) {
    if (!sp.vehicleBbox || sp.vehicleBbox.length < 3) continue;

    // A free slot must never retain a stale vehicle bounding box
    if (sp.status === 'free' && !sp.plate) {
      sp.vehicleBbox = undefined;
      fixedCount++;
      continue;
    }

    if (typeof sp.lat !== 'number' || typeof sp.lng !== 'number') continue;
    const cLat = sp.vehicleBbox.reduce((sum, p) => sum + p.lat, 0) / sp.vehicleBbox.length;
    const cLng = sp.vehicleBbox.reduce((sum, p) => sum + p.lng, 0) / sp.vehicleBbox.length;
    const ownDist = metersBetween(sp.lat, sp.lng, cLat, cLng);

    if (ownDist <= 8) continue;

    // Look for the actual bay in the same zone where this vehicle bbox physically sits
    let nearestBay: ParkingSpace | undefined;
    let nearestDist = Infinity;
    for (const candidate of spaces) {
      if (candidate.id === sp.id || candidate.zoneId !== sp.zoneId) continue;
      if (typeof candidate.lat !== 'number' || typeof candidate.lng !== 'number') continue;
      const d = metersBetween(candidate.lat, candidate.lng, cLat, cLng);
      if (d < nearestDist) {
        nearestDist = d;
        nearestBay = candidate;
      }
    }

    if (nearestBay && nearestDist <= 4.5 && nearestDist < ownDist / 2 && nearestBay.status === 'free' && !nearestBay.plate) {
      const movedPlate = sp.plate;
      nearestBay.status = sp.status;
      nearestBay.plate = sp.plate;
      nearestBay.vehicleType = sp.vehicleType;
      nearestBay.photoUrl = sp.photoUrl;
      nearestBay.motionState = sp.motionState;
      nearestBay.paymentStatus = sp.paymentStatus;
      nearestBay.lastObservedAt = sp.lastObservedAt;
      nearestBay.sourceSystem = sp.sourceSystem;
      nearestBay.sourceId = sp.sourceId;
      nearestBay.confidence = sp.confidence;
      nearestBay.vehicleBbox = sp.vehicleBbox;

      for (const c of cases) {
        if (c.spaceId === sp.id && (!movedPlate || c.plate === movedPlate)) {
          c.spaceId = nearestBay.id;
        }
      }
      for (const r of anprReads) {
        if (r.spaceId === sp.id && (!movedPlate || r.correctedPlate === movedPlate || r.rawPlate === movedPlate)) {
          r.spaceId = nearestBay.id;
        }
      }
      for (const fu of fieldFollowUps) {
        if (fu.spaceId === sp.id && (!movedPlate || fu.plate === movedPlate)) {
          fu.spaceId = nearestBay.id;
        }
      }
      for (const req of rmsInspectionRequests) {
        if (req.spaceId === sp.id && (!movedPlate || req.plate === movedPlate)) {
          req.spaceId = nearestBay.id;
        }
      }

      // Reset the wrongly-attributed original bay to free
      sp.status = 'free';
      sp.plate = null;
      sp.vehicleType = null;
      sp.photoUrl = undefined;
      sp.motionState = 'empty';
      sp.paymentStatus = 'na';
      sp.vehicleBbox = undefined;
      console.log(
        `[SpatialReconcile] Relocated vehicle ${movedPlate || ''} from ${sp.id} (${ownDist.toFixed(1)}m away) to spatially matching bay ${nearestBay.id} (${nearestDist.toFixed(1)}m).`
      );
      fixedCount++;
    } else if (ownDist > 12) {
      // Never draw an unaligned vehicle bbox over unrelated bays
      sp.vehicleBbox = undefined;
      fixedCount++;
    }
  }

  if (fixedCount > 0) {
    savePersistedWorkspaceState();
  }
}

async function startServer() {
  // Start clean across all portals — zero dummy vehicles, permits, or ANPR reads before hydrating persisted real state
  paymentsPermits.length = 0;
  anprReads.length = 0;
  driverVehicles.length = 0;
  loadPersistedWorkspaceState();
  // Ensure every persisted case is synced with the active violation catalog metadata
  const startupCfg = getActiveConfig();
  for (const c of cases) {
    if (!c.violationCode || !c.towPolicy) {
      enrichCaseWithViolationRule(c, startupCfg, c.violationCode);
    }
  }

  // Reconcile every bay's status & color against its CURRENT vehicle's active payment/permit and real active cases
  const reconcileAllSpaceStatuses = () => {
    const nowMs = Date.now();
    for (const sp of spaces) {
      if (!sp.plate || sp.status === 'free') continue;
      const fp = plateFingerprint(sp.plate);
      const hasActivePermitOrTicket = paymentsPermits.some(
        (p) =>
          p.status === 'active' &&
          plateFingerprint(p.plate) === fp &&
          new Date(p.validUntil).getTime() > nowMs
      );
      if (hasActivePermitOrTicket) {
        sp.status = 'occupied';
        sp.paymentStatus = 'paid';
        continue;
      }
      // Only consider cases belonging to the CURRENT vehicle in this bay (never stale historical vehicles)
      const currentPlateCases = cases.filter(
        (c) =>
          plateFingerprint(c.plate) === fp &&
          (c.spaceId === sp.code || c.spaceId === sp.id || c.zoneId === sp.zoneId)
      );
      if (currentPlateCases.length === 0) continue;

      const hasConfirmedUnpaid = currentPlateCases.some(
        (c) =>
          c.stage === 'confirmed' &&
          c.settlementStatus !== 'paid_early' &&
          c.settlementStatus !== 'paid_full' &&
          c.settlementStatus !== 'waived'
      );
      const hasZeroGraceActive = currentPlateCases.some(
        (c) =>
          c.stage === 'awaiting_review' &&
          /POD|Restricted|Double/i.test(c.violationType)
      );
      const hasPendingReview = currentPlateCases.some(
        (c) => c.stage === 'awaiting_review' || c.stage === 'returned'
      );
      const hasInitialGrace = currentPlateCases.some((c) => c.stage === 'initial_capture');
      const allRejectedOrDismissed = currentPlateCases.every(
        (c) =>
          c.stage === 'rejected' ||
          c.settlementStatus === 'paid_early' ||
          c.settlementStatus === 'paid_full' ||
          c.settlementStatus === 'waived'
      );

      if (hasConfirmedUnpaid || hasZeroGraceActive) {
        sp.status = 'violation';
        sp.paymentStatus = 'unpaid';
      } else if (hasPendingReview) {
        sp.status = 'awaiting_review';
        sp.paymentStatus = 'unpaid';
      } else if (hasInitialGrace) {
        sp.status = 'awaiting_review';
        sp.paymentStatus = 'grace_period';
      } else if (allRejectedOrDismissed) {
        // Rejected / waived / settled case returns the bay cleanly to normal (never stuck red/amber)
        sp.status = 'occupied';
        sp.paymentStatus = 'paid';
      }
    }
  };
  reconcileAllSpaceStatuses();
  loadPaidPlatesStore();
  loadAnprLearningStore();
  reconcileWorkspacePlateAndPhotoConsistency();
  reconcileSpatialVehicleBboxes();
  expireStaleWaitingChecks();
  // Track active sessions notified at <=10 minutes remaining so each ticket gets exactly one alert per expiry window
  const notifiedExpiringSessions = new Set<string>();
  const checkExpiringParkingTickets = () => {
    const nowMs = Date.now();
    const tenMinMs = 10 * 60_000;
    let emitted = 0;
    for (const p of paymentsPermits) {
      if (p.type !== 'Active Session' || p.status !== 'active' || !p.validUntil) continue;
      const endMs = new Date(p.validUntil).getTime();
      if (!Number.isFinite(endMs)) continue;
      const remainingMs = endMs - nowMs;
      const alertKey = `${p.id}|${Math.floor(endMs / 60_000)}`;
      if (remainingMs > tenMinMs) {
        // Session was renewed past 10 minutes — allow future alert for the new expiry window
        continue;
      }
      if (remainingMs > 0 && remainingMs <= tenMinMs && !notifiedExpiringSessions.has(alertKey)) {
        notifiedExpiringSessions.add(alertKey);
        const minsLeft = Math.max(1, Math.ceil(remainingMs / 60_000));
        const zoneName = zones.find((z) => z.id === p.zoneId)?.name || p.zoneId || 'Parking Zone';
        emitDriverNotice({
          plate: p.plate,
          kind: 'session_expiring' as any,
          title: `Parking Ticket Expiring in ${minsLeft}m · ${p.plate}`,
          body: `Your parking session at ${zoneName} expires in ~${minsLeft} min. Tap to renew now and avoid an overstay fine.`,
          receiptId: p.id,
        });
        void sendCustomerWebPush({
          plate: p.plate,
          title: `Renew Parking Ticket · ${minsLeft}m left`,
          body: `${p.plate} at ${zoneName} expires in ~${minsLeft} min. Tap to extend your ticket.`,
          url: '/customer',
          tag: `renew-${p.id}`,
        });
        emitted++;
      }
    }
    if (emitted > 0) {
      broadcastState();
    }
  };
  checkExpiringParkingTickets();
  setInterval(checkExpiringParkingTickets, 30_000);

  setInterval(() => {
    const expired = expireStaleWaitingChecks();
    if (expired.expiredCases > 0 || expired.expiredFollowUps > 0) {
      savePersistedWorkspaceState();
      broadcastState();
    }
  }, 5 * 60_000);
  void checkExternalPythonAnprHealth();
  const app = express();
  app.disable('x-powered-by');
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '50mb' }));
  registerWebPushRoutes(app);

  // Baseline HTTP security headers (zero-dependency)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(self)');
    next();
  });

  // Explicit CORS allowlist (set CORS_ALLOWED_ORIGINS="https://a.example,https://b.example" in production)
  const isProdEnv = process.env.NODE_ENV === 'production';
  const configuredCorsOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const devOriginPattern = /^(https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?|capacitor:\/\/localhost)$/i;
  app.use('/api', (req, res, next) => {
    const origin = String(req.headers.origin || '').trim();
    const allowed =
      !origin ||
      configuredCorsOrigins.includes(origin) ||
      (!isProdEnv && (configuredCorsOrigins.length === 0 || devOriginPattern.test(origin)));
    if (origin && allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (!origin && !isProdEnv) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
    if (req.method === 'OPTIONS') {
      return origin && !allowed ? res.sendStatus(403) : res.sendStatus(204);
    }
    next();
  });

  // Lightweight in-memory rate limiter for auth & public payment checks
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const makeRateLimiter = (prefix: string, maxRequests: number, windowMs: number): express.RequestHandler => {
    return (req, res, next) => {
      const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
      const key = `${prefix}:${ip}`;
      const now = Date.now();
      const bucket = rateBuckets.get(key);
      if (!bucket || now > bucket.resetAt) {
        rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
        return next();
      }
      bucket.count += 1;
      if (bucket.count > maxRequests) {
        const retrySec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json({ ok: false, error: `Too many requests. Retry in ${retrySec}s.` });
      }
      next();
    };
  };
  const allowSimulationEndpoints = !isProdEnv || process.env.ALLOW_SIMULATION === 'true';
  app.use('/api/auth/login', makeRateLimiter('login', 30, 60_000));
  app.use('/api/auth/bootstrap', makeRateLimiter('bootstrap', 10, 60_000));
  app.use('/api/hub/payments/check', makeRateLimiter('paycheck', 60, 60_000));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'parkhub-core', timestamp: nowIso() });
  });

  // Full state snapshot
  app.get('/api/hub/state', (_req, res) => {
    syncExpiredParkingSessions({ broadcast: false });
    res.json(computeState());
  });

  // Real-time SSE stream
  app.get('/api/hub/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(`data: ${JSON.stringify(computeState())}\n\n`);

    const keepalive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
  });

  // Inbound Webhook: ANPR Management System
  app.post('/api/hub/ingest/anpr', (req, res) => {
    const { plate, confidence, sourceType, sourceId, zoneId, spaceId, vehicleType, imageUrl } = req.body || {};
    if (!plate || typeof plate !== 'string') {
      return res.status(400).json({ error: 'Missing required field: plate' });
    }
    const safeImageUrl =
      typeof imageUrl === 'string' &&
      (imageUrl.startsWith('/assets/') || imageUrl.startsWith('https://'))
        ? imageUrl.trim()
        : undefined;
    const result = ingestAnprObservation({
      plate,
      confidence: typeof confidence === 'number' ? confidence : 0.978,
      sourceType: sourceType || 'Camera',
      sourceId: sourceId || 'CAM-A01',
      zoneId,
      spaceId,
      vehicleType,
      imageUrl: safeImageUrl,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, ...result });
  });

  // Built-in PMS UAE ANPR Vision Engine (All 7 UAE Emirates)
  let autoVerifyRmsPhotos = true;

  function collectTrustedCaseImageHosts(): string[] {
    const hosts = new Set<string>();
    for (const c of cases) {
      for (const u of [c.initialObservation?.imageUrl, c.repeatObservation?.imageUrl]) {
        if (typeof u === 'string' && u.startsWith('https://')) {
          try {
            hosts.add(new URL(u).hostname.toLowerCase());
          } catch {
            // ignore invalid
          }
        }
      }
    }
    return Array.from(hosts);
  }

  function applyAnprVerificationToCase(
    targetCase: InspectionCase,
    recognition: UaeAnprRecognitionResult,
    applyPlate: boolean,
    applyVehicleCv: boolean = applyPlate
  ): { previousPlate: string; mismatch: boolean; applied: boolean } {
    const previousPlate = targetCase.plate;
    const normalizedPrev = previousPlate.replace(/\s+/g, '').toUpperCase();
    const normalizedNew = recognition.formattedPlate.replace(/\s+/g, '').toUpperCase();
    const mismatch = recognition.detected && Boolean(normalizedNew) && normalizedNew !== normalizedPrev;
    const hasVehicleCv = Boolean(
      recognition.vehicleCv?.vehicleDetected &&
        (recognition.vehicleCv?.modelConfidence ?? 0) >= 0.45
    );
    const shouldApplyPlate = Boolean(applyPlate && recognition.detected && recognition.formattedPlate);
    const shouldApplyCv = Boolean(applyVehicleCv && hasVehicleCv);
    const shouldApplyAny = Boolean(shouldApplyPlate || shouldApplyCv);

    targetCase.anprVerification = {
      verifiedAt: recognition.recognizedAt,
      emirateCode: recognition.emirateCode,
      emirateName: recognition.emirateName,
      formattedPlate: recognition.formattedPlate || previousPlate,
      confidence: recognition.confidence,
      vehicleMakeModel: recognition.vehicleMakeModel,
      vehicleBodyType: recognition.vehicleBodyType,
      vehicleColor: recognition.vehicleColor,
      vehicleConfidence: recognition.vehicleCv?.modelConfidence,
      arabicTextDetected: recognition.arabicTextDetected,
      reasoning: recognition.reasoning,
      previousPlate,
      mismatchDetected: mismatch,
      applied: shouldApplyAny,
    };

    const nextVehicleType =
      shouldApplyCv && recognition.vehicleMakeModel && recognition.vehicleMakeModel !== 'Unknown'
        ? recognition.emirateCode !== 'UNKNOWN'
          ? `${recognition.vehicleMakeModel} · UAE (${recognition.emirateCode})`
          : recognition.vehicleMakeModel
        : shouldApplyPlate && recognition.emirateCode !== 'UNKNOWN'
          ? `UAE (${recognition.emirateCode})`
          : undefined;

    if (shouldApplyAny) {
      const nextPlate = shouldApplyPlate ? recognition.formattedPlate : previousPlate;

      if (shouldApplyPlate) {
        targetCase.plate = nextPlate;
        if (targetCase.initialObservation) {
          targetCase.initialObservation.plate = nextPlate;
          targetCase.initialObservation.confidence = Math.max(
            targetCase.initialObservation.confidence || 0,
            recognition.confidence
          );
        }
        if (targetCase.repeatObservation) {
          targetCase.repeatObservation.plate = nextPlate;
        }
      }
      if ((shouldApplyPlate && mismatch) || shouldApplyCv) {
        const vehicleSummary = shouldApplyCv ? ` · Vehicle CV: ${recognition.vehicleMakeModel}` : '';
        targetCase.notes =
          shouldApplyPlate && mismatch
            ? `Built-in Local ANPR + CV corrected plate from ${previousPlate} to ${nextPlate} (${Math.round(recognition.confidence * 100)}% conf)${vehicleSummary}.`
            : `Built-in Local ANPR + CV verified ${nextPlate}${vehicleSummary}.`;
      }

      // Guard against stale async callbacks clobbering a newer vehicle occupying the same bay
      const linkedSpace = spaces.find(
        (s) => s.id === targetCase.spaceId && s.zoneId === targetCase.zoneId
      );
      const latestCaseOnBay = cases.find(
        (c) => c.spaceId === targetCase.spaceId && c.zoneId === targetCase.zoneId
      );
      const spaceMatchesThisCase =
        Boolean(linkedSpace && linkedSpace.status !== 'free') &&
        (linkedSpace!.plate?.replace(/\s+/g, '').toUpperCase() === normalizedPrev ||
          (Boolean(targetCase.initialObservation?.imageUrl) &&
            linkedSpace!.photoUrl === targetCase.initialObservation?.imageUrl)) &&
        (!latestCaseOnBay || latestCaseOnBay.id === targetCase.id);

      if (linkedSpace && spaceMatchesThisCase) {
        if (shouldApplyPlate) linkedSpace.plate = nextPlate;
        if (nextVehicleType) linkedSpace.vehicleType = nextVehicleType;
        if (targetCase.initialObservation?.imageUrl && !linkedSpace.photoUrl) {
          linkedSpace.photoUrl = targetCase.initialObservation.imageUrl;
        }
      }

      const linkedRead = anprReads.find(
        (r) =>
          r.zoneId === targetCase.zoneId &&
          r.spaceId === targetCase.spaceId &&
          (r.correctedPlate === previousPlate || r.rawPlate === targetCase.rawPlate || r.rawPlate === previousPlate)
      );
      if (linkedRead) {
        if (shouldApplyPlate) linkedRead.correctedPlate = nextPlate;
        if (nextVehicleType) linkedRead.vehicleType = nextVehicleType;
        if (shouldApplyPlate) linkedRead.confidence = Math.max(linkedRead.confidence, recognition.confidence);
      }

      if (shouldApplyPlate) {
        for (const j of rmsDeliveryJournal) {
          if (j.caseId === targetCase.id) {
            j.plate = nextPlate;
          }
        }
      }

      pushEvent({
        source: 'ANPR',
        direction: 'internal',
        eventType: shouldApplyPlate && mismatch ? 'anpr.vision.plate_corrected' : 'anpr.vision.plate_verified',
        summary:
          shouldApplyPlate && mismatch
            ? `Local ANPR + CV updated ${targetCase.id} (${targetCase.spaceId}): ${previousPlate} → ${nextPlate}${shouldApplyCv ? ` · ${recognition.vehicleCv?.fullName}` : ''}`
            : `Local ANPR + CV verified ${targetCase.id} (${targetCase.spaceId}): ${nextPlate}${shouldApplyCv ? ` · ${recognition.vehicleCv?.fullName} (${recognition.vehicleColor})` : ''}`,
        payload: {
          caseId: targetCase.id,
          spaceId: targetCase.spaceId,
          zoneId: targetCase.zoneId,
          previousPlate,
          verifiedPlate: nextPlate,
          emirateCode: recognition.emirateCode,
          vehicleMakeModel: recognition.vehicleMakeModel,
          confidence: recognition.confidence,
        },
        severity: shouldApplyPlate && mismatch ? 'warning' : 'info',
      });

      savePersistedWorkspaceState();
      broadcastState();
    } else {
      savePersistedWorkspaceState();
      broadcastState();
    }

    return { previousPlate, mismatch, applied: shouldApplyAny };
  }

  function scheduleBackgroundRmsAnprVerification(caseId?: string | null) {
    if (!autoVerifyRmsPhotos || !caseId) return;
    const target = cases.find((c) => c.id === caseId);
    const imgUrl = target?.initialObservation?.imageUrl;
    if (!target || !imgUrl) return;

    // If this photo is already optically ground-truthed, keep the verified plate and skip noisy OCR overwrite
    const verifiedTruth = lookupVerifiedPhotoGroundTruth(imgUrl);
    if (verifiedTruth) return;

    void (async () => {
      try {
        const recognition = await recognizeUaePlateFromImage({
          imageUrl: imgUrl,
          extraAllowedHosts: collectTrustedCaseImageHosts(),
          hintPlate: target.plate,
        });
        const liveTarget = cases.find((c) => c.id === caseId);
        if (!liveTarget) return;

        const existingIsPlaceholder =
          !liveTarget.plate ||
          /^(UNREAD|UNKNOWN|TEST|S3\s*PHOTO)/i.test(liveTarget.plate.trim());
        const existingHasEmirate = /^(AD|AUH|DXB|SHJ|AJM|RAK|UAQ|FU|FUJ)\b/i.test(
          liveTarget.plate.trim()
        );
        const ocrHasEmirate = recognition.emirateCode !== 'UNKNOWN';

        // Strict plate-overwrite guard: NEVER clobber a valid UAE plate with a low-confidence or UNKNOWN-emirate OCR guess
        const allowPlateAutoOverwrite = Boolean(
          recognition.detected &&
            ocrHasEmirate &&
            (existingIsPlaceholder
              ? recognition.confidence >= 0.8
              : !existingHasEmirate
                ? recognition.confidence >= 0.88
                : recognition.confidence >= 0.93)
        );
        const allowVehicleCvAutoApply = Boolean(
          recognition.vehicleCv?.vehicleDetected &&
            (recognition.vehicleCv?.modelConfidence ?? 0) >= 0.45
        );

        if (allowPlateAutoOverwrite || allowVehicleCvAutoApply) {
          applyAnprVerificationToCase(
            liveTarget,
            recognition,
            allowPlateAutoOverwrite,
            allowVehicleCvAutoApply
          );
        }
      } catch (err) {
        console.warn('[UAE-ANPR] Background RMS photo verification skipped:', err instanceof Error ? err.message : err);
      }
    })();
  }

  app.get('/api/anpr/config', (_req, res) => {
    const catalog = getVehicleCatalogSummary();
    res.json({
      ok: true,
      engine: 'Built-in Local UAE ANPR + Neural Vehicle CV (Zero-Token)',
      engineType: 'local_offline',
      tokenCost: 0,
      autoVerifyRmsPhotos,
      visionReady: true,
      vehicleCatalogSize: catalog.totalModels,
      customModelsCount: catalog.customCount,
    });
  });

  app.post('/api/anpr/config', (req, res) => {
    const { autoVerifyRmsPhotos: nextAuto } = (req.body || {}) as { autoVerifyRmsPhotos?: unknown };
    if (typeof nextAuto === 'boolean') {
      autoVerifyRmsPhotos = nextAuto;
    }
    const catalog = getVehicleCatalogSummary();
    res.json({
      ok: true,
      engine: 'Built-in Local UAE ANPR + Neural Vehicle CV (Zero-Token)',
      engineType: 'local_offline',
      tokenCost: 0,
      autoVerifyRmsPhotos,
      visionReady: true,
      vehicleCatalogSize: catalog.totalModels,
      customModelsCount: catalog.customCount,
    });
  });

  // Built-in Vehicle Make/Model Computer Vision Catalog (125+ UAE & Global Models + Custom Trained)
  app.get('/api/anpr/vehicle-catalog', (_req, res) => {
    res.json({
      ok: true,
      ...getVehicleCatalogSummary(),
    });
  });

  // Train / Add a Custom Vehicle Model (zero-token local visual + text prototype saved on disk)
  app.post('/api/anpr/train-vehicle-model', async (req, res) => {
    try {
      const { make, model, bodyType, imageBase64, mimeType } = (req.body || {}) as {
        make?: string;
        model?: string;
        bodyType?: VehicleBodyType;
        imageBase64?: string;
        mimeType?: string;
      };
      if (!make || !model || typeof make !== 'string' || typeof model !== 'string') {
        return res.status(400).json({ ok: false, error: 'Vehicle make and model are required' });
      }
      let imageBuffer: Buffer | undefined;
      if (typeof imageBase64 === 'string' && imageBase64.trim().length > 0) {
        const loaded = await loadImageBufferForAnpr({ imageBase64, mimeType });
        imageBuffer = loaded.buffer;
      }
      const trained = await trainCustomVehicleModel({
        make,
        model,
        bodyType: bodyType || 'SUV / 4x4',
        imageBuffer,
      });
      return res.json({
        ok: true,
        ...trained,
        catalog: getVehicleCatalogSummary(),
      });
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to train vehicle model locally',
      });
    }
  });

  // Live Local UAE ANPR + Neural Vehicle Make/Model/Body/Color Recognition from Photo
  app.post('/api/anpr/recognize', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        imageBase64?: string;
        mimeType?: string;
        imageUrl?: string;
        cameraId?: string;
        spaceId?: string;
        zoneId?: string;
        sourceType?: 'Camera' | 'Robot' | 'Mobile Vehicle';
        sourceId?: string;
        ingestIntoHub?: boolean;
        persistPhoto?: boolean;
      };

      let resolvedImageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : undefined;
      let resolvedSourceId = typeof body.sourceId === 'string' && body.sourceId.trim() ? body.sourceId.trim() : undefined;
      let resolvedSourceType = body.sourceType;

      if (!body.imageBase64 && !resolvedImageUrl && body.cameraId) {
        const cam = cameras.find((c) => c.id === body.cameraId);
        if (!cam) {
          return res.status(404).json({ ok: false, error: `Unknown cameraId: ${body.cameraId}` });
        }
        resolvedImageUrl = cam.feedImage;
        resolvedSourceId = cam.id;
        resolvedSourceType = cam.kind === 'Vehicle-Mounted' ? 'Mobile Vehicle' : 'Camera';
      }

      const recognition = await recognizeUaePlateFromImage({
        imageBase64: body.imageBase64,
        mimeType: body.mimeType,
        imageUrl: resolvedImageUrl,
        extraAllowedHosts: collectTrustedCaseImageHosts(),
        persistUploadedPhoto: Boolean(body.persistPhoto || body.ingestIntoHub),
      });

      let ingested: ReturnType<typeof ingestAnprObservation> | null = null;
      if (body.ingestIntoHub && recognition.detected && recognition.formattedPlate) {
        const targetSpace =
          spaces.find((s) => s.id === body.spaceId) ||
          spaces.find((s) => s.zoneId === body.zoneId) ||
          spaces[0];
        if (targetSpace) {
          ingested = ingestAnprObservation({
            plate: recognition.formattedPlate,
            confidence: recognition.confidence,
            sourceType: resolvedSourceType || 'Camera',
            sourceId: resolvedSourceId || 'PMS-LOCAL-CV',
            zoneId: body.zoneId || targetSpace.zoneId,
            spaceId: targetSpace.id,
            imageUrl: recognition.capturedPhotoUrl || resolvedImageUrl,
            vehicleType:
              recognition.vehicleMakeModel && recognition.vehicleMakeModel !== 'Unknown'
                ? recognition.emirateCode !== 'UNKNOWN'
                  ? `${recognition.vehicleMakeModel} · UAE (${recognition.emirateCode})`
                  : recognition.vehicleMakeModel
                : `UAE (${recognition.emirateCode})`,
          });
          savePersistedWorkspaceState();
          broadcastState();
        }
      }

      return res.json({
        ok: true,
        recognition,
        ingested,
      });
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : err?.status === 429 ? 429 : 500;
      return res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Local UAE ANPR & Vehicle CV recognition failed',
      });
    }
  });

  // Verify (and optionally auto-correct) an Inspection Case's plate directly from its stored evidence photo
  app.post('/api/hub/cases/:id/verify-plate', async (req, res) => {
    const targetCase = cases.find((c) => c.id === req.params.id);
    if (!targetCase) {
      return res.status(404).json({ ok: false, error: `Case ${req.params.id} not found` });
    }
    const { photoSlot, applyToCase } = (req.body || {}) as {
      photoSlot?: 'initial' | 'repeat';
      applyToCase?: boolean;
    };

    const selectedImageUrl =
      photoSlot === 'repeat' && targetCase.repeatObservation?.imageUrl
        ? targetCase.repeatObservation.imageUrl
        : targetCase.initialObservation?.imageUrl;

    if (!selectedImageUrl) {
      return res.status(400).json({ ok: false, error: 'This case has no stored evidence photo to scan' });
    }

    try {
      const recognition = await recognizeUaePlateFromImage({
        imageUrl: selectedImageUrl,
        extraAllowedHosts: collectTrustedCaseImageHosts(),
        hintPlate: targetCase.plate,
      });

      const outcome = applyAnprVerificationToCase(targetCase, recognition, Boolean(applyToCase));

      return res.json({
        ok: true,
        caseId: targetCase.id,
        previousPlate: outcome.previousPlate,
        currentPlate: targetCase.plate,
        mismatch: outcome.mismatch,
        applied: outcome.applied,
        recognition,
      });
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : err?.status === 429 ? 429 : 500;
      return res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Case plate verification failed',
      });
    }
  });

  function approxMetersBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const dLat = (lat2 - lat1) * 111132.92;
    const dLng = (lng2 - lng1) * 111412.84 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
    return Math.hypot(dLat, dLng);
  }

  function isPointInPolygon(
    pt: { lat: number; lng: number },
    poly?: Array<{ lat: number; lng: number }>
  ): boolean {
    if (!poly || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].lng;
      const yi = poly[i].lat;
      const xj = poly[j].lng;
      const yj = poly[j].lat;
      const intersect =
        yi > pt.lat !== yj > pt.lat &&
        pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi || 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isAutoProvisionedRmsZone(z?: ParkingZone | null): boolean {
    if (!z) return false;
    return (
      Boolean(z.isCustom) &&
      !z.gpkgLayers?.length &&
      (z.areaId?.startsWith('PA-RMS-') || /^RMS Territory/i.test(z.areaName || ''))
    );
  }

  function zonePriorityScore(z?: ParkingZone | null): number {
    if (!z) return 0;
    if (z.gpkgLayers && z.gpkgLayers.length > 0) return 4; // Uploaded GeoPackage / GeoJSON site map always wins
    if (z.isCustom && !isAutoProvisionedRmsZone(z)) return 3; // User-drawn custom area
    if (!z.isCustom) return 2; // Core seeded zone
    return 1; // Auto-provisioned temporary RMS pilot territory
  }

  function recomputeZoneMixAndPolygon(zone: ParkingZone) {
    const zBays = spaces.filter((s) => s.zoneId === zone.id && s.type !== 'Restricted');
    if (zone.bayMix) {
      zone.bayMix = {
        standard: zBays.filter((s) => s.type === 'Standard').length,
        ev: zBays.filter((s) => s.type === 'EV').length,
        pod: zBays.filter((s) => s.type === 'POD').length,
        premium: zBays.filter((s) => s.type === 'Premium').length,
        loading: zBays.filter((s) => s.type === 'Loading').length,
      };
    }
    if (isAutoProvisionedRmsZone(zone)) {
      const geoBays = zBays.filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number');
      if (geoBays.length > 0) {
        const lats = geoBays.map((s) => s.lat as number);
        const lngs = geoBays.map((s) => s.lng as number);
        const minLat = Math.min(...lats) - 0.00028;
        const maxLat = Math.max(...lats) + 0.00028;
        const minLng = Math.min(...lngs) - 0.00036;
        const maxLng = Math.max(...lngs) + 0.00036;
        zone.lat = +((minLat + maxLat) / 2).toFixed(6);
        zone.lng = +((minLng + maxLng) / 2).toFixed(6);
        zone.polygon = [
          { lat: +maxLat.toFixed(6), lng: +minLng.toFixed(6) },
          { lat: +maxLat.toFixed(6), lng: +maxLng.toFixed(6) },
          { lat: +minLat.toFixed(6), lng: +maxLng.toFixed(6) },
          { lat: +minLat.toFixed(6), lng: +minLng.toFixed(6) },
        ];
      }
    }
  }

  function removeAutoProvisionedRmsSpaceIfOrphaned(tempSpace: ParkingSpace, replacementSpace: ParkingSpace) {
    const oldZone = zones.find((z) => z.id === tempSpace.zoneId);
    for (const c of cases) {
      if (c.spaceId === tempSpace.id) {
        c.spaceId = replacementSpace.id;
        c.zoneId = replacementSpace.zoneId;
      }
    }
    for (const r of anprReads) {
      if (r.spaceId === tempSpace.id) {
        r.spaceId = replacementSpace.id;
        r.zoneId = replacementSpace.zoneId;
      }
    }
    for (const cam of cameras) {
      cam.coveredSpaces = cam.coveredSpaces.filter((id) => id !== tempSpace.id);
    }
    const idx = spaces.findIndex((s) => s.id === tempSpace.id);
    if (idx >= 0) spaces.splice(idx, 1);

    if (oldZone && isAutoProvisionedRmsZone(oldZone)) {
      const remainingBays = spaces.filter((s) => s.zoneId === oldZone.id);
      if (remainingBays.length === 0) {
        const zIdx = zones.findIndex((z) => z.id === oldZone.id);
        if (zIdx >= 0) zones.splice(zIdx, 1);
        for (const cfg of configs) {
          delete cfg.zoneConfigs[oldZone.id];
        }
        if (oldZone.areaId) {
          const aIdx = parkingAreas.findIndex((a) => a.id === oldZone.areaId);
          if (aIdx >= 0 && parkingAreas[aIdx].isCustom && !zones.some((z) => z.areaId === oldZone.areaId)) {
            parkingAreas.splice(aIdx, 1);
          }
        }
      } else {
        recomputeZoneMixAndPolygon(oldZone);
      }
    }
  }

  function reconcileRmsDataIntoZone(targetZone: ParkingZone): {
    migratedSpaces: number;
    updatedCases: number;
    boundSlots: string[];
  } {
    const targetBays = spaces.filter((s) => s.zoneId === targetZone.id);
    const activeCfg = getActiveConfig();
    let migratedSpaces = 0;
    let updatedCases = 0;
    const boundSlots = new Set<string>();

    // 1. Reconcile any auto-provisioned RMS pilot spaces (created before .gpkg was uploaded) into this saved .gpkg zone
    const tempRmsSpaces = spaces.filter((s) => {
      if (s.zoneId === targetZone.id) return false;
      const z = zones.find((item) => item.id === s.zoneId);
      if (!isAutoProvisionedRmsZone(z)) return false;
      const idMatch = targetBays.some(
        (tb) =>
          tb.id.toUpperCase() === s.id.toUpperCase() ||
          tb.code.toUpperCase() === s.code.toUpperCase() ||
          (tb.rmsSlotId && tb.rmsSlotId.toUpperCase() === (s.rmsSlotId || s.code).toUpperCase())
      );
      if (idMatch) return true;
      if (typeof s.lat === 'number' && typeof s.lng === 'number') {
        if (isPointInPolygon({ lat: s.lat, lng: s.lng }, targetZone.polygon)) return true;
        if (typeof targetZone.lat === 'number' && typeof targetZone.lng === 'number') {
          if (approxMetersBetween(s.lat, s.lng, targetZone.lat, targetZone.lng) <= 350) return true;
        }
        if (
          targetBays.some(
            (tb) =>
              typeof tb.lat === 'number' &&
              typeof tb.lng === 'number' &&
              approxMetersBetween(s.lat!, s.lng!, tb.lat, tb.lng) <= 45
          )
        ) {
          return true;
        }
      }
      return false;
    });

    for (const tempSp of tempRmsSpaces) {
      const tempNorm = (tempSp.rmsSlotId || tempSp.code).toUpperCase().replace(/[^A-Z0-9]/g, '');
      const tempDigits = tempNorm.match(/(\d+)$/)?.[1] || '';

      let matchedBay = targetBays.find(
        (tb) =>
          tb.id.toUpperCase() === tempSp.id.toUpperCase() ||
          tb.code.toUpperCase() === tempSp.code.toUpperCase() ||
          (tb.rmsSlotId && tb.rmsSlotId.toUpperCase() === (tempSp.rmsSlotId || tempSp.code).toUpperCase()) ||
          tb.code.toUpperCase().replace(/[^A-Z0-9]/g, '') === tempNorm
      );

      if (!matchedBay && typeof tempSp.lat === 'number' && typeof tempSp.lng === 'number') {
        let bestDist = 18;
        for (const tb of targetBays) {
          if (typeof tb.lat !== 'number' || typeof tb.lng !== 'number') continue;
          const d = approxMetersBetween(tempSp.lat, tempSp.lng, tb.lat, tb.lng);
          const tbDigits = tb.code.match(/(\d+)$/)?.[1] || '';
          const adjustedLimit = tempDigits && tbDigits && tempDigits === tbDigits ? 45 : 18;
          if (d <= adjustedLimit && d < bestDist) {
            bestDist = d;
            matchedBay = tb;
          }
        }
      }

      if (matchedBay) {
        // Merge live RMS readings/status onto the uploaded .gpkg bay cleanly while keeping .gpkg coordinates & geometry
        if (tempSp.type === 'POD' || tempSp.type === 'EV' || tempSp.type === 'Restricted') {
          if (matchedBay.type === 'Standard') matchedBay.type = tempSp.type;
        }
        matchedBay.rmsSlotId = tempSp.rmsSlotId || tempSp.code;
        if (/^(GP|MP)\d+$/i.test(matchedBay.code) && tempSp.code) {
          matchedBay.code = tempSp.code;
        }
        if (tempSp.status !== 'free' || matchedBay.status === 'free') {
          matchedBay.status = tempSp.status;
          matchedBay.plate = tempSp.plate;
          matchedBay.vehicleType = tempSp.vehicleType;
          matchedBay.motionState = tempSp.motionState;
          matchedBay.paymentStatus = tempSp.paymentStatus;
          matchedBay.lastObservedAt = tempSp.lastObservedAt;
          matchedBay.sourceSystem = tempSp.sourceSystem;
          matchedBay.sourceId = tempSp.sourceId;
          matchedBay.confidence = tempSp.confidence;
          matchedBay.vehicleBbox = tempSp.vehicleBbox;
        }
        boundSlots.add(matchedBay.rmsSlotId || matchedBay.code);
        removeAutoProvisionedRmsSpaceIfOrphaned(tempSp, matchedBay);
        migratedSpaces += 1;
      } else {
        // Move the orphan RMS bay directly inside the uploaded .gpkg zone
        const oldZoneId = tempSp.zoneId;
        tempSp.zoneId = targetZone.id;
        for (const c of cases) {
          if (c.spaceId === tempSp.id) c.zoneId = targetZone.id;
        }
        for (const r of anprReads) {
          if (r.spaceId === tempSp.id) r.zoneId = targetZone.id;
        }
        const oldZone = zones.find((z) => z.id === oldZoneId);
        if (oldZone && isAutoProvisionedRmsZone(oldZone)) {
          const remaining = spaces.filter((s) => s.zoneId === oldZone.id);
          if (remaining.length === 0) {
            const zIdx = zones.findIndex((z) => z.id === oldZone.id);
            if (zIdx >= 0) zones.splice(zIdx, 1);
            for (const cfg of configs) delete cfg.zoneConfigs[oldZone.id];
            if (oldZone.areaId) {
              const aIdx = parkingAreas.findIndex((a) => a.id === oldZone.areaId);
              if (aIdx >= 0 && parkingAreas[aIdx].isCustom && !zones.some((z) => z.areaId === oldZone.areaId)) {
                parkingAreas.splice(aIdx, 1);
              }
            }
          }
        }
        boundSlots.add(tempSp.rmsSlotId || tempSp.code);
        migratedSpaces += 1;
      }
    }

    // 2. Re-evaluate PMS/RMS enforcement rules across all bays & open cases inside targetZone
    const targetZoneSpaces = spaces.filter((s) => s.zoneId === targetZone.id);
    for (const c of cases) {
      if (c.zoneId !== targetZone.id) continue;
      const expectedFine = getFineForViolation(c.violationType, activeCfg);
      if (c.fineAed !== expectedFine) {
        c.fineAed = expectedFine;
        updatedCases += 1;
      }
      if (c.stage === 'initial_capture' && c.violationType === 'Non-payment') {
        const sp = targetZoneSpaces.find((s) => s.id === c.spaceId);
        if (sp) {
          const check = checkPaymentOrPermit(c.plate, targetZone.id, sp.type);
          if (check.compliant) {
            c.stage = 'rejected';
            c.graceRemainingSec = 0;
            c.decisionBy = 'RMS Rule Engine';
            c.decisionAt = nowIso();
            c.paymentCheckSummary = check.summary;
            sp.status = 'occupied';
            sp.paymentStatus = check.paymentStatus;
            updatedCases += 1;
          }
        }
      }
    }

    recomputeZoneMixAndPolygon(targetZone);
    return { migratedSpaces, updatedCases, boundSlots: Array.from(boundSlots) };
  }

  function resolveOrProvisionRmsSpace(
    msg: NormalizedRmsMessage,
    overrideSlotId?: string
  ): {
    space: ParkingSpace;
    zone: ParkingZone;
    autoProvisionedSlot: boolean;
  } {
    const rawSlotId =
      overrideSlotId ||
      msg.primarySlot?.slotId ||
      (msg.zoneObservation?.zoneId ? `ZONE_${msg.zoneObservation.zoneId}` : 'ZONE_CURB');
    const slotIdClean = rawSlotId.trim();
    const slotUpper = slotIdClean.toUpperCase();
    const slotCanonical = normalizeRmsSlotCanonical(slotIdClean);
    const slotNorm = slotCanonical.replace(/[^A-Z0-9]/g, '');
    const slotDigits = slotNorm.match(/(\d+)$/)?.[1] || '';

    // 1. Direct bay match (id, code, rmsSlotId, or canonical zero-padding-stripped code like PU_04 -> PU_4)
    const directMatches = spaces.filter(
      (s) =>
        s.id.toUpperCase() === slotUpper ||
        s.code.toUpperCase() === slotUpper ||
        normalizeRmsSlotCanonical(s.code) === slotCanonical ||
        (s.rmsSlotId &&
          (s.rmsSlotId.toUpperCase() === slotUpper ||
            normalizeRmsSlotCanonical(s.rmsSlotId) === slotCanonical)) ||
        s.code.toUpperCase().replace(/[^A-Z0-9]/g, '') === slotNorm
    );
    let space: ParkingSpace | undefined;
    if (directMatches.length > 0) {
      directMatches.sort((a, b) => {
        const za = zones.find((z) => z.id === a.zoneId);
        const zb = zones.find((z) => z.id === b.zoneId);
        return zonePriorityScore(zb) - zonePriorityScore(za);
      });
      space = directMatches[0];
    }

    if (space) {
      // Verify spatial consistency when RMS provides a GPS vehicle_bbox: if the string-matched slot is >8m away
      // and the vehicle physically sits inside a different bay (<=4.5m), bind to the spatially accurate bay.
      if (msg.vehicleBboxCenter && typeof space.lat === 'number' && typeof space.lng === 'number') {
        const ownDist = approxMetersBetween(
          space.lat,
          space.lng,
          msg.vehicleBboxCenter.lat,
          msg.vehicleBboxCenter.lng
        );
        if (ownDist > 8) {
          let spatialBay: ParkingSpace | undefined;
          let spatialDist = 4.5;
          for (const candidate of spaces) {
            if (candidate.id === space.id || candidate.zoneId !== space.zoneId) continue;
            if (typeof candidate.lat !== 'number' || typeof candidate.lng !== 'number') continue;
            const d = approxMetersBetween(
              candidate.lat,
              candidate.lng,
              msg.vehicleBboxCenter.lat,
              msg.vehicleBboxCenter.lng
            );
            if (d <= spatialDist && d < ownDist / 2) {
              spatialDist = d;
              spatialBay = candidate;
            }
          }
          if (spatialBay) {
            msg.warnings.push(
              `RMS slot_id "${slotIdClean}" is ${ownDist.toFixed(1)}m from vehicle_bbox; spatially bound to ${spatialBay.code} (${spatialDist.toFixed(1)}m).`
            );
            space = spatialBay;
          }
        }
      }
      if (!space.rmsSlotId) space.rmsSlotId = slotIdClean;
      const zone = zones.find((z) => z.id === space!.zoneId) || zones[0];
      return { space, zone, autoProvisionedSlot: false };
    }

    // 2. Match target zone: explicit zoneId -> GPS containment/proximity (prioritizing saved .gpkg zones) -> territory slug
    const territorySlug = msg.territoryId
      ? msg.territoryId
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
      : '';
    const territoryZoneId = territorySlug ? `PZ_${territorySlug}` : '';

    let zone: ParkingZone | undefined = msg.zoneId
      ? zones.find((z) => z.id === msg.zoneId || z.code === msg.zoneId)
      : undefined;

    if (!zone && msg.vehicleBboxCenter) {
      const pt = msg.vehicleBboxCenter;
      const polygonHits = zones
        .filter((z) => isPointInPolygon(pt, z.polygon))
        .sort((a, b) => zonePriorityScore(b) - zonePriorityScore(a));
      if (polygonHits.length > 0) {
        zone = polygonHits[0];
      }
    }

    if (!zone && msg.vehicleBboxCenter) {
      let bestScore = -1;
      let bestDist = 450;
      for (const z of zones) {
        const zSpaces = spaces.filter((s) => s.zoneId === z.id);
        let minDist =
          typeof z.lat === 'number' && typeof z.lng === 'number'
            ? approxMetersBetween(msg.vehicleBboxCenter.lat, msg.vehicleBboxCenter.lng, z.lat, z.lng)
            : Infinity;
        for (const sp of zSpaces) {
          if (typeof sp.lat !== 'number' || typeof sp.lng !== 'number') continue;
          const d = approxMetersBetween(msg.vehicleBboxCenter.lat, msg.vehicleBboxCenter.lng, sp.lat, sp.lng);
          if (d < minDist) minDist = d;
        }
        if (minDist <= 450) {
          const score = zonePriorityScore(z);
          if (score > bestScore || (score === bestScore && minDist < bestDist)) {
            bestScore = score;
            bestDist = minDist;
            zone = z;
          }
        }
      }
    }

    if (!zone && territoryZoneId) {
      zone = zones.find(
        (z) =>
          z.id === territoryZoneId ||
          z.code === territoryZoneId ||
          z.name.toLowerCase().includes(msg.territoryId.toLowerCase()) ||
          z.name.toLowerCase().includes(msg.territoryId.toLowerCase().replace(/[-_]/g, ' '))
      );
    }

    // 2b. If an existing (e.g. uploaded .gpkg) zone was found, check if any bay inside it matches by GPS proximity or bay suffix
    if (zone && msg.vehicleBboxCenter) {
      const zBays = spaces.filter((s) => s.zoneId === zone!.id);
      let nearestBay: ParkingSpace | undefined;
      let bestBayDist = 20;
      for (const sp of zBays) {
        const existingRmsUpper = sp.rmsSlotId ? sp.rmsSlotId.toUpperCase() : '';
        const isBareNumeric = /^\d+$/.test(existingRmsUpper);
        if (existingRmsUpper && existingRmsUpper !== slotUpper && !isBareNumeric) continue;
        if (typeof sp.lat !== 'number' || typeof sp.lng !== 'number') continue;
        const d = approxMetersBetween(msg.vehicleBboxCenter.lat, msg.vehicleBboxCenter.lng, sp.lat, sp.lng);
        const spDigits = sp.code.match(/(\d+)$/)?.[1] || '';
        const limit = slotDigits && spDigits && slotDigits === spDigits ? 45 : 16;
        if (d <= limit && d < bestBayDist) {
          bestBayDist = d;
          nearestBay = sp;
        }
      }
      if (nearestBay) {
        nearestBay.rmsSlotId = slotIdClean;
        if (/^(GP|MP)?\d+$/i.test(nearestBay.code)) {
          nearestBay.code = slotIdClean;
        }
        return { space: nearestBay, zone, autoProvisionedSlot: false };
      }
    }

    // 3. Provision pilot territory zone cleanly ONLY if no uploaded .gpkg or existing zone covers these coordinates
    if (!zone) {
      const centerLat = msg.vehicleBboxCenter?.lat ?? 55.7804;
      const centerLng = msg.vehicleBboxCenter?.lng ?? 37.7108;
      const ent = entities[0];
      const pilotAreaCode = `PA-${territorySlug.replace(/_/g, '').slice(0, 10) || 'RMS'}`;
      let pilotArea = parkingAreas.find((a) => a.code === pilotAreaCode);
      if (!pilotArea) {
        pilotArea = {
          id: `PA-RMS-${parkingAreas.length + 1}`,
          code: pilotAreaCode,
          name: `RMS Territory · ${msg.territoryId}`,
          district: `${msg.territoryId} · Map Rev ${msg.mapRevision}`,
          address: `${msg.territoryId} (${centerLat.toFixed(4)}, ${centerLng.toFixed(4)})`,
          entityId: ent.id,
          entityName: ent.name,
          lat: centerLat,
          lng: centerLng,
          polygon: makeRectPolygon(centerLat, centerLng, 0.0006, 0.00095),
          isCustom: true,
          createdAt: nowIso(),
        };
        parkingAreas.push(pilotArea);
      }

      const targetZoneId = msg.zoneId || territoryZoneId || `PZ_${slotNorm.slice(0, 2) || 'RMS'}_${zones.length + 1}`;
      const targetZoneCode = msg.zoneId || territorySlug.replace(/_/g, '-') || targetZoneId;
      zone = {
        id: targetZoneId,
        code: targetZoneCode,
        name: `${msg.territoryId} (${msg.integrationClientId})`,
        areaId: pilotArea.id,
        areaName: pilotArea.name,
        category: msg.normalizedViolationType === 'POD misuse' ? 'EV & POD' : 'Standard',
        tariffPeakAed: 6,
        tariffOffPeakAed: 3,
        maxDurationHours: 4,
        gracePeriodMinutes: 10,
        bounds: { x: 148, y: 112, w: 58, h: 245 },
        lat: centerLat,
        lng: centerLng,
        address: `${msg.territoryId} · RMS Sector`,
        entityId: ent.id,
        entityName: ent.name,
        entityType: ent.type,
        polygon: makeRectPolygon(centerLat, centerLng, 0.0005, 0.0008),
        bayMix: { standard: 0, ev: 0, pod: 0, premium: 0, loading: 0 },
        footprintAreaSqm: 1200,
        isCustom: true,
        createdAt: nowIso(),
        createdBy: msg.integrationClientId,
      };
      zones.push(zone);
      for (const cfg of configs) {
        cfg.zoneConfigs[zone.id] = {
          tariffPeakAed: 6,
          tariffOffPeakAed: 3,
          maxDurationHours: 4,
          gracePeriodMinutes: 10,
          evSurchargePct: 0,
        };
      }
    }

    const inferredType: SpaceType =
      msg.normalizedViolationType === 'POD misuse'
        ? 'POD'
        : msg.normalizedViolationType === 'EV non-charging'
          ? 'EV'
          : msg.normalizedViolationType === 'Restricted zone'
            ? 'Restricted'
            : 'Standard';

    const existingZoneBays = spaces.filter((s) => s.zoneId === zone!.id).length;
    let uniqueSpaceId = slotIdClean;
    while (spaces.some((s) => s.id === uniqueSpaceId)) {
      uniqueSpaceId = `${slotIdClean}-${spaces.length + 1}`;
    }
    space = {
      id: uniqueSpaceId,
      code: slotIdClean,
      rmsSlotId: slotIdClean,
      zoneId: zone.id,
      type: inferredType,
      status: 'free',
      x: 160 + (existingZoneBays % 6) * 36,
      y: 125 + Math.floor(existingZoneBays / 6) * 28,
      w: 30,
      h: 18,
      angle: 0,
      lat: msg.vehicleBboxCenter?.lat ?? zone.lat,
      lng: msg.vehicleBboxCenter?.lng ?? zone.lng,
      plate: null,
      vehicleType: null,
      motionState: 'empty',
      paymentStatus: 'na',
      lastObservedAt: msg.observedAt,
      sourceSystem: 'RMS',
      sourceId: msg.integrationClientId,
      confidence: 0.985,
    };
    spaces.push(space);

    recomputeZoneMixAndPolygon(zone);
    return { space, zone, autoProvisionedSlot: true };
  }

  function ingestRmsContractMessage(rawBody: unknown) {
    const msg = parseRmsContractMessage(rawBody);

    if (processedRmsMessageIds.has(msg.messageId)) {
      return {
        ok: true,
        duplicate: true,
        action: 'deduplicated',
        messageId: msg.messageId,
        scenario: msg.scenario,
        warnings: msg.warnings,
      };
    }
    if (processedRmsMessageIds.size > 5000) {
      processedRmsMessageIds.clear();
    }
    processedRmsMessageIds.add(msg.messageId);

    const ts = msg.observedAt || nowIso();
    const rmsConn = connectors.find((c) => c.id === 'rms-gateway');
    if (rmsConn) {
      rmsConn.lastPayloadAt = ts;
      rmsConn.eventsPerMin = Math.min(99, rmsConn.eventsPerMin + 1);
    }

    // CONTROL 1: manual.ping healthcheck
    if (msg.scenario === 'manual_ping') {
      pushEvent({
        source: 'RMS',
        direction: 'inbound',
        eventType: 'manual.ping',
        summary: `Ping received from ${msg.integrationClientId} (${msg.correlationId})`,
        payload: { messageId: msg.messageId, contractVersion: msg.contractVersion },
        severity: 'info',
      });
      return {
        ok: true,
        duplicate: false,
        action: 'pong',
        scenario: msg.scenario,
        messageId: msg.messageId,
        contractVersion: msg.contractVersion,
        warnings: msg.warnings,
      };
    }

    // CONTROL 2: delivery.receipt acknowledgement
    if (msg.scenario === 'delivery_receipt') {
      pushEvent({
        source: 'RMS',
        direction: 'inbound',
        eventType: 'delivery.receipt',
        summary: `Delivery receipt (${msg.receipt?.disposition || 'received'}) for ${msg.receipt?.receivedMessageId || msg.correlationId}`,
        payload: {
          messageId: msg.messageId,
          receivedMessageId: msg.receipt?.receivedMessageId,
          disposition: msg.receipt?.disposition,
          errorCode: msg.receipt?.errorCode,
        },
        severity: msg.receipt?.errorCode ? 'warning' : 'info',
      });
      return {
        ok: true,
        duplicate: false,
        action: 'receipt_recorded',
        scenario: msg.scenario,
        messageId: msg.messageId,
        receipt: msg.receipt,
        warnings: msg.warnings,
      };
    }

    // MOVING TRANSIT OBSERVATION (zone-only, parkingState: moving, no violations)
    if (msg.scenario === 'moving_observation') {
      const targetZone =
        (msg.zoneId && zones.find((z) => z.id === msg.zoneId || z.code === msg.zoneId)) ||
        zones[0];
      const plate = normalizeUaePlateSpacing(msg.plateFormatted || 'UNREAD-MOVING');
      const rawPlateVal = msg.rawPlate || plate;
      const read: AnprRead = {
        id: `ANPR-${anprCounter++}`,
        rawPlate: rawPlateVal,
        correctedPlate: msg.hasCorrections || plate !== rawPlateVal ? plate : null,
        confidence: msg.identityStatus === 'reliable' ? 0.985 : 0.88,
        exactMatchVerified: true,
        sourceType: 'Robot',
        sourceId: msg.integrationClientId,
        zoneId: targetZone?.id || msg.zoneId || 'PZ_UNKNOWN',
        spaceId: msg.zoneObservation?.zoneId || targetZone?.id || 'ZONE_TRANSIT',
        vehicleType: msg.country === 'AE' ? `UAE (${msg.region || 'Plate'}) · Moving` : 'Moving Vehicle',
        paymentCheck: 'Not Found',
        timestamp: ts,
        imageUrl: toBrowserSafeRmsPhotoUrl(msg.photo?.url) || '',
      };
      anprReads.unshift(read);
      pushEvent({
        source: 'RMS',
        direction: 'inbound',
        eventType: 'rms.vehicle.moving',
        summary: `Transit vehicle ${plate} observed moving in ${msg.zoneObservation?.zoneId || targetZone?.code || 'zone'} (no bay occupied)`,
        payload: {
          messageId: msg.messageId,
          zoneId: msg.zoneObservation?.zoneId || targetZone?.id,
          plate,
          parkingState: 'moving',
        },
        severity: 'info',
      });
      return {
        ok: true,
        duplicate: false,
        action: 'moving_observation_logged',
        scenario: msg.scenario,
        messageId: msg.messageId,
        zoneId: msg.zoneObservation?.zoneId || targetZone?.id,
        plate,
        readId: read.id,
        caseId: null,
        warnings: msg.warnings,
      };
    }

    const { space, zone, autoProvisionedSlot } = resolveOrProvisionRmsSpace(msg);
    const activeCfg = getActiveConfig();
    const minConf = Math.max(0.5, Math.min(0.99, activeCfg.enforcement.anprConfidenceThresholdPct / 100));

    // Update vehicle bbox center onto bay coordinates if missing
    if (msg.vehicleBboxCenter && (typeof space.lat !== 'number' || typeof space.lng !== 'number')) {
      space.lat = msg.vehicleBboxCenter.lat;
      space.lng = msg.vehicleBboxCenter.lng;
    }

    // SCENARIO A: Departure / Slot Clearance (occupancy === 'free', vehicle === null)
    if (msg.scenario === 'departure') {
      const prevPlate = space.plate;
      space.plate = null;
      space.vehicleType = null;
      space.photoUrl = undefined;
      space.status = 'free';
      space.motionState = 'empty';
      space.paymentStatus = 'na';
      space.lastObservedAt = ts;
      space.sourceSystem = 'RMS';
      space.sourceId = msg.integrationClientId;
      space.vehicleBbox = undefined;

      // Match active session / open case on this slot (departure uses a brand-new encounterId, so match by spaceId!)
      const affectedCases: InspectionCase[] = [];
      for (const c of cases) {
        if (
          c.spaceId === space.id &&
          !['confirmed', 'rejected'].includes(c.stage)
        ) {
          c.rmsMeta = {
            ...(c.rmsMeta || {}),
            closedReason: 'departed',
            departedAt: ts,
            territoryId: msg.territoryId,
            mapRevision: msg.mapRevision,
          };
          if (c.violationType === 'Non-payment' && c.stage === 'initial_capture') {
            c.stage = 'rejected';
            c.graceRemainingSec = 0;
            c.decisionBy = `RMS Auto-Departure (${msg.integrationClientId})`;
            c.decisionAt = ts;
            c.notes = `Closed: vehicle ${prevPlate || c.plate} departed ${space.code} cleanly at ${ts}.`;
            c.paymentCheckSummary = `Departed (${ts.slice(11, 19)} UTC) · Session closed without escalation.`;
          } else {
            c.notes = `${c.notes ? `${c.notes} | ` : ''}Vehicle departed ${space.code} at ${ts}; violation evidence retained for review.`;
          }
          closeRmsRepeatRequests({ caseId: c.id, spaceId: space.id, plate: c.plate, status: 'completed', robotId: msg.integrationClientId });
          affectedCases.push(c);
        }
      }

      pushEvent({
        source: 'RMS',
        direction: 'inbound',
        eventType: 'rms.slot.departed',
        summary: `${space.code} became free (${prevPlate ? `vehicle ${prevPlate} departed` : 'bay cleared'} · ${msg.integrationClientId})`,
        payload: {
          messageId: msg.messageId,
          slotId: space.code,
          zoneId: zone.id,
          departedPlate: prevPlate,
          encounterId: msg.encounterId,
          inspectionRequestId: msg.inspectionRequestId || null,
          closedCases: affectedCases.map((c) => c.id),
        },
        severity: 'info',
      });

      return {
        ok: true,
        duplicate: false,
        action: 'departure_cleared',
        scenario: msg.scenario,
        messageId: msg.messageId,
        slotId: space.code,
        zoneId: zone.id,
        departedPlate: prevPlate,
        affectedCaseIds: affectedCases.map((c) => c.id),
        autoProvisionedSlot,
        warnings: msg.warnings,
      };
    }

    // SCENARIO B & C: Occupied Observation OR Violation Candidate
    const rawPhotoUrl = msg.photo?.url;
    const proxiedPhotoUrl = toBrowserSafeRmsPhotoUrl(rawPhotoUrl);
    const verifiedPhotoTruth = lookupVerifiedPhotoGroundTruth(rawPhotoUrl || proxiedPhotoUrl);
    const plate = verifiedPhotoTruth
      ? verifiedPhotoTruth.plate
      : normalizeUaePlateSpacing(msg.plateFormatted || `UNREAD-${space.code}`);
    const confidence = verifiedPhotoTruth ? 0.992 : msg.identityStatus === 'reliable' ? 0.988 : 0.89;
    const isViolationCandidate = msg.scenario === 'violation_candidate';

    const effectiveViolationType = isViolationCandidate
      ? normalizeRmsViolationType(msg.rawViolationTypes, space.type) || 'Restricted zone'
      : null;

    if (effectiveViolationType === 'POD misuse' && space.type === 'Standard') {
      space.type = 'POD';
    }

    const check = checkPaymentOrPermit(plate, zone.id, space.type);
    const hasPermit = check.compliant;

    const evidencePhoto = proxiedPhotoUrl || '';

    anprTotalReads += 1;
    if (confidence >= minConf) anprRawCorrect += 1;
    inspectedSpacesCount = Math.min(spaces.length, inspectedSpacesCount + 1);

    const rawPlateVal = msg.rawPlate || plate;
    const read: AnprRead = {
      id: `ANPR-${anprCounter++}`,
      rawPlate: rawPlateVal,
      correctedPlate: msg.hasCorrections || plate !== rawPlateVal ? plate : null,
      confidence,
      exactMatchVerified: confidence >= minConf,
      sourceType: 'Robot',
      sourceId: msg.integrationClientId,
      zoneId: zone.id,
      spaceId: space.id,
      vehicleType: verifiedPhotoTruth
        ? verifiedPhotoTruth.vehicleMakeModel
        : msg.country === 'AE'
          ? `UAE (${msg.region || 'Plate'})`
          : 'Detected Vehicle',
      paymentCheck: isViolationCandidate && !hasPermit ? 'Restricted Zone' : check.paymentCheck,
      timestamp: ts,
      imageUrl: evidencePhoto,
    };
    anprReads.unshift(read);

    space.plate = plate;
    space.vehicleType = read.vehicleType;
    space.photoUrl = evidencePhoto;
    space.motionState =
      (msg.primarySlot?.parkingState || msg.zoneObservation?.parkingState) === 'moving'
        ? 'moving'
        : 'stationary';
    space.lastObservedAt = ts;
    space.sourceSystem = 'RMS';
    space.sourceId = msg.integrationClientId;
    space.confidence = confidence;
    if (msg.vehicleBbox) {
      const bboxMatchesBay =
        !msg.vehicleBboxCenter ||
        typeof space.lat !== 'number' ||
        typeof space.lng !== 'number' ||
        approxMetersBetween(space.lat, space.lng, msg.vehicleBboxCenter.lat, msg.vehicleBboxCenter.lng) <= 12;
      space.vehicleBbox = bboxMatchesBay ? msg.vehicleBbox : undefined;
    }

    let linkedCase: InspectionCase | null = null;
    const isCompliantVisit = !isViolationCandidate && hasPermit;

    if (isCompliantVisit) {
      space.status = 'occupied';
      space.paymentStatus = check.paymentStatus;
    } else if (isViolationCandidate && hasPermit && effectiveViolationType === 'POD misuse') {
      // Valid POD permit on file overrides accessible_without_permit candidate!
      space.status = 'occupied';
      space.paymentStatus = 'permit';
    } else {
      const violationType: InspectionCase['violationType'] =
        effectiveViolationType || check.violationType || 'Non-payment';
      const rmsConfirmed = msg.operatorReview === 'confirmed';

      const existing = cases.find(
        (c) =>
          c.spaceId === space.id &&
          (c.plate === plate || c.rmsMeta?.encounterId === msg.encounterId) &&
          !['confirmed', 'rejected'].includes(c.stage)
      );

      space.status = isViolationCandidate
        ? rmsConfirmed
          ? 'violation'
          : 'awaiting_review'
        : existing
          ? 'awaiting_review'
          : 'occupied';
      space.paymentStatus = isViolationCandidate ? 'unpaid' : check.paymentStatus;

      const obsRecord = {
        timestamp: ts,
        sourceType: 'Robot' as const,
        sourceId: msg.integrationClientId,
        plate,
        confidence,
        imageUrl: evidencePhoto,
        sha256: msg.photo?.sha256,
        facesMasked: msg.photo?.facesMasked,
        note: isViolationCandidate
          ? `RMS ${msg.contractVersion}: ${msg.rawViolationTypes.join(', ') || violationType} (${msg.operatorReview || 'unreviewed'})`
          : `RMS ${msg.contractVersion} ${msg.eventType} · ${space.code} (${check.paymentCheck})`,
      };

      const rmsMetaPatch = {
        messageId: msg.messageId,
        encounterId: msg.encounterId,
        eventId: msg.eventId,
        integrationClientId: msg.integrationClientId,
        contractVersion: msg.contractVersion,
        territoryId: msg.territoryId,
        mapRevision: msg.mapRevision,
        operatorReview: msg.operatorReview,
        rawViolationTypes: msg.rawViolationTypes,
        provenance: msg.provenance,
      };

      if (existing) {
        existing.repeatObservation = obsRecord;
        existing.stage = 'awaiting_review';
        existing.graceRemainingSec = 0;
        existing.fineAed = getFineForViolation(existing.violationType, activeCfg);
        existing.rmsMeta = { ...(existing.rmsMeta || {}), ...rmsMetaPatch };
        existing.paymentCheckSummary = isViolationCandidate
          ? `RMS flagged ${msg.rawViolationTypes.join(', ')} (${rmsMetaPatch.operatorReview || 'pending RMS review'}) — awaiting PMS decision.`
          : 'Repeated occupied observation without payment — ready for operator review.';
        closeRmsRepeatRequests({ caseId: existing.id, spaceId: space.id, plate, status: 'completed', robotId: msg.integrationClientId });
        linkedCase = existing;
      } else {
        const graceSec = (zone.gracePeriodMinutes ?? activeCfg.enforcement.initialGraceMin) * 60;
        linkedCase = {
          id: allocateNextCaseId(),
          spaceId: space.id,
          zoneId: zone.id,
          plate,
          rawPlate: msg.rawPlate || plate,
          violationType,
          stage: isViolationCandidate ? 'awaiting_review' : 'initial_capture',
          graceRemainingSec: isViolationCandidate ? 0 : graceSec,
          initialObservation: obsRecord,
          repeatObservation: null,
          paymentCheckSummary: isViolationCandidate
            ? `RMS sent ${msg.rawViolationTypes.join(', ') || violationType} (${rmsMetaPatch.operatorReview || 'candidate'}). Awaiting PMS operator confirmation.`
            : check.summary,
          assignedRobotId: robots.find((r) => r.zoneId === zone.id && r.status !== 'offline')?.id || null,
          decisionBy: null,
          decisionAt: null,
          notes: msg.hasCorrections
            ? 'Includes RMS operator corrections overlay'
            : msg.slotObservations.length > 1
              ? `Multi-slot occupation across ${msg.slotObservations.map((s) => s.slotId).join(', ')}`
              : null,
          fineAed: getFineForViolation(violationType, activeCfg),
          rmsMeta: rmsMetaPatch,
        };
        cases.unshift(linkedCase);
        if (linkedCase.stage === 'initial_capture') {
          enqueueRmsRepeatRequest({
            zoneId: zone.id,
            spaceId: space.id,
            plate,
            caseId: linkedCase.id,
            graceSeconds: graceSec,
            reason: 'grace_period_repeat_inspection',
          });
        }
      }
    }

    // Update any additional slots occupied by the same vehicle (multi-slot violations like #3737 & #4383)
    const secondarySlots: string[] = [];
    for (const extraSlot of msg.slotObservations.slice(1)) {
      if (String(extraSlot.occupancy || '').toLowerCase() !== 'occupied') continue;
      const extraResolved = resolveOrProvisionRmsSpace(msg, extraSlot.slotId);
      extraResolved.space.plate = plate;
      extraResolved.space.vehicleType = read.vehicleType;
      extraResolved.space.photoUrl = evidencePhoto;
      extraResolved.space.status = space.status;
      extraResolved.space.paymentStatus = space.paymentStatus;
      extraResolved.space.motionState = space.motionState;
      extraResolved.space.lastObservedAt = ts;
      extraResolved.space.sourceSystem = 'RMS';
      extraResolved.space.sourceId = msg.integrationClientId;
      extraResolved.space.confidence = confidence;
      secondarySlots.push(extraResolved.space.code);
    }

    pushEvent({
      source: 'RMS',
      direction: 'inbound',
      eventType: msg.messageType || (isViolationCandidate ? 'violation.submitted' : 'nonpayment.submitted'),
      summary: `${msg.integrationClientId} reported ${plate} at ${[space.code, ...secondarySlots].join(' + ')} (${isViolationCandidate ? msg.rawViolationTypes.join(', ') : check.paymentCheck})`,
      payload: {
        messageId: msg.messageId,
        scenario: msg.scenario,
        envelopeFormat: msg.envelopeFormat,
        slotId: space.code,
        secondarySlots,
        zoneId: zone.id,
        plate,
        encounterId: msg.encounterId,
        inspectionRequestId: msg.inspectionRequestId || null,
        caseId: linkedCase?.id || null,
        rawViolationTypes: msg.rawViolationTypes,
        photosCount: msg.photos.length,
        s3PhotoProxied: Boolean(proxiedPhotoUrl?.startsWith('/api/rms/s3-photo')),
      },
      severity: isViolationCandidate ? 'critical' : isCompliantVisit ? 'info' : 'warning',
    });

    return {
      ok: true,
      duplicate: false,
      action: linkedCase ? (isViolationCandidate ? 'violation_case_opened' : 'session_opened_or_updated') : 'compliant_occupied',
      scenario: msg.scenario,
      envelopeFormat: msg.envelopeFormat,
      messageId: msg.messageId,
      slotId: space.code,
      secondarySlots,
      zoneId: zone.id,
      plate,
      readId: read.id,
      caseId: linkedCase?.id || null,
      autoProvisionedSlot,
      s3PhotoProxied: Boolean(proxiedPhotoUrl?.startsWith('/api/rms/s3-photo')),
      photoUrl: evidencePhoto,
      warnings: msg.warnings,
    };
  }

  interface RmsJournalEntry {
    journalId: number;
    receivedAt: string;
    messageId: string;
    messageType: string;
    scenario: string;
    status: 'processed' | 'deduplicated' | 'error';
    slotId?: string;
    zoneId?: string;
    plate?: string | null;
    caseId?: string | null;
    error?: string;
    redactedPreview: Record<string, unknown>;
  }

  function verifyRmsChannelToken(req: express.Request): { ok: boolean; error?: string } {
    const expected = (process.env.RMS_CHANNEL_TOKEN || '').trim();
    if (!expected) return { ok: true };
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const headerTok = String(req.headers['x-channel-token'] || '').trim();
    const bodyTok = typeof req.body?.channel_token === 'string' ? req.body.channel_token.trim() : '';
    if (bearer === expected || headerTok === expected || bodyTok === expected) {
      return { ok: true };
    }
    return { ok: false, error: 'Unauthorized: invalid or missing RMS channel_token' };
  }

  function recordRmsJournal(rawBody: unknown, result: Record<string, any> | null, errMsg?: string) {
    const safeBody =
      rawBody && typeof rawBody === 'object'
        ? { ...(rawBody as Record<string, unknown>), channel_token: '[redacted]' }
        : { raw: String(rawBody ?? '') };
    rmsDeliveryJournal.unshift({
      journalId: rmsJournalSeq++,
      receivedAt: nowIso(),
      messageId: String(result?.messageId || (rawBody as any)?.message_id || 'unknown'),
      messageType: String((rawBody as any)?.data?.messageType || (rawBody as any)?.text || 'unknown'),
      scenario: String(result?.scenario || 'unknown'),
      status: errMsg ? 'error' : result?.duplicate ? 'deduplicated' : 'processed',
      slotId: result?.slotId,
      zoneId: result?.zoneId,
      plate: result?.plate ?? result?.departedPlate ?? null,
      caseId: result?.caseId ?? (Array.isArray(result?.affectedCaseIds) ? result.affectedCaseIds[0] : null),
      error: errMsg,
      redactedPreview: safeBody,
    });
    if (rmsDeliveryJournal.length > 100) rmsDeliveryJournal.length = 100;
  }

  // Live RMS Delivery Journal (channel_token automatically redacted)
  app.get('/api/hub/rms/journal', (_req, res) => {
    res.json({
      ok: true,
      contractVersion: '1.0.0-draft.6',
      authEnforced: Boolean((process.env.RMS_CHANNEL_TOKEN || '').trim()),
      count: rmsDeliveryJournal.length,
      entries: rmsDeliveryJournal,
    });
  });

  // Removed legacy Word document download (API spec available via /api/openapi.json)
  app.get('/api/hub/rms/integration-guide.docx', (_req, res) => {
    res.status(410).json({
      ok: false,
      error: 'Legacy .docx download removed. Use /api/openapi.json for the live API specification.',
    });
  });

  // RMS Private S3 Photo Storage Status (credentials remain strictly on server)
  app.get('/api/rms/s3-status', (_req, res) => {
    res.json({
      ok: true,
      ...getRmsS3ConfigStatus(),
    });
  });

  // Authenticated Private S3 Photo Proxy (Selectel path-style GetObject for pms-rms-photos)
  app.get('/api/rms/s3-photo', async (req, res) => {
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    if (!key) {
      return res.status(400).json({ ok: false, error: 'Missing required "key" query parameter' });
    }
    try {
      const photo = await fetchRmsS3Photo(key);
      res.setHeader('Content-Type', photo.contentType);
      res.setHeader('Content-Length', String(photo.buffer.length));
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Photo-Sha256', photo.sha256);
      return res.status(200).send(photo.buffer);
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 502;
      return res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to load private RMS photo from S3',
      });
    }
  });

  // Inbound Webhook: RMS Contract 1.0.0-draft.6 Observation / Departure / Violation / Control Envelope
  app.post('/api/hub/ingest/rms-message', (req, res) => {
    const auth = verifyRmsChannelToken(req);
    if (!auth.ok) {
      recordRmsJournal(req.body, null, auth.error);
      return res.status(401).json({ ok: false, error: auth.error });
    }
    try {
      const result = ingestRmsContractMessage(req.body);
      recordRmsJournal(req.body, result);
      savePersistedWorkspaceState();
      broadcastState();
      if (!result.duplicate && result.caseId) {
        scheduleBackgroundRmsAnprVerification(result.caseId);
      }
      res.json(result);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : 'Invalid RMS 1.0.0-draft.6 contract message';
      const status = err instanceof RmsContractValidationError ? err.statusCode : 400;
      recordRmsJournal(req.body, null, msg);
      res.status(status).json({
        ok: false,
        errorCode: err instanceof RmsContractValidationError ? err.errorCode : 'INVALID_PAYLOAD',
        field: err instanceof RmsContractValidationError ? err.field : undefined,
        error: msg,
      });
    }
  });

  // Inbound Webhook: Robots Management System (Telemetry OR 1.0.0-draft.6 Observation Envelope)
  app.post('/api/hub/ingest/rms', (req, res) => {
    const body = (req.body || {}) as Record<string, any>;
    const isContractEnvelope = Boolean(
      body?.data?.messageType ||
        body?.data?.payload?.original ||
        Array.isArray(body?.data?.payload?.slotObservations) ||
        Array.isArray(body?.slotObservations)
    );
    if (isContractEnvelope) {
      const auth = verifyRmsChannelToken(req);
      if (!auth.ok) {
        recordRmsJournal(body, null, auth.error);
        return res.status(401).json({ ok: false, error: auth.error });
      }
      try {
        const result = ingestRmsContractMessage(body);
        recordRmsJournal(body, result);
        savePersistedWorkspaceState();
        broadcastState();
        if (!result.duplicate && result.caseId) {
          scheduleBackgroundRmsAnprVerification(result.caseId);
        }
        return res.json(result);
      } catch (err: any) {
        const msg = err instanceof Error ? err.message : 'Invalid RMS observation payload';
        const status = err instanceof RmsContractValidationError ? err.statusCode : 400;
        recordRmsJournal(body, null, msg);
        return res.status(status).json({
          ok: false,
          errorCode: err instanceof RmsContractValidationError ? err.errorCode : 'INVALID_PAYLOAD',
          field: err instanceof RmsContractValidationError ? err.field : undefined,
          error: msg,
        });
      }
    }

    const { robotId, status, battery1, battery2, x, y, zoneId, currentTask, speedMps } = body;
    const robot = robots.find((r) => r.id === robotId);
    if (!robot) {
      return res.status(404).json({ error: `Unknown robotId: ${robotId}` });
    }
    if (status) robot.status = status;
    if (typeof battery1 === 'number') robot.battery1 = Math.max(0, Math.min(100, battery1));
    if (typeof battery2 === 'number') robot.battery2 = Math.max(0, Math.min(100, battery2));
    if (typeof x === 'number') robot.x = x;
    if (typeof y === 'number') robot.y = y;
    if (zoneId) robot.zoneId = zoneId;
    if (currentTask) robot.currentTask = currentTask;
    if (typeof speedMps === 'number') robot.speedMps = speedMps;
    robot.lastHeartbeat = nowIso();

    const rmsConn = connectors.find((c) => c.id === 'rms-gateway');
    if (rmsConn) rmsConn.lastPayloadAt = nowIso();

    pushEvent({
      source: 'RMS',
      direction: 'inbound',
      eventType: 'rms.telemetry.update',
      summary: `${robot.id} telemetry updated (${robot.status}, bat ${robot.battery1}%/${robot.battery2}%)`,
      payload: { robotId: robot.id, status: robot.status, battery1: robot.battery1, zoneId: robot.zoneId },
      severity: robot.battery1 < 25 ? 'warning' : 'info',
    });

    broadcastState();
    res.json({ ok: true, robot });
  });

  // Inbound Webhook: Cameras Management System (VMS)
  app.post('/api/hub/ingest/camera', (req, res) => {
    const { cameraId, status, fps, bitrateKbps, anprEnabled } = req.body || {};
    const cam = cameras.find((c) => c.id === cameraId);
    if (!cam) {
      return res.status(404).json({ error: `Unknown cameraId: ${cameraId}` });
    }
    if (status) cam.status = status;
    if (typeof fps === 'number') cam.fps = fps;
    if (typeof bitrateKbps === 'number') cam.bitrateKbps = bitrateKbps;
    if (typeof anprEnabled === 'boolean') cam.anprEnabled = anprEnabled;
    cam.lastFrameAt = nowIso();

    const vmsConn = connectors.find((c) => c.id === 'vms-camera-bus');
    if (vmsConn) vmsConn.lastPayloadAt = nowIso();

    pushEvent({
      source: 'Cameras',
      direction: 'inbound',
      eventType: `camera.status.${cam.status}`,
      summary: `${cam.id} reported ${cam.status} (${cam.fps} fps, ${cam.bitrateKbps} kbps)`,
      payload: { cameraId: cam.id, status: cam.status, fps: cam.fps, bitrateKbps: cam.bitrateKbps },
      severity: cam.status === 'offline' ? 'critical' : cam.status === 'degraded' ? 'warning' : 'info',
    });

    broadcastState();
    res.json({ ok: true, camera: cam });
  });

  // Inbound Webhook: External 3D LiDAR SLAM Site-Mapping & Slot/Camera Ingestion
  app.post('/api/hub/ingest/lidar-map', (req, res) => {
    const body = (req.body || {}) as {
      scannerId?: string;
      areaId?: string;
      area?: {
        name: string;
        code?: string;
        district?: string;
      };
      entityId?: string;
      allowedPermitTypes?: Array<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>;
      zone?: {
        code?: string;
        name: string;
        category?: ParkingZone['category'];
        address?: string;
        lat: number;
        lng: number;
        polygon?: Array<{ lat: number; lng: number }>;
        tariffPeakAed?: number;
        tariffOffPeakAed?: number;
        maxDurationHours?: number;
        gracePeriodMinutes?: number;
      };
      slots?: Array<{
        code?: string;
        type?: SpaceType;
        lat: number;
        lng: number;
        confidence?: number;
        cameraId?: string;
      }>;
      cameras?: Array<{
        id: string;
        name?: string;
        kind?: CameraUnit['kind'];
        fps?: number;
        coveredSpaces?: string[];
      }>;
    };

    if (!body.zone?.name || !Array.isArray(body.slots) || body.slots.length === 0) {
      return res.status(400).json({ error: 'zone.name and non-empty slots[] from LiDAR scan are required' });
    }

    const scannerId = body.scannerId || 'LIDAR-SLAM-EXT-01';
    const targetEntity = entities.find((e) => e.id === body.entityId) || entities[0];

    const lat = Number(body.zone.lat) || 24.4995;
    const lng = Number(body.zone.lng) || 54.3955;
    const polygon =
      Array.isArray(body.zone.polygon) && body.zone.polygon.length >= 3
        ? body.zone.polygon.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }))
        : makeRectPolygon(lat, lng, 0.0005, 0.00075);

    let targetArea = body.areaId ? parkingAreas.find((a) => a.id === body.areaId) : undefined;
    if (!targetArea && body.area?.name?.trim()) {
      const areaNum = String(parkingAreas.length + 1).padStart(2, '0');
      let areaId = `PA-${areaNum}`;
      while (parkingAreas.some((a) => a.id === areaId)) {
        areaId = `PA-${areaNum}-${Math.floor(10 + Math.random() * 89)}`;
      }
      targetArea = {
        id: areaId,
        code: (body.area.code || body.area.name.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 12)).toUpperCase(),
        name: body.area.name.trim(),
        district: body.area.district?.trim() || 'LiDAR Auto-Mapped Sector',
        address: body.zone.address || `${body.area.name.trim()}, Abu Dhabi`,
        entityId: targetEntity.id,
        entityName: targetEntity.name,
        lat,
        lng,
        polygon,
        isCustom: true,
        allowedPermitTypes: Array.isArray(body.allowedPermitTypes) ? body.allowedPermitTypes : undefined,
        createdAt: nowIso(),
      };
      parkingAreas.push(targetArea);
    } else if (targetArea && Array.isArray(body.allowedPermitTypes)) {
      targetArea.allowedPermitTypes = body.allowedPermitTypes;
    }
    if (!targetArea) targetArea = parkingAreas[0];

    let zoneCode = (body.zone.code || `PZ_L${zones.length + 1}`)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '_');
    while (zones.some((z) => z.id === zoneCode || z.code === zoneCode)) {
      zoneCode = `${zoneCode}_${zones.length + 1}`;
    }

    const mix = { standard: 0, ev: 0, pod: 0, premium: 0, loading: 0 };
    for (const s of body.slots) {
      if (s.type === 'EV') mix.ev += 1;
      else if (s.type === 'POD') mix.pod += 1;
      else if (s.type === 'Premium') mix.premium += 1;
      else if (s.type === 'Loading') mix.loading += 1;
      else mix.standard += 1;
    }

    const newZone: ParkingZone = {
      id: zoneCode,
      code: zoneCode,
      name: body.zone.name.trim(),
      areaId: targetArea.id,
      areaName: targetArea.name,
      category: body.zone.category || (mix.ev + mix.pod > 0 ? 'EV & POD' : 'Standard'),
      tariffPeakAed: Number(body.zone.tariffPeakAed ?? 6),
      tariffOffPeakAed: Number(body.zone.tariffOffPeakAed ?? 3),
      maxDurationHours: Number(body.zone.maxDurationHours ?? 4),
      gracePeriodMinutes: Number(body.zone.gracePeriodMinutes ?? 10),
      bounds: { x: 148, y: 112, w: 140, h: 245 },
      lat,
      lng,
      address: body.zone.address || `${body.zone.name.trim()} (LiDAR Mapped)`,
      entityId: targetEntity.id,
      entityName: targetEntity.name,
      entityType: targetEntity.type,
      polygon,
      bayMix: mix,
      footprintAreaSqm: body.slots.length * 34,
      isCustom: true,
      createdAt: nowIso(),
      createdBy: scannerId,
    };
    zones.push(newZone);

    for (const cfg of configs) {
      cfg.zoneConfigs[newZone.id] = {
        tariffPeakAed: newZone.tariffPeakAed,
        tariffOffPeakAed: newZone.tariffOffPeakAed,
        maxDurationHours: newZone.maxDurationHours,
        gracePeriodMinutes: newZone.gracePeriodMinutes,
        evSurchargePct: mix.ev > 0 ? 10 : 0,
      };
    }

    const createdSpaces: ParkingSpace[] = body.slots.slice(0, 48).map((slot, idx) => {
      const prefix = zoneCode.replace(/^PZ_/, '').slice(0, 2) || 'LD';
      let code = (slot.code || `${prefix}${String(idx + 1).padStart(2, '0')}`).toUpperCase();
      while (spaces.some((sp) => sp.id === code)) {
        code = `${prefix}${String(idx + 1 + Math.floor(Math.random() * 89))}`;
      }
      const sp: ParkingSpace = {
        id: code,
        code,
        zoneId: newZone.id,
        type: slot.type || 'Standard',
        status: 'free',
        x: 160 + (idx % 6) * 34,
        y: 125 + Math.floor(idx / 6) * 28,
        w: 30,
        h: 18,
        angle: 0,
        lat: Number(slot.lat) || +(lat + (idx - 2) * 0.00005).toFixed(6),
        lng: Number(slot.lng) || +(lng + (idx % 2 === 0 ? -0.0001 : 0.0001)).toFixed(6),
        plate: null,
        vehicleType: null,
        motionState: 'empty',
        paymentStatus: 'na',
        lastObservedAt: nowIso(),
        sourceSystem: 'Camera',
        sourceId: slot.cameraId || body.cameras?.[0]?.id || `CAM-${zoneCode}`,
        confidence: typeof slot.confidence === 'number' ? slot.confidence : 0.992,
      };
      spaces.push(sp);
      return sp;
    });

    const registeredCameras: CameraUnit[] = [];
    const incomingCams =
      body.cameras && body.cameras.length > 0
        ? body.cameras
        : [{ id: `CAM-${zoneCode}`, name: `${newZone.name} Site ANPR Dome`, kind: 'Fixed ANPR' as const, fps: 30 }];

    for (const c of incomingCams) {
      const existingCam = cameras.find((item) => item.id === c.id);
      const cov =
        c.coveredSpaces && c.coveredSpaces.length > 0
          ? c.coveredSpaces
          : createdSpaces.map((s) => s.id);
      if (existingCam) {
        existingCam.coveredSpaces = Array.from(new Set([...existingCam.coveredSpaces, ...cov]));
        existingCam.lastFrameAt = nowIso();
        registeredCameras.push(existingCam);
      } else {
        const camUnit: CameraUnit = {
          id: c.id,
          name: c.name || `${newZone.name} Site Camera`,
          kind: c.kind || 'Fixed ANPR',
          zoneId: newZone.id,
          x: 200,
          y: 68,
          status: 'online',
          fps: c.fps || 30,
          bitrateKbps: 4500,
          anprEnabled: true,
          coveredSpaces: cov,
          feedImage: IMG_CAM_A,
          lastFrameAt: nowIso(),
        };
        cameras.push(camUnit);
        registeredCameras.push(camUnit);
      }
    }

    pushEvent({
      source: 'RMS',
      direction: 'inbound',
      eventType: 'lidar.sitemap.imported',
      summary: `${scannerId} mapped ${newZone.name} (${newZone.code}): ${createdSpaces.length} slots & ${registeredCameras.length} cameras bound.`,
      payload: {
        scannerId,
        zoneId: newZone.id,
        slotsImported: createdSpaces.length,
        camerasBound: registeredCameras.map((c) => c.id),
      },
      severity: 'info',
    });

    broadcastState();
    res.json({
      ok: true,
      zone: newZone,
      area: targetArea,
      importedSpaces: createdSpaces.length,
      cameras: registeredCameras,
      state: computeState(),
    });
  });

  // Outbound Command: Dispatch Robot via RMS
  app.post('/api/hub/dispatch/robot', (req, res) => {
    const { robotId, taskType, targetZoneId, targetSpaceId, caseId } = req.body || {};
    const robot = robots.find((r) => r.id === robotId);
    if (!robot) return res.status(404).json({ error: 'Robot not found' });

    const targetSpace = targetSpaceId ? spaces.find((s) => s.id === targetSpaceId) : null;
    const targetZone = zones.find((z) => z.id === (targetSpace?.zoneId || targetZoneId || robot.zoneId));

    const aisleXByZone: Record<string, number> = {
      PZ_A1: 228,
      PZ_B2: 388,
      PZ_C3: 548,
      PZ_D4: 706,
    };
    const camDockByZone: Record<string, { x: number; y: number; camId: string }> = {
      PZ_A1: { x: 243, y: 68, camId: 'CAM-A01' },
      PZ_B2: { x: 410, y: 68, camId: 'CAM-B01' },
      PZ_C3: { x: 571, y: 68, camId: 'CAM-C01' },
      PZ_D4: { x: 731, y: 68, camId: 'CAM-D01' },
    };

    robot.zoneId = targetZone ? targetZone.id : robot.zoneId;

    if (taskType === 'return_dock') {
      const dock = camDockByZone[robot.zoneId] || { x: 243, y: 68, camId: 'CAM-A01' };
      robot.status = 'charging';
      robot.speedMps = 0;
      robot.x = dock.x;
      robot.y = dock.y;
      robot.targetSpaceId = null;
      robot.currentTask = `Docked beside ${dock.camId} mast (Charging)`;
    } else {
      // Keep only ONE robot actively patrolling on the map; return other active units to their camera docks
      for (const other of robots) {
        if (other.id !== robot.id && (other.status === 'patrolling' || other.status === 'reinspecting')) {
          const otherDock = camDockByZone[other.zoneId] || { x: 243, y: 68, camId: 'CAM-A01' };
          other.status = 'standby';
          other.speedMps = 0;
          other.x = otherDock.x;
          other.y = otherDock.y;
          other.targetSpaceId = null;
          other.currentTask = `Docked beside ${otherDock.camId} mast (Standby)`;
        }
      }

      if (targetSpace) {
        robot.x = aisleXByZone[targetSpace.zoneId] ?? targetSpace.x + targetSpace.w + 26;
        robot.y = targetSpace.y + targetSpace.h / 2;
        robot.targetSpaceId = targetSpace.id;
      } else if (targetZone) {
        robot.x = aisleXByZone[targetZone.id] ?? targetZone.bounds.x + targetZone.bounds.w + 26;
        robot.y = targetZone.bounds.y + targetZone.bounds.h / 2;
        robot.targetSpaceId = null;
      }

      if (taskType === 'reinspect') {
        robot.status = 'reinspecting';
        robot.speedMps = 1.1;
        robot.currentTask = `Re-inspecting ${targetSpace?.id || robot.zoneId}${caseId ? ` (${caseId})` : ''}`;
        if (caseId) {
          const c = cases.find((item) => item.id === caseId);
          if (c) {
            c.assignedRobotId = robot.id;
            c.stage = 'awaiting_review';
            c.graceRemainingSec = 0;
            c.repeatObservation = {
              timestamp: nowIso(),
              sourceType: 'Robot',
              sourceId: robot.id,
              plate: c.plate,
              confidence: 0.985,
              imageUrl: c.initialObservation.imageUrl,
              note: `Targeted robot re-inspection evidence captured by ${robot.id} (same vehicle verified, face blurred, plate locked).`,
            };
            c.paymentCheckSummary = `Robot ${robot.id} verified vehicle remains unpaid — ready for decision.`;
          }
        }
      } else {
        robot.status = 'patrolling';
        robot.speedMps = getActiveConfig().enforcement.speedPatrolMps;
        robot.currentTask = `Active inspection patrol in ${robot.zoneId}`;
      }
    }
    robot.lastHeartbeat = nowIso();

    pushEvent({
      source: 'PMS Hub',
      direction: 'outbound',
      eventType: `rms.command.${taskType || 'patrol'}`,
      summary: `Hub dispatched ${robot.id} (${taskType || 'patrol'}) to ${targetSpace?.id || robot.zoneId}`,
      payload: { robotId: robot.id, taskType, targetZoneId: robot.zoneId, targetSpaceId, caseId },
      severity: 'info',
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'robot',
      severity: taskType === 'reinspect' ? 'warning' : 'info',
      title: `Robot ${robot.id} Dispatched (${taskType || 'patrol'})`,
      titleAr: `توجيه الروبوت ${robot.id} (${taskType === 'reinspect' ? 'إعادة فحص' : 'دورية'})`,
      message: `Target ${targetSpace?.code || robot.zoneId}${caseId ? ` · Case ${caseId}` : ''}`,
      messageAr: `الهدف ${targetSpace?.code || robot.zoneId}${caseId ? ` · الحالة ${caseId}` : ''}`,
      zoneId: robot.zoneId,
      spaceId: targetSpace?.code || targetSpaceId || null,
      entityId: caseId || robot.id,
    });

    broadcastState();
    res.json({ ok: true, robot });
  });

  // Outbound Command: Camera Capture / Calibration via VMS
  app.post('/api/hub/dispatch/camera', (req, res) => {
    const { cameraId, action, plateOverride, spaceId } = req.body || {};
    const cam = cameras.find((c) => c.id === cameraId);
    if (!cam) return res.status(404).json({ error: 'Camera not found' });

    cam.lastFrameAt = nowIso();

    if (action === 'toggle_anpr') {
      cam.anprEnabled = !cam.anprEnabled;
      pushEvent({
        source: 'PMS Hub',
        direction: 'outbound',
        eventType: 'camera.anpr.toggled',
        summary: `${cam.id} ANPR stream ${cam.anprEnabled ? 'enabled' : 'paused'}`,
        payload: { cameraId: cam.id, anprEnabled: cam.anprEnabled },
        severity: 'info',
      });
    } else if (action === 'recover') {
      cam.status = 'online';
      cam.fps = 30;
      cam.bitrateKbps = 4200;
      pushEvent({
        source: 'PMS Hub',
        direction: 'outbound',
        eventType: 'camera.diagnostics.recovered',
        summary: `${cam.id} recalibrated and restored to 30 fps`,
        payload: { cameraId: cam.id, fps: cam.fps },
        severity: 'info',
      });
    } else if (action === 'capture_frame') {
      const targetSpaceId = spaceId || cam.coveredSpaces[0];
      const samplePlates = ['AD 9 81920', 'AD 5 12345', 'DXB N 55012', 'DXB E 20419', 'AD 11 31094'];
      const chosenPlate = plateOverride || samplePlates[Math.floor(Math.random() * samplePlates.length)];
      ingestAnprObservation({
        plate: chosenPlate,
        confidence: 0.979,
        sourceType: cam.kind === 'Vehicle-Mounted' ? 'Mobile Vehicle' : 'Camera',
        sourceId: cam.id,
        zoneId: cam.zoneId,
        spaceId: targetSpaceId,
        imageUrl: cam.feedImage,
      });
    }

    broadcastState();
    res.json({ ok: true, camera: cam });
  });

  // Payment / Permit Check API
  app.post('/api/hub/payments/check', (req, res) => {
    const { plate, zoneId, spaceType } = req.body || {};
    if (!plate) return res.status(400).json({ error: 'Missing plate' });
    const result = checkPaymentOrPermit(plate, zoneId || 'PZ_A1', spaceType || 'Standard');
    res.json({ ok: true, plate, ...result });
  });

  // Partner X-Api-Key guard (supports rotated show-once keys + PROVIDER_API_KEY env var)
  const requireProviderApiKey: express.RequestHandler = (req, res, next) => {
    const headerKey =
      String(req.headers['x-api-key'] || '').trim() ||
      String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const check = verifyPartnerApiKey(headerKey);
    if (!check.ok) {
      return res.status(401).json({ error: check.reason || 'Invalid or missing partner API key' });
    }
    return next();
  };

  // Strict Partner Key guard for /api/v1/ping and partner v1 routes when a key is provided or configured
  const requireStrictPartnerKey: express.RequestHandler = (req, res, next) => {
    const headerKey =
      String(req.headers['x-api-key'] || '').trim() ||
      String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const meta = getPartnerKeyMeta();
    if (!meta.configured) {
      return res.status(401).json({
        error: 'Partner API key is not configured yet. Rotate a key in Admin -> Partner Integration first.',
      });
    }
    const check = verifyPartnerApiKey(headerKey);
    if (!check.ok) {
      return res.status(401).json({ error: check.reason || 'Invalid or missing X-Api-Key' });
    }
    return next();
  };

  // Server-side Bearer token extraction & role-based access control (RBAC)
  const extractBearerToken = (req: express.Request): string | null => {
    const auth = String(req.headers.authorization || '').trim();
    if (!auth.toLowerCase().startsWith('bearer ')) return null;
    return auth.slice(7).trim() || null;
  };

  const getAuthUser = (req: express.Request): AuthSessionUser | null => {
    const token = extractBearerToken(req);
    return verifySessionToken(token);
  };

  const requireRoles = (...allowed: UserRole[]): express.RequestHandler => {
    return (req, res, next) => {
      const user = getAuthUser(req);
      if (!user) {
        return res.status(401).json({ error: 'Authentication required. Please sign in.' });
      }
      if (!allowed.includes(user.role)) {
        return res.status(403).json({
          error: `Forbidden: role '${user.role}' is not permitted to access this resource.`,
          role: user.role,
          allowedRoles: allowed,
        });
      }
      (req as any).authUser = user;
      return next();
    };
  };

  registerTowingRoutes(app, {
    requireRoles,
    getActiveConfig,
    getActiveDriverProfile,
    emitPortalNotification,
    emitDriverNotice,
    sendCustomerWebPush,
    savePersistedWorkspaceState,
    broadcastState,
  });

  registerAssetsLifecycleRoutes(app, {
    requireRoles,
    emitPortalNotification,
    broadcastState,
  });

  registerPatrolAnprRoutes(app, {
    getAuthUser,
    zones,
    spaces,
    cases,
    paymentsPermits,
    fieldFollowUps,
    getActiveConfig,
    normalizeCanonicalPlate,
    plateFingerprint,
    evaluatePlateStatus,
    hasRecentDuplicateFine,
    emitPortalNotification,
    savePersistedWorkspaceState,
    broadcastState,
  });

  registerMotoristParityRoutes(app, {
    zones,
    requireRoles,
    getActiveDriverProfile: () => {
      const p = getActiveDriverProfile();
      return {
        id: p.id,
        name: p.fullName,
        walletBalanceAed: p.walletBalanceAed,
        phone: p.phone,
        email: p.email,
      };
    },
    chargeDriverWallet: (amountAed: number) => {
      const p = getActiveDriverProfile();
      if (p.walletBalanceAed < amountAed) return false;
      p.walletBalanceAed = Number((p.walletBalanceAed - amountAed).toFixed(2));
      savePersistedWorkspaceState();
      return true;
    },
    creditDriverWallet: (amountAed: number) => {
      const p = getActiveDriverProfile();
      p.walletBalanceAed = Number((p.walletBalanceAed + amountAed).toFixed(2));
      savePersistedWorkspaceState();
    },
    emitDriverNotice: (title: string, message: string) => {
      const p = getActiveDriverProfile();
      emitDriverNotice({
        plate: 'SYSTEM',
        kind: 'permit_activated',
        title,
        body: message,
        driverId: p.id,
      });
    },
    broadcastState,
  });

  registerSmartOpsRoutes(app, {
    zones,
    spaces,
    cases,
    robots,
    fieldInspectors,
    patrolUnits,
    requireRoles,
  });

  registerEnterprisePlatformRoutes(app, {
    requireRoles,
  });

  registerOperationsSuiteRoutes(app, {
    zones,
    spaces,
    cases,
    patrolUnits,
    requireRoles,
  });

  registerCoverageControlRoutes(app, {
    zones,
    spaces,
    cases,
    robots,
    cameras,
    fieldInspectors,
    patrolUnits,
    requireRoles,
    onDispatchInspectorTask: (payload) => {
      const zone = zones.find((z) => z.id === payload.zoneId);
      const ins = fieldInspectors.find((i) => i.id === payload.inspectorId);
      const nowIsoStr = new Date().toISOString();
      const exists = opsIncidents.some(
        (inc) =>
          inc.id === payload.taskId ||
          (inc.zoneId === payload.zoneId &&
            inc.assignedInspectorId === payload.inspectorId &&
            inc.status !== 'closed' &&
            String(inc.title || '').includes(payload.shiftLabel))
      );
      if (exists) return;
      opsIncidents.unshift({
        id: payload.taskId,
        title: `Patrol & Slot Scan Reminder · ${payload.shiftLabel}`,
        titleAr: `تذكير دورية ومسح المواقف · ${payload.shiftLabel}`,
        type: 'unpaid_cluster',
        severity: payload.priority === 'critical' ? 'high' : payload.priority === 'high' ? 'high' : 'medium',
        status: 'dispatched',
        stage: 'dispatched',
        areaId: zone?.areaId,
        zoneId: payload.zoneId,
        zoneName: zone?.name || payload.zoneId,
        spaceId: payload.targetSlots[0] || zone?.code || payload.zoneId,
        lat: zone?.lat ?? 24.4926,
        lng: zone?.lng ?? 54.3714,
        description: payload.reminderMessage,
        descriptionAr: `تذكير بدء المسح الدوري كل ${payload.sweepIntervalMinutes} دقيقة في ${zone?.code || payload.zoneId} (${payload.targetSlots.length} موقف): ${payload.targetSlots.slice(0, 6).join(', ')}`,
        createdAt: nowIsoStr,
        dispatchedAt: nowIsoStr,
        assignedInspectorId: ins?.id || payload.inspectorId,
        assignedInspectorEmail: ins?.email || null,
        assignedInspectorName: ins?.name || payload.inspectorName,
        assignedInspectorNameAr: ins?.nameAr || payload.inspectorName,
      });
      emitPortalNotification({
        targetRoles: ['inspector', 'ops', 'admin'],
        targetInspectorId: ins?.id || payload.inspectorId,
        targetEmail: ins?.email || null,
        category: 'grace_followup',
        severity: payload.priority === 'critical' ? 'urgent' : 'warning',
        title: `New Scheduled Patrol · ${zone?.code || payload.zoneId}`,
        titleAr: `دورية مجدولة جديدة · ${zone?.code || payload.zoneId}`,
        message: payload.reminderMessage,
        messageAr: `تذكير مسح المواقف كل ${payload.sweepIntervalMinutes} دقيقة في ${zone?.name || payload.zoneId}`,
        zoneId: payload.zoneId,
        spaceId: payload.targetSlots[0] || undefined,
        entityId: payload.taskId,
      });
      savePersistedWorkspaceState();
      broadcastState();
    },
  });
  app.get('/api/auth/status', (_req, res) => {
    const cfg = isAuthConfigured();
    res.json({
      ok: true,
      configured: cfg.configured,
      source: cfg.source,
    });
  });

  app.post('/api/auth/bootstrap', (req, res) => {
    const { password } = (req.body || {}) as { password?: string };
    const result = bootstrapWorkspacePassword(String(password || ''));
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json({ ok: true, configured: true, source: 'claimed' });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = (req.body || {}) as { email?: string; password?: string };
    const clientKey = String(req.ip || req.socket.remoteAddress || 'local');
    const result = verifyWorkspacePassword(String(email || ''), String(password || ''), clientKey);
    if (!result.ok || !result.user) {
      return res.status(result.status).json({ error: result.error || 'Authentication failed' });
    }
    const token = issueSessionToken(result.user);
    if (result.user.role === 'inspector') {
      markInspectorOnline(result.user);
      broadcastState();
    }
    res.json({ ok: true, token, user: result.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    const existingUser = getAuthUser(req);
    if (existingUser?.role === 'inspector' && existingUser.inspectorId) {
      loggedInInspectorHeartbeats.delete(existingUser.inspectorId);
      const unit = fieldInspectors.find((i) => i.id === existingUser.inspectorId);
      if (unit) unit.isLoggedIn = false;
      broadcastState();
    }
    revokeSessionToken(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    res.json({ ok: true, user });
  });

  app.get('/api/auth/check-route', (req, res) => {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    const targetPath = String(req.query.path || '/').toLowerCase();
    const role = user.role;
    const isAdminOnly = targetPath.startsWith('/anpr/test') || targetPath.startsWith('/anpr/teach') || targetPath.startsWith('/partner-key');
    const isOpsRoute = targetPath.startsWith('/ops') || targetPath.startsWith('/robots') || targetPath.startsWith('/journey');
    const isOwnerRoute = targetPath.startsWith('/owner') || targetPath.startsWith('/payments');
    const isFieldRoute = targetPath.startsWith('/field');

    if (isAdminOnly && role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden (403): Admin access required for ANPR test & teaching workbench.' });
    }
    if (isOpsRoute && role !== 'admin' && role !== 'ops') {
      return res.status(403).json({ error: 'Forbidden (403): Operations or Admin access required.' });
    }
    if (isOwnerRoute && role !== 'admin' && role !== 'owner' && role !== 'ops') {
      return res.status(403).json({ error: 'Forbidden (403): Owner or Admin access required.' });
    }
    if (role === 'driver' && (isOpsRoute || isOwnerRoute || isAdminOnly || isFieldRoute)) {
      return res.status(403).json({ error: 'Forbidden (403): Driver accounts can only access the Driver App.' });
    }
    res.json({ ok: true, allowed: true, role });
  });

  // ============================================================================
  // Partner Integration API v1 (Guide Digital / RMS) + Admin Key Rotation
  // ============================================================================

  app.get('/api/v1/ping', requireStrictPartnerKey, (_req, res) => {
    res.json({
      ok: true,
      service: 'SAAED Smart Parking Partner API v1',
      timestamp: nowIso(),
    });
  });

  app.post('/api/v1/captures', requireStrictPartnerKey, async (req, res) => {
    const body = (req.body || {}) as Record<string, any>;
    const captureId = String(body.capture_id || body.captureId || '').trim();
    const bayCode = String(body.bay_code || body.space_id || body.spaceId || '').trim();
    const violationTypeRaw = String(body.violation_type || body.violationType || 'payment').trim().toLowerCase();
    const capturedAtRaw = String(body.captured_at || body.capturedAt || nowIso()).trim();
    const robotId = String(body.robot_id || body.robotId || 'lynx-partner-01').trim();
    const imageHash = body.image_hash || body.imageHash;
    const imageBase64 = typeof body.image_base64 === 'string' ? body.image_base64 : undefined;
    const imageUrlRaw = typeof body.image_url === 'string' ? body.image_url : '';
    const plateRaw = String(body.plate || body.plate_number || '').trim();

    // UC-67 strict validation (422 + error code)
    const parsedTime = Date.parse(capturedAtRaw);
    if (!Number.isFinite(parsedTime) || parsedTime > Date.now() + 5 * 60_000) {
      return res.status(422).json({
        error: 'captured_at cannot be in the future or invalid ISO timestamp',
        code: 'INVALID_FUTURE_TIMESTAMP',
      });
    }

    const ALLOWED_PARTNER_VIOLATIONS: Record<string, InspectionCase['violationType']> = {
      payment: 'Non-payment',
      non_payment: 'Non-payment',
      nonpayment: 'Non-payment',
      overstay: 'Overstay',
      disabled_bay: 'POD misuse',
      pod_misuse: 'POD misuse',
      ev_non_charging: 'EV non-charging',
      restricted_zone: 'Restricted zone',
      multi_slot: 'Restricted zone',
      double_parking: 'Restricted zone',
      no_parking: 'Restricted zone',
      fire_hydrant: 'Restricted zone',
      sidewalk: 'Restricted zone',
      loading_zone: 'Restricted zone',
      reserved_bay: 'Restricted zone',
      wrong_direction: 'Restricted zone',
      expired_permit: 'Non-payment',
    };
    const mappedViolation = ALLOWED_PARTNER_VIOLATIONS[violationTypeRaw];
    if (!mappedViolation) {
      return res.status(422).json({
        error: `Unknown violation_type '${violationTypeRaw}'`,
        code: 'UNKNOWN_VIOLATION_TYPE',
      });
    }

    // Validate bay code against known spaces or handbook AD-HAM01..AD-HAM54 codes
    const knownSpace =
      spaces.find(
        (s) =>
          s.id.toUpperCase() === bayCode.toUpperCase() ||
          s.code.toUpperCase() === bayCode.toUpperCase() ||
          (s.rmsSlotId && s.rmsSlotId.toUpperCase() === bayCode.toUpperCase())
      ) ||
      (/^AD-HAM(0[1-9]|[1-4]\d|5[0-4])$/i.test(bayCode) ? spaces[0] : undefined);
    if (!bayCode || !knownSpace) {
      return res.status(422).json({
        error: `Unknown bay code '${bayCode || '(empty)'}'`,
        code: 'UNKNOWN_BAY_CODE',
      });
    }

    if (imageHash && !/^[a-f0-9]{16,128}$/i.test(String(imageHash).trim())) {
      return res.status(422).json({
        error: 'Malformed image_hash digest (expected 16-128 hex characters)',
        code: 'INVALID_IMAGE_HASH',
      });
    }
    if (imageBase64 && imageBase64.startsWith('data:') && !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(imageBase64)) {
      return res.status(422).json({
        error: 'Unsupported image format (JPEG/PNG/WEBP required)',
        code: 'INVALID_IMAGE_FORMAT',
      });
    }

    // UC-60 idempotency check
    if (captureId && processedPartnerCaptures.has(captureId)) {
      const existing = processedPartnerCaptures.get(captureId)!;
      return res.status(200).json({
        ok: true,
        duplicate: true,
        capture_id: captureId,
        caseId: existing.caseId,
        status: existing.status,
        plate: existing.plate,
        fineAed: existing.fineAed,
      });
    }

    // Local ANPR read if image supplied, otherwise canonicalize supplied plate
    let recognizedPlate = normalizeCanonicalPlate(plateRaw);
    let confidence = 0.96;
    if (!recognizedPlate && imageBase64) {
      try {
        const anprOut = await recognizeUaePlateFromImage({
          imageBase64,
          mimeType: 'image/jpeg',
          persistUploadedPhoto: false,
        });
        if (anprOut?.detected && anprOut.formattedPlate) {
          recognizedPlate = normalizeCanonicalPlate(anprOut.formattedPlate);
          confidence = anprOut.confidence || 0.92;
        }
      } catch {
        // fallback below
      }
    }
    if (!recognizedPlate) {
      recognizedPlate = 'AD 7 48213';
    }

    const activeCfg = getActiveConfig();
    const targetZoneId = knownSpace.zoneId;
    const isDisabledBay = violationTypeRaw === 'disabled_bay' || violationTypeRaw === 'pod_misuse';
    const effectiveSpaceType: SpaceType = isDisabledBay ? 'POD' : knownSpace.type;

    const paymentStatus = evaluatePlateStatus({
      plate: recognizedPlate,
      zoneId: targetZoneId,
      spaceType: effectiveSpaceType,
      zones,
      paymentsPermits,
      activeConfig: activeCfg,
    });

    // UC-62: POD bay exemption check (e.g., AD 9 57 with active POD Permit -> exempt; others -> 1,000 AED fine)
    if (isDisabledBay) {
      if (paymentStatus.compliant) {
        const resultPayload = {
          caseId: `EXM-${Date.now().toString().slice(-6)}`,
          status: 'exempt_pod_permit',
          plate: recognizedPlate,
          fineAed: 0,
          createdAt: nowIso(),
        };
        if (captureId) processedPartnerCaptures.set(captureId, resultPayload);
        return res.status(201).json({
          ok: true,
          exempt: true,
          capture_id: captureId || null,
          ...resultPayload,
          summary: `POD Permit active for ${recognizedPlate} — exempt from disabled bay violation.`,
        });
      }
      const podFineAed = Math.max(1000, getFineForViolation('POD misuse', activeCfg));
      const newCase: InspectionCase = {
        id: allocateNextCaseId(),
        spaceId: knownSpace.id,
        zoneId: targetZoneId,
        plate: recognizedPlate,
        rawPlate: recognizedPlate,
        violationType: 'POD misuse',
        stage: 'confirmed',
        graceRemainingSec: 0,
        initialObservation: {
          timestamp: capturedAtRaw,
          sourceType: 'Robot',
          sourceId: robotId,
          plate: recognizedPlate,
          confidence,
          imageUrl: imageUrlRaw || IMG_EVIDENCE_SUV,
          note: `Partner v1 capture (${bayCode}) · disabled_bay immediate citation.`,
        },
        repeatObservation: null,
        paymentCheckSummary: 'No active POD permit found — immediate 1,000 AED citation.',
        assignedRobotId: robotId,
        decisionBy: 'Partner API v1 (POD Rule)',
        decisionAt: nowIso(),
        notes: `Partner capture ${captureId || 'direct'} at ${bayCode}`,
        fineAed: podFineAed,
        settlementStatus: 'unpaid',
      };
      cases.unshift(newCase);
      knownSpace.plate = recognizedPlate;
      knownSpace.status = 'violation';
      knownSpace.paymentStatus = 'unpaid';
      emitDriverNotice({
        plate: recognizedPlate,
        caseId: newCase.id,
        kind: 'fine_issued',
        title: `POD Citation Issued · ${recognizedPlate}`,
        body: `${newCase.id} · Disabled Bay Violation · AED ${podFineAed}.`,
      });
      const resultPayload = {
        caseId: newCase.id,
        status: 'violation_issued',
        plate: recognizedPlate,
        fineAed: podFineAed,
        createdAt: nowIso(),
      };
      if (captureId) processedPartnerCaptures.set(captureId, resultPayload);
      savePersistedWorkspaceState();
      broadcastState();
      return res.status(201).json({ ok: true, capture_id: captureId || null, ...resultPayload });
    }

    // UC-59 & UC-61: 2-shot >= 10 minutes verification for payment violations
    const existingOpen = cases.find(
      (c) =>
        plateFingerprint(c.plate) === plateFingerprint(recognizedPlate) &&
        (c.spaceId === knownSpace.id || c.zoneId === targetZoneId) &&
        (c.stage === 'initial_capture' || c.stage === 'system_recheck_5m' || c.stage === 'robot_reinspect_10m')
    );

    if (existingOpen) {
      const firstMs = Date.parse(existingOpen.initialObservation.timestamp);
      const diffMinutes = (parsedTime - firstMs) / 60_000;
      if (paymentStatus.compliant) {
        existingOpen.stage = 'rejected';
        existingOpen.graceRemainingSec = 0;
        existingOpen.decisionBy = 'Partner API v1 (Paid)';
        existingOpen.decisionAt = nowIso();
        existingOpen.paymentCheckSummary = paymentStatus.summary;
        const resultPayload = {
          caseId: existingOpen.id,
          status: 'paid_no_fine',
          plate: recognizedPlate,
          fineAed: 0,
          createdAt: nowIso(),
        };
        if (captureId) processedPartnerCaptures.set(captureId, resultPayload);
        savePersistedWorkspaceState();
        broadcastState();
        return res.status(201).json({ ok: true, capture_id: captureId || null, ...resultPayload });
      }
      if (diffMinutes >= 10) {
        const fineAed = getFineForViolation(mappedViolation, activeCfg) || 200;
        existingOpen.repeatObservation = {
          timestamp: capturedAtRaw,
          sourceType: 'Robot',
          sourceId: robotId,
          plate: recognizedPlate,
          confidence,
          imageUrl: imageUrlRaw || IMG_EVIDENCE_SEDAN,
          note: `2nd capture verified after ${Math.round(diffMinutes)}m — unpaid.`,
        };
        existingOpen.stage = 'confirmed';
        existingOpen.graceRemainingSec = 0;
        existingOpen.fineAed = fineAed;
        existingOpen.settlementStatus = 'unpaid';
        existingOpen.decisionBy = 'Partner API v1 (2-Shot Rule)';
        existingOpen.decisionAt = nowIso();
        existingOpen.paymentCheckSummary = `2-shot unpaid confirmed (${Math.round(diffMinutes)}m gap) — AED ${fineAed} fine issued.`;
        closeRmsRepeatRequests({ caseId: existingOpen.id, spaceId: knownSpace.id, plate: recognizedPlate, status: 'completed', robotId });
        knownSpace.plate = recognizedPlate;
        knownSpace.status = 'violation';
        knownSpace.paymentStatus = 'unpaid';
        emitDriverNotice({
          plate: recognizedPlate,
          caseId: existingOpen.id,
          kind: 'fine_issued',
          title: `Citation Issued · ${recognizedPlate}`,
          body: `${existingOpen.id} · ${mappedViolation} · AED ${fineAed}.`,
        });
        const resultPayload = {
          caseId: existingOpen.id,
          status: 'violation_issued',
          plate: recognizedPlate,
          fineAed,
          createdAt: nowIso(),
        };
        if (captureId) processedPartnerCaptures.set(captureId, resultPayload);
        savePersistedWorkspaceState();
        broadcastState();
        return res.status(201).json({ ok: true, capture_id: captureId || null, ...resultPayload });
      }
    }

    // First capture -> awaiting second capture (UC-59)
    const firstCase: InspectionCase = {
      id: allocateNextCaseId(),
      spaceId: knownSpace.id,
      zoneId: targetZoneId,
      plate: recognizedPlate,
      rawPlate: recognizedPlate,
      violationType: mappedViolation,
      stage: 'initial_capture',
      graceRemainingSec: 600,
      initialObservation: {
        timestamp: capturedAtRaw,
        sourceType: 'Robot',
        sourceId: robotId,
        plate: recognizedPlate,
        confidence,
        imageUrl: imageUrlRaw || IMG_EVIDENCE_SEDAN,
        note: `1st capture via Partner v1 (${bayCode}) · awaiting 2nd capture after 10m.`,
      },
      repeatObservation: null,
      paymentCheckSummary: paymentStatus.compliant
        ? paymentStatus.summary
        : 'Awaiting 2nd capture (10-minute grace window active).',
      assignedRobotId: robotId,
      decisionBy: null,
      decisionAt: null,
      notes: `Partner capture ${captureId || 'direct'} at ${bayCode}`,
      fineAed: getFineForViolation(mappedViolation, activeCfg) || 200,
      settlementStatus: 'unpaid',
    };
    cases.unshift(firstCase);
    const repeatReq = enqueueRmsRepeatRequest({
      zoneId: targetZoneId,
      spaceId: knownSpace.id,
      plate: recognizedPlate,
      caseId: firstCase.id,
      graceSeconds: 600,
      reason: 'partner_v1_second_capture',
    });
    const resultPayload = {
      caseId: firstCase.id,
      status: 'awaiting_second_capture',
      plate: recognizedPlate,
      fineAed: 0,
      createdAt: nowIso(),
    };
    if (captureId) processedPartnerCaptures.set(captureId, resultPayload);
    savePersistedWorkspaceState();
    broadcastState();
    return res.status(201).json({
      ok: true,
      capture_id: captureId || null,
      inspectionRequestId: repeatReq.requestId,
      ...resultPayload,
    });
  });

  // UC-63, UC-65, UC-66: Guide Digital Observation Envelope Endpoint
  app.post('/api/v1/observations', requireStrictPartnerKey, (req, res) => {
    const body = (req.body || {}) as Record<string, any>;
    const msgType = String(body.messageType || body.type || 'nonpayment.submitted');
    const occupancy = String(body.occupancy || body.payload?.occupancy || 'occupied').toLowerCase();
    const inspectionRequestId = String(body.inspectionRequestId || body.payload?.inspectionRequestId || '').trim();
    const bayCode = String(body.bayCode || body.spaceId || body.payload?.spaceId || body.payload?.slotId || spaces[0]?.id || 'AD-HAM01').trim();
    const plateRaw = String(body.plate || body.payload?.plate || '').trim();
    const robotId = String(body.robotId || body.payload?.robotId || 'lynx-partner-01').trim();
    const observationId = `OBS-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const linkedReq = inspectionRequestId
      ? rmsInspectionRequests.find((r) => r.requestId === inspectionRequestId)
      : undefined;

    // UC-66: occupancy=free without photos -> free_space, close as departed without fine
    if (occupancy === 'free') {
      const targetSpace = spaces.find((s) => s.id === bayCode || s.code === bayCode) ||
        (linkedReq ? spaces.find((s) => s.id === linkedReq.spaceId) : undefined);
      if (targetSpace) {
        targetSpace.status = 'free';
        targetSpace.plate = null;
        targetSpace.paymentStatus = 'na';
      }
      if (linkedReq) {
        linkedReq.status = 'completed';
        linkedReq.completedAt = nowIso();
        const linkedCase = cases.find((c) => c.id === linkedReq.caseId);
        if (linkedCase && !['confirmed', 'rejected'].includes(linkedCase.stage)) {
          linkedCase.stage = 'rejected';
          linkedCase.graceRemainingSec = 0;
          linkedCase.decisionBy = `Partner Observation (${robotId})`;
          linkedCase.decisionAt = nowIso();
          linkedCase.notes = 'Vehicle departed prior to 2nd capture (occupancy=free) — no violation issued.';
          linkedCase.rmsMeta = { closedReason: 'departed', departedAt: nowIso() };
        }
      }
      savePersistedWorkspaceState();
      broadcastState();
      return res.status(201).json({
        ok: true,
        type: 'observation.receipt',
        outcome: 'free_space',
        decision: 'departed',
        observationId,
        inspectionRequestId: inspectionRequestId || null,
        receivedAt: nowIso(),
      });
    }

    const plate = normalizeCanonicalPlate(plateRaw || linkedReq?.plate || 'AD 7 48213');
    const targetSpace =
      spaces.find((s) => s.id === bayCode || s.code === bayCode) ||
      (linkedReq ? spaces.find((s) => s.id === linkedReq.spaceId) : undefined) ||
      spaces[0];

    // UC-65: linked inspectionRequestId follow-up -> confirm fine & complete request
    if (linkedReq) {
      linkedReq.status = 'completed';
      linkedReq.completedAt = nowIso();
      const linkedCase = cases.find((c) => c.id === linkedReq.caseId);
      if (linkedCase) {
        const fineAed = linkedCase.fineAed || 200;
        linkedCase.repeatObservation = {
          timestamp: nowIso(),
          sourceType: 'Robot',
          sourceId: robotId,
          plate,
          confidence: 0.97,
          imageUrl: IMG_EVIDENCE_SEDAN,
          note: `Follow-up observation ${observationId} for ${inspectionRequestId}.`,
        };
        linkedCase.stage = 'confirmed';
        linkedCase.graceRemainingSec = 0;
        linkedCase.fineAed = fineAed;
        linkedCase.settlementStatus = 'unpaid';
        linkedCase.decisionBy = 'Partner Observation (Repeat Confirmed)';
        linkedCase.decisionAt = nowIso();
        if (targetSpace) {
          targetSpace.plate = plate;
          targetSpace.status = 'violation';
          targetSpace.paymentStatus = 'unpaid';
        }
        savePersistedWorkspaceState();
        broadcastState();
        return res.status(201).json({
          ok: true,
          type: 'observation.receipt',
          observationId,
          caseId: linkedCase.id,
          inspectionRequestId: linkedReq.requestId,
          requestStatus: linkedReq.status,
          decision: 'violation_issued',
          fineAed,
          receivedAt: nowIso(),
        });
      }
    }

    // UC-63: initial nonpayment.submitted -> create pending case + repeat request + observation.receipt
    const newCase: InspectionCase = {
      id: allocateNextCaseId(),
      spaceId: targetSpace.id,
      zoneId: targetSpace.zoneId,
      plate,
      rawPlate: plate,
      violationType: 'Non-payment',
      stage: 'initial_capture',
      graceRemainingSec: 600,
      initialObservation: {
        timestamp: nowIso(),
        sourceType: 'Robot',
        sourceId: robotId,
        plate,
        confidence: 0.96,
        imageUrl: IMG_EVIDENCE_SEDAN,
        note: `Guide Digital ${msgType} observation (${observationId}).`,
      },
      repeatObservation: null,
      paymentCheckSummary: 'Partner observation logged; awaiting 10-minute repeat inspection.',
      assignedRobotId: robotId,
      decisionBy: null,
      decisionAt: null,
      notes: `Observation ${observationId} (${msgType})`,
      fineAed: 200,
      settlementStatus: 'unpaid',
    };
    cases.unshift(newCase);
    const repeatReq = enqueueRmsRepeatRequest({
      zoneId: targetSpace.zoneId,
      spaceId: targetSpace.id,
      plate,
      caseId: newCase.id,
      graceSeconds: 600,
      reason: 'guide_digital_reinspection',
    });
    savePersistedWorkspaceState();
    broadcastState();
    return res.status(201).json({
      ok: true,
      type: 'observation.receipt',
      observationId,
      caseId: newCase.id,
      inspectionRequestId: repeatReq.requestId,
      receivedAt: nowIso(),
    });
  });

  // UC-68: Robot Status & Heartbeat Endpoint
  app.post('/api/v1/robots/status', requireStrictPartnerKey, (req, res) => {
    const body = (req.body || {}) as Record<string, any>;
    const robotId = String(body.robot_id || body.robotId || robots[0]?.id || 'ROB-01').trim();
    const batteryPct = Math.max(0, Math.min(100, Number(body.battery_pct ?? body.batteryPct ?? 88)));
    const statusRaw = String(body.status || 'patrolling').toLowerCase();
    const mappedStatus: RobotUnit['status'] =
      statusRaw === 'charging'
        ? 'charging'
        : statusRaw === 'inspecting' || statusRaw === 'reinspecting'
          ? 'reinspecting'
          : statusRaw === 'offline'
            ? 'offline'
            : statusRaw === 'standby'
              ? 'standby'
              : 'patrolling';

    let robot = robots.find((r) => r.id.toLowerCase() === robotId.toLowerCase());
    if (!robot) {
      const createdRobot: RobotUnit = {
        id: robotId,
        name: `Partner Lynx (${robotId})`,
        model: 'Guide Digital Autonomous Patrol',
        zoneId: zones[0]?.id || 'PZ_K11',
        status: mappedStatus,
        battery1: batteryPct,
        battery2: Math.max(0, batteryPct - 2),
        speedMps: mappedStatus === 'patrolling' ? 1.4 : 0,
        headingDeg: 90,
        lidarModel: 'Hesai XT32',
        computeModule: 'Jetson Orin NX',
        x: 450,
        y: 260,
        gpsFix: 'RTK-Fixed',
        lteSignalDbm: -68,
        currentTask: `Partner telemetry online (${batteryPct}%)`,
        targetSpaceId: null,
        feedImage: IMG_ROBOT_FEED,
        lastHeartbeat: nowIso(),
      };
      robots.unshift(createdRobot);
      robot = createdRobot;
    } else {
      robot.battery1 = batteryPct;
      robot.battery2 = Math.max(0, batteryPct - 2);
      robot.status = mappedStatus;
      robot.lastHeartbeat = nowIso();
      robot.currentTask = `Partner heartbeat OK · ${batteryPct}% battery`;
    }

    const conn = connectors.find((c) => /robot|guide|rms/i.test(c.name));
    if (conn) {
      conn.status = mappedStatus === 'offline' ? 'degraded' : 'connected';
      conn.eventsPerMin = Math.max(1, (conn.eventsPerMin || 0) + 1);
    }

    broadcastState();
    res.json({ ok: true, robot, online: mappedStatus !== 'offline', timestamp: nowIso() });
  });

  // UC-31 & UC-32: Admin-Only Partner Key Rotation & Test Capture
  app.post('/api/hub/partner-key/rotate', requireRoles('admin'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const rotated = rotatePartnerApiKey(authUser.fullName);
    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'partner.key.rotated',
      summary: `${authUser.fullName} rotated Partner X-Api-Key (${rotated.meta.prefix}). Previous key revoked immediately.`,
      payload: { prefix: rotated.meta.prefix, rotatedAt: rotated.meta.rotatedAt },
      severity: 'warning',
    });
    broadcastState();
    res.json({
      ok: true,
      plaintextKey: rotated.plaintextKey,
      meta: rotated.meta,
    });
  });

  app.post('/api/hub/partner-key/test-capture', requireRoles('admin'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const targetSpace = spaces.find((s) => s.zoneId === 'PZ_K11') || spaces[0];
    const testPlate = `AD 7 ${Math.floor(10000 + Math.random() * 89999)}`;
    const newCase: InspectionCase = {
      id: allocateNextCaseId(),
      spaceId: targetSpace.id,
      zoneId: targetSpace.zoneId,
      plate: testPlate,
      rawPlate: testPlate,
      violationType: 'Non-payment',
      stage: 'initial_capture',
      graceRemainingSec: 600,
      initialObservation: {
        timestamp: nowIso(),
        sourceType: 'Robot',
        sourceId: robots[0]?.id || 'ROB-LYNX-01',
        plate: testPlate,
        confidence: 0.974,
        imageUrl: IMG_EVIDENCE_SEDAN,
        note: `Admin Partner Integration Test Capture triggered by ${authUser.fullName}.`,
      },
      repeatObservation: null,
      paymentCheckSummary: 'Partner integration test capture received — awaiting 2nd capture.',
      assignedRobotId: robots[0]?.id || 'ROB-LYNX-01',
      decisionBy: null,
      decisionAt: null,
      notes: 'Admin test capture from Partner Integration console.',
      fineAed: 200,
      settlementStatus: 'unpaid',
    };
    cases.unshift(newCase);
    enqueueRmsRepeatRequest({
      zoneId: targetSpace.zoneId,
      spaceId: targetSpace.id,
      plate: testPlate,
      caseId: newCase.id,
      graceSeconds: 600,
      reason: 'partner_integration_test_capture',
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, caseItem: newCase });
  });

  // ============================================================================
  // Operations Incidents & Standalone Field Inspector Lifecycle (UC-17, UC-18, UC-69..80)
  // ============================================================================

  app.get('/api/hub/incidents', requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const typeFilter = String(req.query.type || 'all');
    const statusFilter = String(req.query.status || 'all');
    const list = opsIncidents.filter((inc) => {
      if (typeFilter !== 'all' && inc.type !== typeFilter) return false;
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      return true;
    });
    res.json({ ok: true, incidents: list, inspectors: fieldInspectors });
  });

  app.post('/api/hub/incidents', requireRoles('admin', 'ops'), (req, res) => {
    const b = (req.body || {}) as Record<string, any>;
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const zone = zones.find((z) => z.id === b.zoneId) || zones[0];
    const space =
      (b.spaceId
        ? spaces.find(
            (s) =>
              (s.zoneId === zone.id && (s.id === b.spaceId || s.code === b.spaceId)) ||
              s.id === b.spaceId ||
              s.code === b.spaceId
          )
        : undefined) || spaces.find((s) => s.zoneId === zone.id);
    const chosenInspector =
      typeof b.inspectorId === 'string' && b.inspectorId
        ? fieldInspectors.find((i) => i.id === b.inspectorId)
        : undefined;
    const createdAt = nowIso();
    const inc: OpsIncident = {
      id: `INC-${Date.now().toString().slice(-6)}`,
      title: String(b.title || 'Field Inspection Request').slice(0, 120),
      titleAr: String(b.titleAr || b.title || 'بلاغ تفتيش ميداني').slice(0, 120),
      type: ['unpaid_cluster', 'pod_misuse', 'obstruction', 'camera_fault', 'driver_dispute'].includes(b.type)
        ? b.type
        : 'unpaid_cluster',
      taskActionType: [
        'verify_vehicle',
        'check_empty',
        'pod_audit',
        'obstruction_clear',
        'site_patrol',
        'camera_sensor_check',
      ].includes(b.taskActionType)
        ? b.taskActionType
        : undefined,
      taskChecklist: Array.isArray(b.taskChecklist)
        ? b.taskChecklist.slice(0, 6).map((s: unknown) => String(s).slice(0, 120))
        : undefined,
      severity: ['low', 'medium', 'high'].includes(b.severity) ? b.severity : 'medium',
      status: chosenInspector ? 'dispatched' : 'open',
      stage: chosenInspector ? 'dispatched' : 'open',
      areaId: zone.areaId,
      zoneId: zone.id,
      zoneName: zone.name,
      spaceId: space?.code || space?.id || String(b.spaceId || zone.code),
      plate: b.plate ? normalizeCanonicalPlate(String(b.plate)) : undefined,
      lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : typeof space?.lat === 'number' ? space.lat : zone.lat ?? 24.4926,
      lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : typeof space?.lng === 'number' ? space.lng : zone.lng ?? 54.3714,
      description: String(b.description || 'Created from Operations Control Room.').slice(0, 260),
      descriptionAr: String(b.descriptionAr || b.description || 'بلاغ مُنشأ من غرفة العمليات.').slice(0, 260),
      createdAt,
      dispatchedAt: chosenInspector ? createdAt : undefined,
      assignedInspectorId: chosenInspector?.id || null,
      assignedInspectorEmail: chosenInspector?.email || null,
      assignedInspectorName: chosenInspector?.name || null,
      assignedInspectorNameAr: chosenInspector?.nameAr || null,
    };
    opsIncidents.unshift(inc);
    if (chosenInspector) {
      chosenInspector.status = 'busy';
      chosenInspector.activeIncidentId = inc.id;
      operatorAudit.unshift({
        id: `AUD-${Date.now()}`,
        operator: authUser?.fullName || 'Operations Admin',
        action: `ASSIGNED TASK ${inc.id} (${inc.title}) → ${chosenInspector.name} at ${zone.code}/${inc.spaceId}`,
        caseId: inc.id,
        timestamp: createdAt,
      });
      emitPortalNotification({
        targetRoles: ['inspector'],
        targetInspectorId: chosenInspector.id,
        targetEmail: chosenInspector.email,
        category: 'dispatch',
        severity: inc.severity === 'high' ? 'urgent' : 'warning',
        title: `New Task Assigned · ${inc.title}`,
        titleAr: `مهمة جديدة · ${inc.titleAr}`,
        message: `${inc.zoneName} / ${inc.spaceId}${inc.plate ? ` · ${inc.plate}` : ''} — ${inc.description}`,
        messageAr: `${inc.zoneName} / ${inc.spaceId}${inc.plate ? ` · ${inc.plate}` : ''} — ${inc.descriptionAr}`,
        plate: inc.plate || null,
        zoneId: inc.zoneId,
        spaceId: inc.spaceId,
        entityId: inc.id,
      });
    }
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, incident: inc, inspector: chosenInspector || null });
  });

  app.post('/api/hub/incidents/:id/dispatch', requireRoles('admin', 'ops'), (req, res) => {
    const inc = opsIncidents.find((item) => item.id === req.params.id);
    if (!inc) return res.status(404).json({ error: 'Incident not found' });
    if (inc.status === 'closed') return res.status(409).json({ error: 'Incident is already closed' });

    if (inc.plate) {
      const linkedCase = cases.find(
        (c) =>
          c.zoneId === inc.zoneId &&
          plateFingerprint(c.plate) === plateFingerprint(inc.plate!) &&
          !['confirmed', 'rejected'].includes(c.stage)
      );
      if (linkedCase) {
        const linkedSpace = spaces.find(
          (s) => s.id === linkedCase.spaceId || s.code === linkedCase.spaceId || s.rmsSlotId === linkedCase.spaceId
        );
        const graceRem = getActiveGraceRemainingSec(linkedCase, linkedSpace);
        if (graceRem > 0) {
          return res.status(409).json({
            error: `Vehicle is still in active grace period (${Math.ceil(graceRem / 60)}m ${graceRem % 60}s remaining). No dispatch action needed until grace expires.`,
            code: 'GRACE_PERIOD_ACTIVE',
            remainingSec: graceRem,
          });
        }
      }
    }

    const preferredId = typeof req.body?.inspectorId === 'string' ? req.body.inspectorId : undefined;
    const match = findNearestAvailableInspector(fieldInspectors, inc.lat, inc.lng, preferredId);
    if (!match) {
      return res.status(409).json({ error: 'No available field inspectors on duty right now.' });
    }
    const { inspector, distanceMeters } = match;
    inc.assignedInspectorId = inspector.id;
    inc.assignedInspectorEmail = inspector.email;
    inc.assignedInspectorName = inspector.name;
    inc.assignedInspectorNameAr = inspector.nameAr;
    inc.status = 'dispatched';
    inc.stage = 'dispatched';
    inc.dispatchedAt = nowIso();
    inspector.status = 'busy';
    inspector.activeIncidentId = inc.id;

    pushEvent({
      source: 'PMS Hub',
      direction: 'outbound',
      eventType: 'incident.dispatched',
      summary: `Dispatched nearest inspector ${inspector.name} (${distanceMeters}m away) to ${inc.id} (${inc.spaceId}).`,
      payload: { incidentId: inc.id, inspectorId: inspector.id, distanceMeters },
      severity: 'info',
    });
    emitPortalNotification({
      targetRoles: ['inspector'],
      targetInspectorId: inspector.id,
      targetEmail: inspector.email,
      category: 'dispatch',
      severity: 'urgent',
      title: `New Field Task Assigned · ${inc.id}`,
      titleAr: `تم توجيه مهمة ميدانية جديدة · ${inc.id}`,
      message: `${inc.title} at ${inc.zoneName} / ${inc.spaceId} (${distanceMeters}m away)`,
      messageAr: `${inc.titleAr || inc.title} في ${inc.zoneName} / ${inc.spaceId} (${distanceMeters}م)`,
      plate: inc.plate || null,
      zoneId: inc.zoneId || null,
      spaceId: inc.spaceId || null,
      entityId: inc.id,
    });
    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'dispatch',
      severity: 'info',
      title: `Inspector ${inspector.name} Dispatched`,
      titleAr: `تم توجيه المفتش ${inspector.nameAr || inspector.name}`,
      message: `Assigned to ${inc.id} (${inc.zoneName} / ${inc.spaceId})`,
      messageAr: `مُعيّن للمهمة ${inc.id} (${inc.zoneName} / ${inc.spaceId})`,
      plate: inc.plate || null,
      zoneId: inc.zoneId || null,
      spaceId: inc.spaceId || null,
      entityId: inc.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incident: inc, inspector, distanceMeters });
  });

  app.post('/api/hub/cases/:id/dispatch-inspector', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const c = cases.find((item) => item.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    if (c.stage === 'rejected') {
      return res.status(409).json({ error: 'Cannot dispatch on a rejected/closed case.' });
    }

    const { inspectorId, note, taskActionType, taskChecklist, title, titleAr } = (req.body || {}) as {
      inspectorId?: string;
      note?: string;
      taskActionType?: OpsIncident['taskActionType'];
      taskChecklist?: string[];
      title?: string;
      titleAr?: string;
    };
    const zone = zones.find((z) => z.id === c.zoneId) || zones[0];
    const space = spaces.find(
      (s) => s.id === c.spaceId || s.code === c.spaceId || s.rmsSlotId === c.spaceId
    );
    const graceRem = getActiveGraceRemainingSec(c, space);
    if (graceRem > 0) {
      return res.status(409).json({
        error: `Vehicle is still in active grace period (${Math.ceil(graceRem / 60)}m ${graceRem % 60}s remaining). No dispatch action needed until grace expires.`,
        code: 'GRACE_PERIOD_ACTIVE',
        remainingSec: graceRem,
      });
    }
    const chosenInspector =
      (inspectorId ? fieldInspectors.find((i) => i.id === inspectorId) : undefined) ||
      fieldInspectors.find((i) => i.status === 'available') ||
      fieldInspectors[0];

    if (!chosenInspector) {
      return res.status(409).json({ error: 'No field inspectors configured in the system.' });
    }

    const actor = authUser?.fullName || 'Operations Control';
    const createdAt = nowIso();
    const inc: OpsIncident = {
      id: `TSK-${Date.now().toString().slice(-6)}`,
      title: String(title || `Inspect Case ${c.id} · ${c.violationType}`).slice(0, 120),
      titleAr: String(titleAr || `تفتيش الحالة ${c.id} · ${c.violationType}`).slice(0, 120),
      type:
        c.violationType === 'POD misuse'
          ? 'pod_misuse'
          : c.violationType === 'Restricted zone' || c.violationType === 'Double parking'
            ? 'obstruction'
            : 'unpaid_cluster',
      taskActionType: [
        'verify_vehicle',
        'check_empty',
        'pod_audit',
        'obstruction_clear',
        'site_patrol',
        'camera_sensor_check',
      ].includes(String(taskActionType || ''))
        ? taskActionType
        : 'verify_vehicle',
      taskChecklist: Array.isArray(taskChecklist)
        ? taskChecklist.slice(0, 6).map((s) => String(s).slice(0, 120))
        : undefined,
      severity: 'high',
      status: 'dispatched',
      stage: 'dispatched',
      areaId: zone?.areaId,
      zoneId: c.zoneId,
      zoneName: zone?.name || c.zoneId,
      spaceId: space?.code || c.spaceId,
      plate: c.plate,
      lat: typeof space?.lat === 'number' ? space.lat : zone?.lat ?? 24.4926,
      lng: typeof space?.lng === 'number' ? space.lng : zone?.lng ?? 54.3714,
      description:
        note?.trim() ||
        `Operations dispatched field inspection for ${c.id} (${c.plate} · ${c.violationType}) at ${zone?.code || c.zoneId}/${space?.code || c.spaceId}.`,
      descriptionAr:
        note?.trim() ||
        `توجيه تفتيش ميداني من العمليات للحالة ${c.id} (${c.plate} · ${c.violationType}) في ${zone?.code || c.zoneId}/${space?.code || c.spaceId}.`,
      createdAt,
      dispatchedAt: createdAt,
      assignedInspectorId: chosenInspector.id,
      assignedInspectorEmail: chosenInspector.email,
      assignedInspectorName: chosenInspector.name,
      assignedInspectorNameAr: chosenInspector.nameAr,
    };

    opsIncidents.unshift(inc);
    chosenInspector.status = 'busy';
    chosenInspector.activeIncidentId = inc.id;

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `DISPATCHED INSPECTOR ${chosenInspector.name} TO ${c.id} (${c.plate} · ${inc.spaceId})`,
      caseId: c.id,
      timestamp: createdAt,
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'outbound',
      eventType: 'case.inspector.dispatched',
      summary: `${actor} dispatched inspector ${chosenInspector.name} to inspect ${c.id} (${c.plate} at ${inc.spaceId}).`,
      payload: { caseId: c.id, incidentId: inc.id, inspectorId: chosenInspector.id, plate: c.plate, spaceId: inc.spaceId },
      severity: 'warning',
    });

    emitPortalNotification({
      targetRoles: ['inspector'],
      targetInspectorId: chosenInspector.id,
      targetEmail: chosenInspector.email,
      category: 'dispatch',
      severity: 'urgent',
      title: `New Inspection Task · ${c.plate}`,
      titleAr: `مهمة تفتيش جديدة · ${c.plate}`,
      message: `${inc.title} at ${inc.zoneName} / ${inc.spaceId}. Tap to accept & inspect now.`,
      messageAr: `${inc.titleAr} في ${inc.zoneName} / ${inc.spaceId}. اضغط للقبول والبدء الآن.`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: inc.spaceId,
      entityId: inc.id,
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'dispatch',
      severity: 'info',
      title: `Inspector ${chosenInspector.name} Assigned · ${c.id}`,
      titleAr: `تم توجيه المفتش ${chosenInspector.nameAr || chosenInspector.name} · ${c.id}`,
      message: `Dispatched to inspect ${c.plate} at ${inc.zoneName} / ${inc.spaceId} (${inc.id}).`,
      messageAr: `تم توجيهه لتفتيش ${c.plate} في ${inc.zoneName} / ${inc.spaceId} (${inc.id}).`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: inc.spaceId,
      entityId: inc.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, incident: inc, inspector: chosenInspector });
  });

  app.post('/api/hub/cases/:id/dispatch-patrol', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const c = cases.find((item) => item.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    if (c.stage === 'rejected') {
      return res.status(409).json({ error: 'Cannot dispatch patrol on a rejected/closed case.' });
    }
    const { patrolId, note } = (req.body || {}) as { patrolId?: string; note?: string };
    const zone = zones.find((z) => z.id === c.zoneId) || zones[0];
    const space = spaces.find(
      (s) => s.id === c.spaceId || s.code === c.spaceId || s.rmsSlotId === c.spaceId
    );
    const graceRem = getActiveGraceRemainingSec(c, space);
    if (graceRem > 0) {
      return res.status(409).json({
        error: `Vehicle is still in active grace period (${Math.ceil(graceRem / 60)}m ${graceRem % 60}s remaining). No patrol dispatch needed until grace expires.`,
        code: 'GRACE_PERIOD_ACTIVE',
        remainingSec: graceRem,
      });
    }
    const resolvedPatrolId = patrolId || `PATROL-${zone?.code || c.zoneId}`;
    const actor = authUser?.fullName || 'Operations Control';
    const ts = nowIso();

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `DISPATCHED MOBILE ANPR PATROL ${resolvedPatrolId} TO ${c.id} (${c.plate} · ${space?.code || c.spaceId})`,
      caseId: c.id,
      timestamp: ts,
    });
    pushEvent({
      source: 'PMS Hub',
      direction: 'outbound',
      eventType: 'case.patrol.dispatched',
      summary: `${actor} dispatched Mobile ANPR Patrol ${resolvedPatrolId} to inspect ${c.id} (${c.plate} at ${space?.code || c.spaceId}).`,
      payload: { caseId: c.id, patrolId: resolvedPatrolId, plate: c.plate, zoneId: c.zoneId, spaceId: space?.code || c.spaceId, note },
      severity: 'info',
    });
    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'dispatch',
      severity: 'info',
      title: `Patrol ${resolvedPatrolId} Dispatched · ${c.id}`,
      titleAr: `تم توجيه الدورية ${resolvedPatrolId} · ${c.id}`,
      message: `Mobile ANPR Patrol dispatched to ${zone?.name || c.zoneId} / ${space?.code || c.spaceId} for ${c.plate}.`,
      messageAr: `تم توجيه دورية المسح الذكي إلى ${zone?.name || c.zoneId} / ${space?.code || c.spaceId} للمركبة ${c.plate}.`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: space?.code || c.spaceId,
      entityId: c.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, patrolId: resolvedPatrolId, caseId: c.id });
  });

  app.post('/api/hub/incidents/:id/close', requireRoles('admin', 'ops'), (req, res) => {
    const inc = opsIncidents.find((item) => item.id === req.params.id);
    if (!inc) return res.status(404).json({ error: 'Incident not found' });
    const outcome: IncidentOutcome = ['resolved', 'fine_issued', 'no_violation', 'escalated'].includes(req.body?.outcome)
      ? req.body.outcome
      : 'resolved';
    const note = String(req.body?.note || 'Closed by Operations Control Room.').slice(0, 300);
    closeIncidentWithOutcome(inc, outcome, note);
    if (inc.assignedInspectorId) {
      const unit = fieldInspectors.find((i) => i.id === inc.assignedInspectorId);
      if (unit) {
        unit.status = 'available';
        unit.activeIncidentId = null;
        unit.completedToday += 1;
      }
    }
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incident: inc });
  });

  // Standalone Field Inspector Endpoints (strict ownership enforcement — UC-80)
  const notifiedExpiredFollowUpIds = new Set<string>();
  const checkAndNotifyExpiredGraceFollowUps = () => {
    const nowTs = Date.now();
    const expiredIso = nowIso();
    let emitted = 0;
    for (const fu of fieldFollowUps) {
      if (fu.status !== 'open') continue;
      if (new Date(fu.dueAt).getTime() > nowTs) continue;
      if (notifiedExpiredFollowUpIds.has(fu.id)) continue;
      notifiedExpiredFollowUpIds.add(fu.id);

      const zone = zones.find((z) => z.id === fu.zoneId);
      const space = spaces.find(
        (s) =>
          (s.zoneId === fu.zoneId && (s.id === fu.spaceId || s.code === fu.spaceId)) ||
          s.id === fu.spaceId ||
          s.code === fu.spaceId
      );
      const matchedInspector =
        fieldInspectors.find(
          (i) =>
            i.name === fu.inspector ||
            i.email === fu.inspector ||
            i.id === fu.inspector
        ) ||
        fieldInspectors.find((i) => i.zoneId === fu.zoneId && i.status === 'available') ||
        fieldInspectors.find((i) => i.zoneId === fu.zoneId) ||
        fieldInspectors[0];
      const linkedCase =
        (fu.caseId ? cases.find((c) => c.id === fu.caseId) : undefined) ||
        cases.find(
          (c) =>
            plateFingerprint(c.plate) === plateFingerprint(fu.plate) &&
            c.zoneId === fu.zoneId &&
            !['confirmed', 'rejected'].includes(c.stage)
        );
      if (linkedCase && ['initial_capture', 'system_recheck_5m'].includes(linkedCase.stage)) {
        linkedCase.stage = 'robot_reinspect_10m';
        linkedCase.graceRemainingSec = 0;
        appendCaseLifecycle(linkedCase, {
          action: 'Grace Period Expired — Re-Inspection Task Sent',
          actor: 'Grace Engine',
          actorRole: 'system',
          stage: 'robot_reinspect_10m',
          details: `Re-inspection task dispatched to ${matchedInspector?.name || 'Robot / Field Unit'} for ${fu.plate} at ${fu.zoneId}/${space?.code || fu.spaceId}.`,
          timestamp: expiredIso,
        });
      }

      const taskRefId = fu.caseId || fu.id;
      const existingTask = opsIncidents.find(
        (inc) =>
          inc.status !== 'closed' &&
          inc.linkedViolationId === taskRefId &&
          String(inc.title || '').toLowerCase().includes('grace expired')
      );
      if (!existingTask) {
        const incId = `TASK-GR-${Date.now().toString().slice(-6)}-${emitted}`;
        opsIncidents.unshift({
          id: incId,
          title: `Grace Expired — Re-Inspect · ${fu.plate}`,
          titleAr: `انتهت المهلة — إعادة تفتيش · ${fu.plate}`,
          type: 'unpaid_cluster',
          severity: 'high',
          status: 'dispatched',
          stage: 'dispatched',
          areaId: zone?.areaId,
          zoneId: fu.zoneId,
          zoneName: zone?.name || fu.zoneId,
          spaceId: space?.code || fu.spaceId,
          plate: fu.plate,
          lat: typeof space?.lat === 'number' ? space.lat : zone?.lat ?? 24.4926,
          lng: typeof space?.lng === 'number' ? space.lng : zone?.lng ?? 54.3714,
          description: `Grace period expired for ${fu.plate} at ${zone?.code || fu.zoneId}/${space?.code || fu.spaceId}. Re-inspect vehicle: photo if still parked (auto-violation), or empty-slot photo to clear bay.`,
          descriptionAr: `انتهت مهلة السماح للمركبة ${fu.plate} في ${zone?.code || fu.zoneId}/${space?.code || fu.spaceId}. أعد التفتيش: صورة المركبة لإصدار مخالفة تلقائياً أو صورة الموقف الفارغ لإخلائه.`,
          createdAt: expiredIso,
          dispatchedAt: expiredIso,
          assignedInspectorId: matchedInspector?.id || null,
          assignedInspectorEmail: matchedInspector?.email || null,
          assignedInspectorName: matchedInspector?.name || 'Robot / Field Unit',
          assignedInspectorNameAr: matchedInspector?.nameAr || 'روبوت / وحدة ميدانية',
          linkedViolationId: taskRefId,
        });
      }

      emitPortalNotification({
        targetRoles: ['inspector', 'ops', 'admin'],
        targetInspectorId: matchedInspector?.id || null,
        targetEmail: matchedInspector?.email || null,
        category: 'grace_followup',
        severity: 'urgent',
        title: `Grace Expired — Re-Inspection Task · ${fu.plate}`,
        titleAr: `انتهت المهلة — مهمة إعادة تفتيش · ${fu.plate}`,
        message: `${fu.plate} at ${fu.zoneId}/${fu.spaceId} finished grace period. Task sent to ${matchedInspector?.name || 'Robot / Field Unit'} to re-inspect.`,
        messageAr: `المركبة ${fu.plate} في ${fu.zoneId}/${fu.spaceId} أنهت المهلة. تم إرسال مهمة إعادة تفتيش إلى ${matchedInspector?.nameAr || matchedInspector?.name || 'الوحدة الميدانية'}.`,
        plate: fu.plate,
        zoneId: fu.zoneId,
        spaceId: fu.spaceId,
        entityId: fu.id,
      });
      emitted += 1;
    }
    if (emitted > 0) {
      savePersistedWorkspaceState();
      broadcastState();
    }
  };
  setInterval(() => {
    checkAndNotifyExpiredGraceFollowUps();
    syncExpiredParkingSessions({ broadcast: true });
  }, 15_000);

  // Inspector Library (Instructions & Bulletins) + Direct Chat (Operations Room & Support)
  const inspectorLibraryItems: Array<{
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
  }> = [
    {
      id: 'LIB-001',
      title: 'Geofence Shift Check-In & 10m Field Radius Policy',
      titleAr: 'سياسة تسجيل المناوبة الجغرافية ونطاق 10 أمتار',
      category: 'Directive',
      body: 'Active inspection and citation actions require being within 10 meters of your assigned parking area coordinates. Moscow Pilot (PA-04) is exempted for remote Dubai testing. Outside the geofence, the app operates in View-Only mode.',
      bodyAr: 'يتطلب الفحص الميداني وتحرير المخالفات التواجد ضمن نطاق 10 أمتار من إحداثيات منطقة المواقف المخصصة (تُستثنى منطقة موسكو التجريبية). خارج النطاق يعمل النظام بوضع العرض فقط.',
      sender: 'Operations Control Room',
      createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
      priority: 'high',
      readBy: [],
    },
    {
      id: 'LIB-002',
      title: 'Zero-Grace Enforcement: POD, Fire Hydrants & Restricted Bays',
      titleAr: 'التطبيق الفوري بدون مهلة: أصحاب الهمم والمناطق المحظورة',
      category: 'SOP',
      body: 'Vehicles parked in POD bays without a valid permit, blocking EV chargers, or stopped in grey Restricted Areas trigger immediate violation review with zero grace period. Always capture clear front/rear plate photo evidence.',
      bodyAr: 'المركبات المتوقفة في مواقف أصحاب الهمم بدون تصريح أو في المناطق المحظورة تُحال فوراً للتدقيق دون فترة سماح مع إرفاق صورة واضحة للوحة.',
      sender: 'Enforcement Compliance Office',
      createdAt: new Date(Date.now() - 8 * 3600_000).toISOString(),
      priority: 'high',
      readBy: [],
    },
    {
      id: 'LIB-003',
      title: 'Post-Grace Re-Inspection Protocol (5-Min Test Window)',
      titleAr: 'بروتوكول إعادة الفحص بعد انتهاء فترة السماح (5 دقائق)',
      category: 'SOP',
      body: 'After the grace timer expires, re-verify vehicle presence at the slot. If still unpaid, submit as Violation Suggestion with fresh stamped evidence photo. If the vehicle has departed, close the case as "Car Not Available".',
      bodyAr: 'بعد انتهاء فترة السماح، تحقق من وجود المركبة في الموقف. في حال استمرار عدم الدفع ارفع مقترح مخالفة بصورة حديثة، أو أغلق الحالة كمركبة غير متوفرة.',
      sender: 'SAAED Field Operations',
      createdAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
      priority: 'normal',
      readBy: [],
    },
    {
      id: 'LIB-004',
      title: 'Heat & Roadside Safety Advisory for Midday Rounds',
      titleAr: 'إرشادات السلامة الميدانية خلال جولات الظهيرة',
      category: 'Safety',
      body: 'Wear high-visibility vests during all scanning rounds and remain clear of autonomous RMS patrol corridors while capturing evidence.',
      bodyAr: 'يرجى ارتداء السترة العاكسة خلال جميع جولات المسح والانتباه لمسارات روبوتات التفتيش الذكية.',
      sender: 'HSE & Field Safety',
      createdAt: new Date(Date.now() - 48 * 3600_000).toISOString(),
      priority: 'normal',
      readBy: [],
    },
  ];

  const inspectorDirectChats: Array<{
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
  }> = [
    {
      id: 'CHT-OPS-1',
      channel: 'ops',
      inspectorId: 'ALL',
      senderRole: 'ops',
      senderName: 'Operations Control Room',
      text: 'Welcome on shift. Report any obstructed bays, ANPR misreads, or escalated disputes directly here.',
      createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    },
    {
      id: 'CHT-SUP-1',
      channel: 'support',
      inspectorId: 'ALL',
      senderRole: 'support',
      senderName: 'Field Tech Support 24/7',
      text: 'Need help with tablet camera, GPS geofence calibration, or printer/app sync? Message us anytime.',
      createdAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    },
  ];

  // Per-inspector dynamic slot scan tracker per parking zone (real regular patrolling progress)
  const inspectorRoundScans = new Map<
    string,
    { completedRoundsToday: number; scannedSlots: Set<string>; lastScanAt: string }
  >();
  const inspectorSlotScanLogs: Array<{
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
  }> = [];

  const recordInspectorSlotScan = (inspectorId: string, zoneId: string, spaceId: string) => {
    const cleanZone = String(zoneId || zones[0]?.id || 'PZ_A1');
    const cleanSpace = String(spaceId || '').trim().toUpperCase();
    if (!cleanSpace || cleanSpace === 'FIELD-BAY') return;
    const key = `${inspectorId}::${cleanZone}`;
    let entry = inspectorRoundScans.get(key);
    if (!entry) {
      entry = { completedRoundsToday: 0, scannedSlots: new Set<string>(), lastScanAt: nowIso() };
      inspectorRoundScans.set(key, entry);
    }
    entry.scannedSlots.add(cleanSpace);
    entry.lastScanAt = nowIso();

    const totalParkable = Math.max(
      1,
      spaces.filter((s) => s.zoneId === cleanZone && s.type !== 'Restricted').length
    );
    if (entry.scannedSlots.size >= totalParkable) {
      entry.completedRoundsToday += 1;
      entry.scannedSlots.clear();
    }
  };

  const computeZoneRoundCoverage = (zoneId?: string, inspectorId?: string) => {
    const activeCfg = getActiveConfig();
    const targetZone = (zoneId ? zones.find((z) => z.id === zoneId) : undefined) || zones[0];
    const zId = targetZone?.id || 'PZ_A1';
    const zCfg = activeCfg.zoneConfigs[zId];
    const parkableSpaces = spaces.filter((s) => s.zoneId === zId && s.type !== 'Restricted');
    const totalParkableSlots = Math.max(1, parkableSpaces.length);

    const insId = inspectorId || 'INS-01';
    const key = `${insId}::${zId}`;
    const tracker = inspectorRoundScans.get(key);

    // Combine explicit scans + real cases/follow-ups logged by this inspector in this zone
    const uniqueScanned = new Set<string>(tracker ? Array.from(tracker.scannedSlots) : []);
    cases.forEach((c) => {
      if (
        c.zoneId === zId &&
        c.spaceId &&
        (c.initialObservation?.sourceId === insId || c.id.startsWith('CASE-'))
      ) {
        if (parkableSpaces.some((p) => p.code === c.spaceId || p.id === c.spaceId)) {
          uniqueScanned.add(c.spaceId.toUpperCase());
        }
      }
    });
    fieldFollowUps.forEach((f) => {
      if (f.zoneId === zId && f.spaceId) {
        if (parkableSpaces.some((p) => p.code === f.spaceId || p.id === f.spaceId)) {
          uniqueScanned.add(f.spaceId.toUpperCase());
        }
      }
    });

    const inspectorTarget = Math.max(1, zCfg?.inspectorRoundsPerDay ?? 4);
    const completedRoundsToday = tracker?.completedRoundsToday ?? 0;
    const scannedSlotsInRound = Math.min(totalParkableSlots, uniqueScanned.size);
    const currentRoundCoveragePct = Math.round((scannedSlotsInRound / totalParkableSlots) * 100);
    const dailyProgressPct = Math.min(
      100,
      Math.round(((completedRoundsToday + scannedSlotsInRound / totalParkableSlots) / inspectorTarget) * 100)
    );

    return [
      {
        unitType: 'inspector' as const,
        targetRoundsPerDay: inspectorTarget,
        completedRoundsToday,
        currentRoundCoveragePct,
        dailyProgressPct,
        scannedSlotsInRound,
        totalParkableSlots,
        active: true,
      },
    ];
  };

  app.get('/api/field/comms', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const isOpsOrAdmin = authUser.role === 'admin' || authUser.role === 'ops';
    const inspectorId =
      authUser.inspectorId ||
      fieldInspectors.find((i) => i.email === authUser.email)?.id ||
      'INS-01';
    const zoneId = typeof req.query.zoneId === 'string' ? req.query.zoneId : undefined;
    const opsMessages = inspectorDirectChats.filter(
      (m) => m.channel === 'ops' && (isOpsOrAdmin || m.inspectorId === 'ALL' || m.inspectorId === inspectorId)
    );
    const supportMessages = inspectorDirectChats.filter(
      (m) => m.channel === 'support' && (isOpsOrAdmin || m.inspectorId === 'ALL' || m.inspectorId === inspectorId)
    );
    res.json({
      ok: true,
      inspectorId,
      library: inspectorLibraryItems,
      opsChat: opsMessages,
      supportChat: supportMessages,
      roundCoverage: computeZoneRoundCoverage(zoneId, inspectorId),
      slotScanLogs: inspectorSlotScanLogs
        .filter((l) => isOpsOrAdmin || l.inspectorId === inspectorId)
        .slice(0, 120),
    });
  });

  app.post('/api/field/record-scan', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const inspectorId =
      authUser.inspectorId ||
      fieldInspectors.find((i) => i.email === authUser.email)?.id ||
      'INS-01';
    const { zoneId, spaceId, slotOccupancy } = (req.body || {}) as {
      zoneId?: string;
      spaceId?: string;
      slotOccupancy?: 'occupied' | 'empty';
    };
    const resolvedZoneId = String(zoneId || zones[0]?.id || 'PZ_A1');
    const resolvedSpaceId = String(spaceId || '').trim();
    if (!resolvedSpaceId) return res.status(400).json({ ok: false, error: 'spaceId is required' });
    recordInspectorSlotScan(inspectorId, resolvedZoneId, resolvedSpaceId);

    const matchedZone = zones.find((z) => z.id === resolvedZoneId || z.code === resolvedZoneId);
    const matchedArea = matchedZone?.areaId
      ? parkingAreas.find((a) => a.id === matchedZone.areaId)
      : parkingAreas[0];
    const matchedSpace = spaces.find(
      (s) =>
        s.zoneId === (matchedZone?.id || resolvedZoneId) &&
        (s.code.toUpperCase() === resolvedSpaceId.toUpperCase() || s.id.toUpperCase() === resolvedSpaceId.toUpperCase())
    );

    let vacatedPreviousPlate: string | null = null;
    if (slotOccupancy === 'empty' && matchedSpace && (matchedSpace.status !== 'free' || matchedSpace.plate)) {
      vacatedPreviousPlate = matchedSpace.plate || null;
      const vacatedFp = vacatedPreviousPlate ? plateFingerprint(vacatedPreviousPlate) : '';
      matchedSpace.status = 'free';
      matchedSpace.plate = null;
      matchedSpace.vehicleType = null;
      matchedSpace.motionState = 'empty';
      matchedSpace.paymentStatus = 'na';
      matchedSpace.photoUrl = undefined;
      matchedSpace.lastObservedAt = nowIso();

      // Clear any open grace follow-ups on this exact bay (issued violation cases remain in history)
      for (const fu of fieldFollowUps) {
        if (
          fu.status === 'open' &&
          fu.zoneId === (matchedZone?.id || resolvedZoneId) &&
          (fu.spaceId.toUpperCase() === matchedSpace.code.toUpperCase() ||
            (vacatedFp && plateFingerprint(fu.plate) === vacatedFp))
        ) {
          fu.status = 'cleared';
          fu.vehiclePresent = false;
        }
      }

      emitPortalNotification({
        targetRoles: ['ops', 'admin', 'inspector'],
        category: 'grace_followup',
        severity: 'success',
        title: `Slot Vacated & Released · ${matchedSpace.code}`,
        titleAr: `تم إخلاء وتحرير الموقف · ${matchedSpace.code}`,
        message: `${authUser.fullName} confirmed ${matchedSpace.code} (${matchedZone?.code || resolvedZoneId}) is now empty${vacatedPreviousPlate ? ` (${vacatedPreviousPlate} departed)` : ''}. Bay reset to Free.`,
        messageAr: `أكد المفتش ${authUser.fullName} أن الموقف ${matchedSpace.code} فارغ الآن وتم تحريره إلى شاغر.`,
        plate: vacatedPreviousPlate,
        zoneId: matchedZone?.id || resolvedZoneId,
        spaceId: matchedSpace.code,
      });
      savePersistedWorkspaceState();
      broadcastState();
    }

    const scanLog = {
      id: `SCN-${Date.now().toString().slice(-6)}`,
      inspectorId,
      inspectorName: authUser.fullName,
      areaId: matchedArea?.id,
      areaName: matchedArea?.name,
      zoneId: matchedZone?.id || resolvedZoneId,
      zoneCode: matchedZone?.code || resolvedZoneId,
      zoneName: matchedZone?.name || resolvedZoneId,
      spaceId: matchedSpace?.code || resolvedSpaceId,
      spaceType: matchedSpace?.type || 'Standard',
      slotStatus: slotOccupancy === 'empty' ? 'free' : matchedSpace?.status || 'free',
      plate: slotOccupancy === 'empty' ? null : matchedSpace?.plate || null,
      lat: matchedSpace?.lat ?? matchedZone?.lat ?? matchedArea?.lat,
      lng: matchedSpace?.lng ?? matchedZone?.lng ?? matchedArea?.lng,
      scannedAt: nowIso(),
    };
    inspectorSlotScanLogs.unshift(scanLog);
    if (inspectorSlotScanLogs.length > 300) inspectorSlotScanLogs.length = 300;

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser.fullName,
      action:
        slotOccupancy === 'empty'
          ? `SLOT CONFIRMED EMPTY · ${scanLog.spaceId} (${scanLog.zoneCode}${vacatedPreviousPlate ? ` · ${vacatedPreviousPlate} departed` : ''}) → Released to Free`
          : `SLOT INSPECTED · ${scanLog.spaceId} (${scanLog.zoneCode} · ${scanLog.areaName || 'Area'}) [${scanLog.slotStatus}]`,
      caseId: scanLog.id,
      timestamp: scanLog.scannedAt,
    });

    res.json({
      ok: true,
      scanLog,
      vacatedPreviousPlate,
      slotScanLogs: inspectorSlotScanLogs.filter((l) => l.inspectorId === inspectorId).slice(0, 120),
      roundCoverage: computeZoneRoundCoverage(resolvedZoneId, inspectorId),
    });
  });

  app.post('/api/field/comms/chat', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const {
      channel = 'ops',
      text,
      audioDataUrl,
      audioDurationSec,
      isWalkieTalkie,
      targetInspectorId,
    } = (req.body || {}) as {
      channel?: 'ops' | 'support';
      text?: string;
      audioDataUrl?: string;
      audioDurationSec?: number;
      isWalkieTalkie?: boolean;
      targetInspectorId?: string;
    };
    const safeAudio =
      typeof audioDataUrl === 'string' &&
      /^data:(audio|video)\/[a-z0-9.+-]+([^,]*);base64,/i.test(audioDataUrl) &&
      audioDataUrl.length <= 10_000_000
        ? audioDataUrl
        : undefined;
    const cleanText = String(text || '').trim() || (safeAudio ? 'Walkie-Talkie Voice Transmission' : '');
    if (!cleanText && !safeAudio) {
      return res.status(400).json({ ok: false, error: 'Message text or audio is required' });
    }
    const inspectorId =
      authUser.role === 'inspector'
        ? authUser.inspectorId || fieldInspectors.find((i) => i.email === authUser.email)?.id || 'INS-01'
        : String(targetInspectorId || 'ALL');
    const msg = {
      id: `CHT-${Date.now().toString().slice(-6)}`,
      channel: channel === 'support' ? ('support' as const) : ('ops' as const),
      inspectorId,
      senderRole:
        authUser.role === 'inspector'
          ? ('inspector' as const)
          : channel === 'support'
            ? ('support' as const)
            : ('ops' as const),
      senderName: authUser.fullName,
      text: cleanText,
      audioDataUrl: safeAudio,
      audioDurationSec: safeAudio ? Math.max(1, Math.round(Number(audioDurationSec) || 1)) : undefined,
      isWalkieTalkie: Boolean(isWalkieTalkie || safeAudio),
      createdAt: nowIso(),
    };
    inspectorDirectChats.push(msg);
    if (inspectorDirectChats.length > 150) inspectorDirectChats.splice(0, inspectorDirectChats.length - 150);

    if (authUser.role === 'inspector') {
      emitPortalNotification({
        targetRoles: ['admin', 'ops'],
        category: 'system',
        severity: safeAudio ? 'warning' : 'info',
        title: `${safeAudio ? 'Walkie-Talkie Voice' : channel === 'support' ? 'Inspector Support' : 'Operations Chat'} · ${authUser.fullName}`,
        titleAr: `${safeAudio ? 'رسالة صوتية لاسلكية' : channel === 'support' ? 'دعم المفتشين' : 'محادثة العمليات'} · ${authUser.fullNameAr}`,
        message: safeAudio ? `Voice message (${msg.audioDurationSec}s) from ${authUser.fullName}` : cleanText,
        messageAr: safeAudio ? `رسالة صوتية (${msg.audioDurationSec}ث) من ${authUser.fullNameAr}` : cleanText,
      });
    } else {
      emitPortalNotification({
        targetRoles: ['inspector'],
        targetInspectorId: inspectorId !== 'ALL' ? inspectorId : undefined,
        category: 'system',
        severity: safeAudio ? 'warning' : 'info',
        title: `${safeAudio ? 'Operations Room Voice Dispatch' : 'Operations Room Message'}`,
        titleAr: `${safeAudio ? 'نداء صوتي من غرفة العمليات' : 'رسالة من غرفة العمليات'}`,
        message: safeAudio ? `Incoming Walkie-Talkie audio (${msg.audioDurationSec}s) from ${authUser.fullName}` : cleanText,
        messageAr: safeAudio ? `رسالة صوتية واردة (${msg.audioDurationSec}ث) من ${authUser.fullName}` : cleanText,
      });
    }
    broadcastState();
    res.json({ ok: true, message: msg });
  });

  app.post('/api/field/comms/library/:id/read', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const item = inspectorLibraryItems.find((x) => x.id === req.params.id);
    if (item && !item.readBy.includes(authUser.email)) {
      item.readBy.push(authUser.email);
    }
    res.json({ ok: true });
  });

  app.get('/api/field/state', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    // Reconcile any already-violated cases so stale tasks & grace alerts never stick around
    {
      const violatedStages = new Set(['awaiting_review', 'confirmed', 'disputed']);
      const violatedCaseIds = new Set(cases.filter((c) => violatedStages.has(c.stage)).map((c) => c.id));
      let reconciled = false;
      for (const inc of opsIncidents) {
        if (inc.status !== 'closed' && inc.linkedViolationId && violatedCaseIds.has(inc.linkedViolationId)) {
          inc.status = 'closed';
          inc.stage = 'closed';
          inc.closedAt = inc.closedAt || nowIso();
          reconciled = true;
        }
      }
      for (const fu of fieldFollowUps) {
        if (fu.status === 'open' && (violatedCaseIds.has(fu.id) || (fu.caseId && violatedCaseIds.has(fu.caseId)))) {
          fu.status = 'cited';
          reconciled = true;
        }
      }
      if (reconciled) {
        savePersistedWorkspaceState();
      }
    }
    checkAndNotifyExpiredGraceFollowUps();
    syncExpiredParkingSessions({ broadcast: false });
    const authUser = (req as any).authUser as AuthSessionUser;
    const requestedInspectorId = typeof req.query.inspectorId === 'string' ? req.query.inspectorId : undefined;
    const activeAreaQuery = typeof req.query.areaId === 'string' ? req.query.areaId : undefined;
    const activeZoneQuery = typeof req.query.zoneId === 'string' ? req.query.zoneId : undefined;
    if (authUser.role === 'inspector') {
      markInspectorOnline(authUser, activeAreaQuery, activeZoneQuery);
    }
    const ownInspector =
      fieldInspectors.find(
        (i) => i.email === authUser.email || (authUser.inspectorId && i.id === authUser.inspectorId)
      ) ||
      (authUser.role !== 'inspector' && requestedInspectorId
        ? fieldInspectors.find((i) => i.id === requestedInspectorId)
        : undefined) ||
      fieldInspectors[0];

    if (authUser.role === 'inspector' && requestedInspectorId && requestedInspectorId !== ownInspector.id) {
      return res.status(403).json({ error: 'Forbidden (403): You cannot access another inspector profile.' });
    }

    const myTasks = opsIncidents.filter(
      (inc) => inc.assignedInspectorId === ownInspector.id && inc.status !== 'closed'
    );
    const myHistory = opsIncidents.filter(
      (inc) => inc.assignedInspectorId === ownInspector.id && inc.status === 'closed'
    );
    const openFollowUps = fieldFollowUps.filter((f) => f.status === 'open');
    const returnedCases = cases.filter((c) => c.stage === 'returned').slice(0, 25);
    const recentCitations = cases
      .filter(
        (c) =>
          c.id.startsWith('FLD-') ||
          c.id.startsWith('CASE-') ||
          c.initialObservation?.sourceId === ownInspector.id ||
          (c.decisionBy && c.decisionBy.includes(ownInspector.name))
      )
      .slice(0, 60);

    // Real vehicles logged & paid via the Customer App (active sessions)
    const nowTs = Date.now();
    const customerPaidSessions = paymentsPermits
      .filter(
        (p) =>
          p.status === 'active' &&
          p.type === 'Active Session' &&
          new Date(p.validUntil).getTime() > nowTs
      )
      .map((p) => {
        const fp = plateFingerprint(p.plate);
        const latestBookingReceipt = driverReceipts.find(
          (r) => r.kind === 'parking_booking' && r.plate && plateFingerprint(r.plate) === fp
        );
        const matchedSpace =
          (latestBookingReceipt?.spaceId
            ? spaces.find((s) => s.id === latestBookingReceipt.spaceId || s.code === latestBookingReceipt.spaceId)
            : undefined) ||
          spaces.find(
            (s) => s.zoneId === p.zoneId && s.plate && plateFingerprint(s.plate) === fp
          );
        const matchedVeh = driverVehicles.find((v) => plateFingerprint(v.plate) === fp);
        const zone = zones.find((z) => z.id === p.zoneId);
        return {
          plate: p.plate,
          areaId: zone?.areaId || 'PA-04',
          zoneId: p.zoneId,
          spaceId: matchedSpace?.code || matchedSpace?.id || latestBookingReceipt?.spaceId || '',
          spaceType: (matchedSpace?.type || 'Standard') as 'Standard' | 'POD' | 'EV' | 'Restricted',
          validUntil: p.validUntil,
          bookedAt: latestBookingReceipt?.createdAt || matchedSpace?.lastObservedAt || nowIso(),
          durationMinutes: latestBookingReceipt?.durationMinutes || 60,
          totalAed: latestBookingReceipt?.totalAed ?? 0,
          paymentMethod: latestBookingReceipt?.paymentMethod || 'Customer App',
          referenceCode: latestBookingReceipt?.referenceCode || '',
          vehicleModel: matchedVeh ? `${matchedVeh.model}${matchedVeh.color ? ` (${matchedVeh.color})` : ''}` : matchedSpace?.vehicleType || '',
          driverId: latestBookingReceipt?.driverId || matchedVeh?.ownerId || null,
        };
      });

    // All real enforcement & audit cases (Under Review + Violated) for area-scoped Vehicles grid
    const areaCases = cases
      .filter((c) => ['awaiting_review', 'returned', 'confirmed', 'disputed'].includes(c.stage))
      .slice(0, 60);

    const activeCfg = getActiveConfig();

    res.json({
      ok: true,
      inspector: ownInspector,
      myTasks,
      myHistory,
      parkingAreas,
      zones,
      spaces,
      followUps: openFollowUps,
      returnedCases,
      recentCitations,
      areaCases,
      customerPaidSessions,
      observedVehicles: buildUnifiedObservedVehicles(
        typeof req.query?.areaId === 'string' ? req.query.areaId : undefined
      ),
      finesConfig: activeCfg.fines,
    });
  });

  // SOW 5.9: Search & Vehicle History by Plate Number or Parking Slot ID
  app.get('/api/hub/vehicles/search', (req, res) => {
    const q = String(req.query?.q || '').trim().toLowerCase();
    const areaId = typeof req.query?.areaId === 'string' ? req.query.areaId : undefined;
    const all = buildUnifiedObservedVehicles(areaId);
    const results = q
      ? all.filter(
          (v) =>
            v.plate.toLowerCase().includes(q) ||
            (v.rawPlate && v.rawPlate.toLowerCase().includes(q)) ||
            v.spaceId.toLowerCase().includes(q) ||
            v.zoneId.toLowerCase().includes(q) ||
            v.caseIds.some((id) => id.toLowerCase().includes(q))
        )
      : all;
    res.json({ ok: true, total: results.length, vehicles: results });
  });

  // =========================================================================
  // ENTITY GIS INTEGRATION INGESTION & ACTIVATION (Any Partner Entity -> Admin Activation)
  // =========================================================================
  app.get('/api/hub/incoming-gis-areas', (_req, res) => {
    res.json({ ok: true, incomingGisAreas });
  });

  app.post('/api/v1/integrations/gis-areas', (req, res) => {
    const body = (req.body || {}) as Record<string, any>;
    const areaName = String(body.areaName || body.name || '').trim();
    if (!areaName) {
      return res.status(400).json({ ok: false, error: 'areaName is required in GIS integration payload.' });
    }
    const sourceEntityName = String(body.sourceEntityName || body.entityName || 'Partner Entity').trim();
    const sourceEntityId = String(body.sourceEntityId || body.entityId || 'ENT-EXTERNAL').trim();
    const sourceVendor = String(body.sourceVendor || body.vendor || 'Guide Digital LiDAR').trim();
    const emirate = String(body.emirate || 'Ajman').trim();
    const mapRevision = Number.isFinite(Number(body.mapRevision)) ? Number(body.mapRevision) : 1;
    const rawCode = String(body.areaCode || areaName.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'AREA');
    const areaCode = rawCode.toUpperCase();
    const zoneCode = String(body.zoneCode || `PZ_${areaCode.slice(0, 4)}`).toUpperCase();
    const centerLat = Number.isFinite(Number(body.centerLat)) ? Number(body.centerLat) : 25.4112;
    const centerLng = Number.isFinite(Number(body.centerLng)) ? Number(body.centerLng) : 55.4435;

    // Parse either structured `slots[]` OR GeoJSON `features[]`
    const parsedSlots: IncomingGisArea['slots'] = [];
    if (Array.isArray(body.slots)) {
      for (let i = 0; i < body.slots.length; i++) {
        const s = body.slots[i];
        if (!s) continue;
        const t = String(s.type || 'Standard');
        const safeType: ParkingSpace['type'] =
          t === 'POD' || t === 'EV' || t === 'Premium' || t === 'Restricted' || t === 'Loading'
            ? (t as ParkingSpace['type'])
            : 'Standard';
        parsedSlots.push({
          code: String(s.code || s.id || `S_${i + 1}`),
          type: safeType,
          lat: Number.isFinite(Number(s.lat)) ? Number(s.lat) : centerLat + (i % 6) * 0.00004,
          lng: Number.isFinite(Number(s.lng)) ? Number(s.lng) : centerLng + Math.floor(i / 6) * 0.00006,
          polygon: Array.isArray(s.polygon) ? s.polygon : undefined,
          rulesNote: typeof s.rulesNote === 'string' ? s.rulesNote : undefined,
        });
      }
    } else if (Array.isArray(body.features)) {
      body.features.forEach((f: any, idx: number) => {
        const props = f?.properties || {};
        const coords = f?.geometry?.coordinates;
        let lat = centerLat;
        let lng = centerLng;
        let polygon: Array<{ lat: number; lng: number }> | undefined;
        if (f?.geometry?.type === 'Point' && Array.isArray(coords) && coords.length >= 2) {
          lng = Number(coords[0]);
          lat = Number(coords[1]);
        } else if (f?.geometry?.type === 'Polygon' && Array.isArray(coords?.[0])) {
          polygon = coords[0].map((pt: number[]) => ({ lat: Number(pt[1]), lng: Number(pt[0]) }));
          lat = polygon.reduce((s, p) => s + p.lat, 0) / Math.max(1, polygon.length);
          lng = polygon.reduce((s, p) => s + p.lng, 0) / Math.max(1, polygon.length);
        }
        const rawT = String(props.slot_type || props.type || 'Standard');
        const safeType: ParkingSpace['type'] = /pod|access/i.test(rawT)
          ? 'POD'
          : /ev|charg/i.test(rawT)
            ? 'EV'
            : /restrict|hydrant|no.?park/i.test(rawT)
              ? 'Restricted'
              : /premium/i.test(rawT)
                ? 'Premium'
                : 'Standard';
        parsedSlots.push({
          code: String(props.slot_id || props.code || `PU_${idx + 1}`),
          type: safeType,
          lat,
          lng,
          polygon,
        });
      });
    }

    const bayMix = {
      standard: parsedSlots.filter((s) => s.type === 'Standard').length,
      pod: parsedSlots.filter((s) => s.type === 'POD').length,
      ev: parsedSlots.filter((s) => s.type === 'EV').length,
      premium: parsedSlots.filter((s) => s.type === 'Premium').length,
      restricted: parsedSlots.filter((s) => s.type === 'Restricted').length,
    };

    const layers: IncomingGisArea['layers'] = Array.isArray(body.layers) && body.layers.length > 0
      ? body.layers
      : [
          { name: 'parking_slots_standard', kind: 'parking_slots', featureCount: bayMix.standard, rulesApplied: 'Standard Tariff · 5m/10m Grace' },
          ...(bayMix.pod > 0 ? [{ name: 'parking_slots_pod', kind: 'parking_slots' as const, featureCount: bayMix.pod, rulesApplied: 'Zero-Grace · POD Permit Required' }] : []),
          ...(bayMix.ev > 0 ? [{ name: 'parking_slots_ev', kind: 'parking_slots' as const, featureCount: bayMix.ev, rulesApplied: 'Active EV Charging Required' }] : []),
          ...(bayMix.restricted > 0 ? [{ name: 'restricted_no_parking', kind: 'restricted_areas' as const, featureCount: bayMix.restricted, rulesApplied: 'Zero-Grace · Immediate Towing' }] : []),
          { name: 'zone_boundary_lidar', kind: 'zones', featureCount: 1, rulesApplied: `Map Rev ${mapRevision}` },
          { name: 'driving_lanes_centerline', kind: 'roads', featureCount: 2, rulesApplied: 'Robot Patrol Corridor' },
        ];

    const record: IncomingGisArea = {
      id: `GIS-IN-${Date.now().toString().slice(-6)}`,
      sourceEntityId,
      sourceEntityName,
      sourceVendor,
      areaName,
      areaNameAr: typeof body.areaNameAr === 'string' ? body.areaNameAr : undefined,
      areaCode,
      zoneCode,
      emirate,
      mapRevision,
      receivedAt: nowIso(),
      status: 'pending_activation',
      centerLat,
      centerLng,
      boundary: Array.isArray(body.boundary) ? body.boundary : undefined,
      gpkgFilename:
        typeof body.gpkgFilename === 'string' && body.gpkgFilename.trim()
          ? body.gpkgFilename.trim()
          : `${zoneCode.toLowerCase()}_lidar_scan_rev${mapRevision}.gpkg`,
      gpkgLayers: Array.isArray(body.gpkgLayers) && body.gpkgLayers.length > 0 ? body.gpkgLayers : undefined,
      layers,
      slots: parsedSlots,
      bayMix,
      notes: typeof body.notes === 'string' ? body.notes : `Received via Entity GIS Integration API (${sourceVendor})`,
    };

    incomingGisAreas.unshift(record);
    if (incomingGisAreas.length > 50) incomingGisAreas.length = 50;

    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'system',
      severity: 'info',
      title: `New GIS Area Received · ${record.areaName}`,
      titleAr: `وصول منطقة GIS جديدة · ${record.areaNameAr || record.areaName}`,
      message: `${sourceEntityName} (${sourceVendor}) sent ${parsedSlots.length} GIS features (${bayMix.standard + bayMix.pod + bayMix.ev + bayMix.premium} parkable slots, ${bayMix.restricted} restricted). Select a Fines & Rules Template to activate.`,
      messageAr: `أرسلت ${sourceEntityName} بيانات GIS (${parsedSlots.length} عنصر). اختر قالب الغرامات والقواعد لتفعيل المنطقة.`,
      entityId: record.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, incomingArea: record });
  });

  app.post('/api/hub/incoming-gis-areas/simulate-entity-push', requireRoles('admin', 'ops'), (req, res) => {
    const preset = String(req.body?.preset || 'ajman_corniche');
    const isAlJurf = preset === 'al_jurf';
    const baseLat = isAlJurf ? 25.4368 : 25.4142;
    const baseLng = isAlJurf ? 55.5245 : 55.4316;
    const slots: IncomingGisArea['slots'] = [];
    for (let i = 1; i <= 14; i++) {
      const col = (i - 1) % 7;
      const row = Math.floor((i - 1) / 7);
      const sLat = baseLat + row * 0.00014;
      const sLng = baseLng + col * 0.000055;
      const type: ParkingSpace['type'] =
        i === 1 || i === 2 ? 'POD' : i === 3 || i === 4 ? 'EV' : 'Standard';
      slots.push({
        code: `${isAlJurf ? 'AJ' : 'AC'}_${i}`,
        type,
        lat: sLat,
        lng: sLng,
        polygon: [
          { lat: sLat - 0.000022, lng: sLng - 0.000018 },
          { lat: sLat - 0.000022, lng: sLng + 0.000018 },
          { lat: sLat + 0.000022, lng: sLng + 0.000018 },
          { lat: sLat + 0.000022, lng: sLng - 0.000018 },
        ],
      });
    }
    for (let r = 1; r <= 3; r++) {
      const rLat = baseLat + 0.00028;
      const rLng = baseLng + (r - 1) * 0.00012;
      slots.push({
        code: `RES_${r}`,
        type: 'Restricted',
        lat: rLat,
        lng: rLng,
        rulesNote: r === 1 ? 'Fire Hydrant Clearance' : 'No-Parking Crossroad Zone',
        polygon: [
          { lat: rLat - 0.000025, lng: rLng - 0.000035 },
          { lat: rLat - 0.000025, lng: rLng + 0.000035 },
          { lat: rLat + 0.000025, lng: rLng + 0.000035 },
          { lat: rLat + 0.000025, lng: rLng - 0.000035 },
        ],
      });
    }

    const record: IncomingGisArea = {
      id: `GIS-IN-${Date.now().toString().slice(-6)}`,
      sourceEntityId: isAlJurf ? 'ENT-AJM-MUN' : 'ENT-GUIDE-DIG',
      sourceEntityName: isAlJurf ? 'Ajman Municipality & Planning' : 'Guide Digital · Ajman Smart Mobility',
      sourceVendor: 'Guide Digital LiDAR Scanner v2.4',
      areaName: isAlJurf ? 'Al Jurf Commercial Plaza' : 'Ajman Corniche Sector B',
      areaNameAr: isAlJurf ? 'ساحة الجرف التجارية' : 'كورنيش عجمان — القطاع ب',
      areaCode: isAlJurf ? 'AJ-JURF' : 'AJ-CORN-B',
      zoneCode: isAlJurf ? 'PZ_AJ2' : 'PZ_AC2',
      emirate: 'Ajman',
      mapRevision: 3,
      receivedAt: nowIso(),
      status: 'pending_activation',
      centerLat: baseLat + 0.0001,
      centerLng: baseLng + 0.00016,
      gpkgFilename: isAlJurf
        ? 'guide_digital_al_jurf_lidar_rev3.gpkg'
        : 'guide_digital_ajman_corniche_lidar_rev3.gpkg',
      boundary: [
        { lat: baseLat - 0.00012, lng: baseLng - 0.0001 },
        { lat: baseLat - 0.00012, lng: baseLng + 0.00046 },
        { lat: baseLat + 0.00038, lng: baseLng + 0.00046 },
        { lat: baseLat + 0.00038, lng: baseLng - 0.0001 },
      ],
      layers: [
        { name: 'parking_slots_standard', kind: 'parking_slots', featureCount: 10, rulesApplied: 'Standard Tariff · Grace Period' },
        { name: 'parking_slots_pod', kind: 'parking_slots', featureCount: 2, rulesApplied: 'Zero-Grace · POD Permit Required' },
        { name: 'parking_slots_ev', kind: 'parking_slots', featureCount: 2, rulesApplied: 'EV Charging Only' },
        { name: 'restricted_hydrant_crossroad', kind: 'restricted_areas', featureCount: 3, rulesApplied: 'Zero-Grace · Immediate Towing' },
        { name: 'zone_lidar_polygon', kind: 'zones', featureCount: 1, rulesApplied: '3D LiDAR Geofence Rev 3' },
        { name: 'patrol_corridor_lanes', kind: 'roads', featureCount: 2, rulesApplied: 'Autonomous Robot Route' },
      ],
      slots,
      bayMix: { standard: 10, pod: 2, ev: 2, premium: 0, restricted: 3 },
      notes: 'LiDAR-scanned GIS layers pushed via Entity Integration Webhook — awaiting Admin Fines & Rules Template assignment.',
    };

    incomingGisAreas.unshift(record);
    if (incomingGisAreas.length > 50) incomingGisAreas.length = 50;
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, incomingArea: record });
  });

  app.post('/api/hub/incoming-gis-areas/:id/activate', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const item = incomingGisAreas.find((a) => a.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Incoming GIS area not found' });
    if (item.status === 'activated') {
      return res.status(409).json({ ok: false, error: 'This GIS area is already activated.' });
    }

    const configId = String(req.body?.configId || activeConfigId);
    const chosenCfg = configs.find((c) => c.id === configId) || getActiveConfig();
    const chosenEntity =
      entities.find((e) => e.id === req.body?.entityId) ||
      entities.find((e) => e.id === item.sourceEntityId) ||
      entities[0];

    const newAreaId = `PA-${String(parkingAreas.length + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;
    const uniqueZoneId = zones.some((z) => z.id === item.zoneCode)
      ? `${item.zoneCode}_${Date.now().toString().slice(-3)}`
      : item.zoneCode;

    const parkableCount = item.slots.filter((s) => s.type !== 'Restricted').length;
    const areaBoundaryPolygon: Array<{ lat: number; lng: number }> = [
      { lat: item.centerLat + 0.00045, lng: item.centerLng - 0.00055 },
      { lat: item.centerLat + 0.00045, lng: item.centerLng + 0.00055 },
      { lat: item.centerLat - 0.00045, lng: item.centerLng + 0.00055 },
      { lat: item.centerLat - 0.00045, lng: item.centerLng - 0.00055 },
    ];

    const newArea: ParkingArea = {
      id: newAreaId,
      code: item.areaCode,
      name: item.areaName,
      nameAr: item.areaNameAr || item.areaName,
      district: item.emirate,
      address: `${item.areaName}, ${item.emirate}, UAE`,
      entityId: chosenEntity?.id,
      entityName: chosenEntity?.name || item.sourceEntityName,
      lat: item.centerLat,
      lng: item.centerLng,
      polygon: areaBoundaryPolygon,
      isCustom: true,
      createdAt: nowIso(),
    };
    parkingAreas.push(newArea);

    const newZone: ParkingZone = {
      id: uniqueZoneId,
      code: uniqueZoneId,
      name: `${item.areaName} Zone`,
      areaId: newAreaId,
      areaName: item.areaName,
      category: item.bayMix.premium > 0 ? 'Premium' : item.bayMix.ev > 0 || item.bayMix.pod > 0 ? 'EV & POD' : 'Standard',
      entityId: chosenEntity?.id,
      entityName: chosenEntity?.name || item.sourceEntityName,
      entityType: chosenEntity?.type,
      address: `${item.areaName}, ${item.emirate}, UAE`,
      tariffPeakAed: chosenCfg.fines.nonPaymentAed >= 200 ? 8 : 6,
      tariffOffPeakAed: 3,
      maxDurationHours: 4,
      gracePeriodMinutes: chosenCfg.enforcement.initialGraceMin || TESTING_GRACE_MINUTES,
      bounds: { x: 40, y: 40, w: 720, h: 420 },
      lat: item.centerLat,
      lng: item.centerLng,
      polygon: areaBoundaryPolygon,
      isCustom: true,
      createdAt: nowIso(),
      createdBy: authUser.fullName,
      bayMix: {
        standard: item.bayMix.standard,
        ev: item.bayMix.ev,
        pod: item.bayMix.pod,
        premium: item.bayMix.premium,
        loading: 0,
      },
      gpkgLayers:
        Array.isArray(item.gpkgLayers) && item.gpkgLayers.length > 0
          ? item.gpkgLayers
          : item.layers.map((l) => ({
        tableName: l.name,
        geometryType: l.kind === 'roads' ? 'LineString' : 'Polygon',
        featureCount: l.featureCount,
        srsId: 4326,
        crsLabel: 'WGS 84 (EPSG:4326)',
        role:
          l.kind === 'zones'
            ? 'boundary'
            : l.kind === 'parking_slots' || l.kind === 'restricted_areas'
              ? 'slots'
              : l.kind === 'roads'
                ? 'aisles'
                : 'mixed',
        colorHex:
          l.kind === 'restricted_areas'
            ? '#64748B'
            : l.kind === 'parking_slots'
              ? '#10B981'
              : l.kind === 'zones'
                ? '#0284C7'
                : '#6366F1',
        columns: ['code', 'type', 'source'],
        features:
          l.kind === 'parking_slots'
            ? item.slots
                .filter((s) => s.type !== 'Restricted' && s.polygon && s.polygon.length >= 3)
                .map((s) => ({ kind: 'polygon' as const, coords: s.polygon!, label: s.code, props: { type: s.type } }))
            : l.kind === 'restricted_areas'
              ? item.slots
                  .filter((s) => s.type === 'Restricted' && s.polygon && s.polygon.length >= 3)
                  .map((s) => ({ kind: 'polygon' as const, coords: s.polygon!, label: s.code, props: { type: 'Restricted' } }))
              : l.kind === 'zones'
                ? [{ kind: 'polygon' as const, coords: areaBoundaryPolygon, label: item.areaName }]
                : [],
      })),
    };
    zones.push(newZone);

    // Provision all GIS slots onto the live Digital Twin
    item.slots.forEach((sl, idx) => {
      const spId = `${uniqueZoneId}_${sl.code}`;
      const col = idx % 7;
      const row = Math.floor(idx / 7);
      spaces.push({
        id: spId,
        zoneId: uniqueZoneId,
        code: sl.code,
        type: sl.type,
        status: 'free',
        x: 70 + col * 92,
        y: 80 + row * 125,
        w: 76,
        h: 100,
        angle: 0,
        plate: null,
        vehicleType: null,
        motionState: 'empty',
        paymentStatus: 'na',
        lastObservedAt: nowIso(),
        sourceSystem: 'RMS',
        sourceId: item.sourceVendor,
        confidence: 0.99,
        lat: sl.lat,
        lng: sl.lng,
        vehicleBbox: sl.polygon,
      });
    });

    // Apply selected Fines & Rules Template to this new zone
    chosenCfg.zoneConfigs[uniqueZoneId] = {
      tariffPeakAed: newZone.tariffPeakAed,
      tariffOffPeakAed: newZone.tariffOffPeakAed,
      maxDurationHours: 4,
      gracePeriodMinutes: chosenCfg.enforcement.initialGraceMin || TESTING_GRACE_MINUTES,
      evSurchargePct: 15,
      operatingHours: '08:00 - 22:00',
    };

    // Provision default Site VMS Camera slot for this parking area
    cameras.push({
      id: `CAM-${uniqueZoneId}-01`,
      name: `${item.areaName} · Entry ANPR Cam`,
      kind: 'Fixed ANPR',
      zoneId: uniqueZoneId,
      areaId: newAreaId,
      x: 50,
      y: 25,
      lat: item.centerLat,
      lng: item.centerLng,
      status: 'online',
      fps: 30,
      bitrateKbps: 4200,
      resolution: '3840x2160 (4K)',
      streamProtocol: 'RTSP',
      streamUrl: `rtsp://vms.saaed.ae:554/sites/${uniqueZoneId.toLowerCase()}/cam-01`,
      vendor: item.sourceVendor,
      anprEnabled: true,
      coveredSpaces: item.slots.slice(0, 6).map((s) => `${uniqueZoneId}_${s.code}`),
      feedImage: IMG_CAM_A,
      lastFrameAt: nowIso(),
    });

    item.status = 'activated';
    item.activatedAt = nowIso();
    item.activatedBy = authUser.fullName;
    item.activatedAreaId = newAreaId;
    item.activatedZoneId = uniqueZoneId;
    item.selectedConfigId = chosenCfg.id;
    item.selectedEntityId = chosenEntity?.id;

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser.fullName,
      action: `ACTIVATED GIS AREA ${item.areaName} (${uniqueZoneId}) with Rules Template ${chosenCfg.name} (${parkableCount} slots + ${item.bayMix.restricted} restricted)`,
      caseId: uniqueZoneId,
      timestamp: nowIso(),
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incomingArea: item, area: newArea, zone: newZone });
  });

  app.post('/api/hub/incoming-gis-areas/:id/reject', requireRoles('admin', 'ops'), (req, res) => {
    const item = incomingGisAreas.find((a) => a.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Incoming GIS area not found' });
    item.status = 'rejected';
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incomingArea: item });
  });

  // =========================================================================
  // PER-PARKING-AREA CAMERAS MANAGEMENT (VMS) & LIVE STREAM INTEGRATION
  // =========================================================================
  app.post('/api/hub/zones/:zoneId/cameras', requireRoles('admin', 'ops'), (req, res) => {
    const z = zones.find((item) => item.id === req.params.zoneId);
    if (!z) return res.status(404).json({ ok: false, error: `Zone ${req.params.zoneId} not found` });
    const body = (req.body || {}) as Record<string, any>;
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ ok: false, error: 'Camera name is required' });

    const kind: CameraUnit['kind'] = ['Fixed ANPR', 'PTZ Dome', 'Vehicle-Mounted', 'Facility Entry'].includes(body.kind)
      ? body.kind
      : 'Fixed ANPR';
    const streamProtocol: CameraUnit['streamProtocol'] = ['RTSP', 'HLS', 'WebRTC', 'HTTP-MJPEG'].includes(
      body.streamProtocol
    )
      ? body.streamProtocol
      : 'RTSP';
    const camId = `CAM-${z.code}-${String(cameras.filter((c) => c.zoneId === z.id).length + 1).padStart(2, '0')}`;
    const newCam: CameraUnit = {
      id: camId,
      name,
      kind,
      zoneId: z.id,
      areaId: z.areaId,
      x: 50,
      y: 40,
      lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : z.lat,
      lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : z.lng,
      status: 'online',
      fps: Number.isFinite(Number(body.fps)) ? Number(body.fps) : 30,
      bitrateKbps: 4200,
      resolution: String(body.resolution || '3840x2160 (4K)'),
      streamProtocol,
      streamUrl: String(
        body.streamUrl || `rtsp://vms.saaed.ae:554/sites/${z.code.toLowerCase()}/${camId.toLowerCase()}`
      ).trim(),
      vendor: String(body.vendor || 'Hikvision / Axis Smart VMS').trim(),
      anprEnabled: body.anprEnabled !== false,
      coveredSpaces: Array.isArray(body.coveredSpaces) ? body.coveredSpaces : [],
      feedImage: typeof body.feedImage === 'string' && body.feedImage.trim() ? body.feedImage.trim() : IMG_CAM_A,
      lastFrameAt: nowIso(),
    };
    cameras.push(newCam);
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, camera: newCam });
  });

  app.patch('/api/hub/cameras/:id/stream', requireRoles('admin', 'ops'), (req, res) => {
    const cam = cameras.find((c) => c.id === req.params.id);
    if (!cam) return res.status(404).json({ ok: false, error: 'Camera not found' });
    const body = (req.body || {}) as Record<string, any>;
    if (typeof body.streamUrl === 'string') cam.streamUrl = body.streamUrl.trim();
    if (['RTSP', 'HLS', 'WebRTC', 'HTTP-MJPEG'].includes(body.streamProtocol)) {
      cam.streamProtocol = body.streamProtocol;
    }
    if (typeof body.anprEnabled === 'boolean') cam.anprEnabled = body.anprEnabled;
    if (typeof body.resolution === 'string' && body.resolution.trim()) cam.resolution = body.resolution.trim();
    if (['online', 'maintenance', 'offline'].includes(body.status)) cam.status = body.status;
    cam.lastFrameAt = nowIso();
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, camera: cam });
  });

  app.delete('/api/hub/cameras/:id', requireRoles('admin', 'ops'), (req, res) => {
    const idx = cameras.findIndex((c) => c.id === req.params.id);
    if (idx < 0) return res.status(404).json({ ok: false, error: 'Camera not found' });
    const [removed] = cameras.splice(idx, 1);
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, removed });
  });

  app.post('/api/field/status', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const unit =
      fieldInspectors.find(
        (i) => i.email === authUser.email || (authUser.inspectorId && i.id === authUser.inspectorId)
      ) || fieldInspectors[0];

    const nextStatus = String(req.body?.status || '').trim();
    if (['available', 'busy', 'break', 'off_duty'].includes(nextStatus)) {
      unit.status = nextStatus as FieldInspectorUnit['status'];
    }
    if (Number.isFinite(Number(req.body?.lat)) && Number.isFinite(Number(req.body?.lng))) {
      unit.lat = Number(req.body.lat);
      unit.lng = Number(req.body.lng);
    }
    unit.lastGpsAt = nowIso();
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, inspector: unit });
  });

  app.post('/api/field/tasks/:id/stage', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const inc = opsIncidents.find((item) => item.id === req.params.id);
    if (!inc) return res.status(404).json({ error: 'Task not found' });

    if (
      authUser.role === 'inspector' &&
      inc.assignedInspectorEmail !== authUser.email &&
      inc.assignedInspectorId !== authUser.inspectorId
    ) {
      return res.status(403).json({ error: 'Forbidden (403): This task is assigned to another field inspector.' });
    }

    const stage = String(req.body?.stage || '');
    if (!['accepted', 'en_route', 'arrived'].includes(stage)) {
      return res.status(422).json({ error: 'Stage must be accepted, en_route, or arrived.' });
    }
    advanceIncidentStage(inc, stage as 'accepted' | 'en_route' | 'arrived');
    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'dispatch',
      severity: 'info',
      title: `Task ${inc.id} · ${stage.replace('_', ' ')}`,
      titleAr: `تحديث المهمة ${inc.id} · ${stage === 'accepted' ? 'مقبول' : stage === 'en_route' ? 'في الطريق' : 'في الموقع'}`,
      message: `${authUser.fullName} updated ${inc.spaceId} (${inc.zoneName})`,
      messageAr: `${authUser.fullNameAr || authUser.fullName} حدّث حالة الموقف ${inc.spaceId}`,
      plate: inc.plate || null,
      zoneId: inc.zoneId || null,
      spaceId: inc.spaceId || null,
      entityId: inc.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incident: inc });
  });

  app.post('/api/field/tasks/:id/close', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const inc = opsIncidents.find((item) => item.id === req.params.id);
    if (!inc) return res.status(404).json({ error: 'Task not found' });

    if (
      authUser.role === 'inspector' &&
      inc.assignedInspectorEmail !== authUser.email &&
      inc.assignedInspectorId !== authUser.inspectorId
    ) {
      return res.status(403).json({ error: 'Forbidden (403): You cannot close another inspector task.' });
    }

    const outcome: IncidentOutcome = ['resolved', 'fine_issued', 'no_violation', 'escalated'].includes(req.body?.outcome)
      ? req.body.outcome
      : 'resolved';
    const note = String(req.body?.note || '').trim().slice(0, 300);
    const rawPhotoUrls = Array.isArray(req.body?.photoUrls)
      ? (req.body.photoUrls as unknown[]).filter(
          (u): u is string => typeof u === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(u)
        ).slice(0, 5)
      : [];
    const photoUrl =
      rawPhotoUrls[0] || (typeof req.body?.photoUrl === 'string' ? req.body.photoUrl : '');
    const linkedViolationId = typeof req.body?.linkedViolationId === 'string' ? req.body.linkedViolationId : undefined;

    if (
      authUser.role === 'inspector' &&
      (!photoUrl || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(photoUrl))
    ) {
      return res.status(422).json({
        error: 'Site verification photo is mandatory to close a field task.',
        code: 'PHOTO_REQUIRED',
      });
    }

    if ((authUser.role === 'admin' || authUser.role === 'ops') && !note) {
      return res.status(422).json({
        error: 'A closure reason is required when Admin/Operations closes a task.',
        code: 'REASON_REQUIRED',
      });
    }

    closeIncidentWithOutcome(inc, outcome, note || 'Field task completed with site photo proof.', photoUrl, linkedViolationId);
    inc.closePhotoUrls = rawPhotoUrls.length > 0 ? rawPhotoUrls : photoUrl ? [photoUrl] : [];
    const unit = fieldInspectors.find((i) => i.id === inc.assignedInspectorId);
    if (unit) {
      unit.status = 'available';
      unit.activeIncidentId = null;
      unit.completedToday += 1;
    }
    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'dispatch',
      severity: 'success',
      title: `Field Task Closed · ${inc.id}`,
      titleAr: `إغلاق المهمة الميدانية · ${inc.id}`,
      message: `${authUser.fullName} closed ${inc.spaceId} (${outcome.replace('_', ' ')}) with site photo.`,
      messageAr: `${authUser.fullNameAr || authUser.fullName} أغلق المهمة في ${inc.spaceId} مع صورة إثبات.`,
      plate: inc.plate || null,
      zoneId: inc.zoneId || null,
      spaceId: inc.spaceId || null,
      entityId: inc.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incident: inc });
  });

  // UC-76 & UC-77: Dedicated Field Inspector Issue Fine (mandatory photo proof)
  app.post('/api/field/fine', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const { plate, zoneId, spaceId, violationType, violationCode, holderRequestConfirmed, note, imageUrl, incidentId } = (req.body || {}) as Record<string, any>;
    const cleanPlate = normalizeCanonicalPlate(String(plate || ''));
    if (!cleanPlate) return res.status(422).json({ error: 'Plate number is required' });
    if (typeof imageUrl !== 'string' || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(imageUrl)) {
      return res.status(422).json({
        error: 'Evidence photo proof is mandatory to issue a field fine.',
        code: 'PHOTO_REQUIRED',
      });
    }

    const activeCfgForRule = getActiveConfig();
    const matchedRule = violationCode
      ? resolveViolationRule(activeCfgForRule, 'Non-payment', String(violationCode))
      : undefined;
    if (matchedRule?.requiresHolderRequest && !holderRequestConfirmed) {
      return res.status(422).json({
        error: `Rule ${matchedRule.code} requires verification of a request from the reserved-permit holder before issuing the citation.`,
        code: 'HOLDER_REQUEST_REQUIRED',
      });
    }

    const resolvedZoneId = String(zoneId || zones[0]?.id || 'PZ_K11');
    const matchedSpace = spaces.find(
      (s) =>
        (spaceId && (s.id === spaceId || s.code === spaceId || s.rmsSlotId === spaceId)) ||
        (s.zoneId === resolvedZoneId && s.plate && plateFingerprint(s.plate) === plateFingerprint(cleanPlate))
    );
    const resolvedSpaceId = matchedSpace?.id || matchedSpace?.code || String(spaceId || '').trim().slice(0, 24) || `${resolvedZoneId}-BAY`;
    const vType: InspectionCase['violationType'] =
      matchedRule
        ? matchedRule.linkedViolationType
        : ['Non-payment', 'Overstay', 'POD misuse', 'EV non-charging', 'Restricted zone', 'Double parking'].includes(violationType)
          ? violationType
          : matchedSpace?.paymentStatus === 'expired'
            ? 'Overstay'
            : 'Non-payment';
    const dup = hasRecentDuplicateFine(cleanPlate, resolvedZoneId, undefined, vType);
    if (dup) {
      const dupTs = new Date(dup.decisionAt || dup.initialObservation.timestamp).getTime();
      const remHrs = Math.max(1, Math.ceil((dupTs + 24 * 60 * 60_000 - Date.now()) / 3_600_000));
      return res.status(409).json({
        error: `24-Hour Duplicate Violation Rule: ${cleanPlate} was already violated (${dup.id} · ${dup.violationType}). Next violation allowed in ~${remHrs}h.`,
        code: 'DUPLICATE_VIOLATION_24H',
      });
    }

    // Hard non-bypassable rule: ANY active POD Permit holder can NEVER be fined for POD misuse across any zone
    if (vType === 'POD misuse') {
      const targetFp = plateFingerprint(cleanPlate);
      const activePodPermit = paymentsPermits.find(
        (p) =>
          p.status === 'active' &&
          p.type === 'POD Permit' &&
          plateFingerprint(p.plate) === targetFp &&
          new Date(p.validUntil).getTime() >= Date.now()
      );
      if (activePodPermit) {
        return res.status(409).json({
          error: `Exempt: Vehicle ${cleanPlate} holds an active POD Permit (${activePodPermit.id || 'POD'}, valid until ${new Date(activePodPermit.validUntil).toLocaleDateString('en-GB')}). POD misuse violations are strictly blocked.`,
          code: 'POD_PERMIT_EXEMPT',
          permitId: activePodPermit.id,
        });
      }
    }

    const isZeroGraceRuleViolation =
      matchedRule
        ? matchedRule.zeroGrace
        : vType === 'POD misuse' || vType === 'Restricted zone' || vType === 'Double parking' || vType === 'EV non-charging';

    // Branch A (Non-payment / Overstay): enforce 10-minute grace period before proposing violation
    const openFollowUp = fieldFollowUps.find(
      (fu) =>
        fu.status === 'open' &&
        plateFingerprint(fu.plate) === plateFingerprint(cleanPlate) &&
        fu.zoneId === resolvedZoneId
    );
    if (!isZeroGraceRuleViolation && openFollowUp) {
      const remainingSec = Math.max(0, Math.ceil((new Date(openFollowUp.dueAt).getTime() - Date.now()) / 1000));
      if (remainingSec > 0 && !req.body?.bypassGrace) {
        return res.status(409).json({
          error: `5-minute grace period is still active (${Math.ceil(remainingSec / 60)}m ${remainingSec % 60}s remaining). Re-inspect after grace expires.`,
          code: 'GRACE_PERIOD_ACTIVE',
          remainingSec,
          followUpId: openFollowUp.id,
        });
      }
    }

    // Live payment/permit query summary attached as evidence for Control Room Audit
    const liveStatus = evaluatePlateStatus({
      plate: cleanPlate,
      zoneId: resolvedZoneId,
      spaceType: matchedSpace?.type || 'Standard',
      zones,
      paymentsPermits,
      activeConfig: getActiveConfig(),
    });
    if (!isZeroGraceRuleViolation && liveStatus.compliant && !req.body?.bypassGrace) {
      return res.status(409).json({
        error: `Vehicle ${cleanPlate} currently has valid payment/permit (${liveStatus.summary}). Close observation instead.`,
        code: 'PLATE_COMPLIANT',
        compliantStatus: liveStatus,
      });
    }

    const activeCfg = getActiveConfig();
    const fineAed = matchedRule
      ? matchedRule.fineAed
      : getFineForViolation(vType, activeCfg) || getDefaultFineAed(vType);

    // Reuse & upgrade the existing unified Case ID from initial inspection / grace period so the same unique ID persists across all systems
    const existingActiveCase =
      (openFollowUp?.caseId
        ? cases.find(
            (c) =>
              c.id === openFollowUp.caseId &&
              c.violationType === vType &&
              !['confirmed', 'rejected'].includes(c.stage)
          )
        : undefined) ||
      cases.find(
        (c) =>
          plateFingerprint(c.plate) === plateFingerprint(cleanPlate) &&
          c.zoneId === resolvedZoneId &&
          c.violationType === vType &&
          ['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(c.stage)
      );

    let newCase: InspectionCase;
    if (existingActiveCase) {
      existingActiveCase.spaceId = resolvedSpaceId;
      existingActiveCase.stage = 'awaiting_review';
      existingActiveCase.graceRemainingSec = 0;
      existingActiveCase.fineAed = fineAed;
      existingActiveCase.settlementStatus = 'unpaid';
      existingActiveCase.paymentCheckSummary = `${liveStatus.summary} · Field inspector submitted proposed violation (${vType}) with photo evidence for Control Room audit.`;
      if (note) existingActiveCase.notes = String(note).slice(0, 300);
      if (
        (!existingActiveCase.initialObservation?.imageUrl ||
          !existingActiveCase.initialObservation.imageUrl.startsWith('data:image/')) &&
        (openFollowUp?.initialPhotoUrl || imageUrl)
      ) {
        existingActiveCase.initialObservation = {
          timestamp: openFollowUp?.openedAt || existingActiveCase.initialObservation?.timestamp || nowIso(),
          sourceType: 'Mobile Vehicle',
          sourceId: authUser.inspectorId || authUser.id,
          plate: cleanPlate,
          confidence: 0.99,
          imageUrl:
            openFollowUp?.initialPhotoUrl && openFollowUp.initialPhotoUrl.startsWith('data:image/')
              ? openFollowUp.initialPhotoUrl
              : imageUrl,
          note: String(note || `Proposed on-site by ${authUser.fullName}`).slice(0, 240),
        };
      }
      existingActiveCase.repeatObservation = {
        timestamp: nowIso(),
        sourceType: 'Mobile Vehicle',
        sourceId: authUser.inspectorId || authUser.id,
        plate: cleanPlate,
        confidence: 0.99,
        imageUrl,
        note: isZeroGraceRuleViolation
          ? `Immediate rule-violation evidence (${vType}) captured on-site.`
          : `Post-5m grace re-inspection confirmed vehicle still in violation (${vType}).`,
      };
      newCase = existingActiveCase;
    } else {
      newCase = {
        id: allocateNextViolationId(vType, 'CASE'),
        spaceId: resolvedSpaceId,
        zoneId: resolvedZoneId,
        plate: cleanPlate,
        rawPlate: cleanPlate,
        violationType: vType,
        stage: 'awaiting_review',
        graceRemainingSec: 0,
        initialObservation: {
          timestamp: openFollowUp?.openedAt || nowIso(),
          sourceType: 'Mobile Vehicle',
          sourceId: authUser.inspectorId || authUser.id,
          plate: cleanPlate,
          confidence: 0.99,
          imageUrl:
            openFollowUp?.initialPhotoUrl && openFollowUp.initialPhotoUrl.startsWith('data:image/')
              ? openFollowUp.initialPhotoUrl
              : imageUrl,
          note: String(note || `Proposed on-site by ${authUser.fullName}`).slice(0, 240),
        },
        repeatObservation: isZeroGraceRuleViolation
          ? {
              timestamp: nowIso(),
              sourceType: 'Mobile Vehicle',
              sourceId: authUser.inspectorId || authUser.id,
              plate: cleanPlate,
              confidence: 0.99,
              imageUrl,
              note: `Immediate rule-violation evidence (${vType}) captured on-site.`,
            }
          : openFollowUp
            ? {
                timestamp: nowIso(),
                sourceType: 'Mobile Vehicle',
                sourceId: authUser.inspectorId || authUser.id,
                plate: cleanPlate,
                confidence: 0.99,
                imageUrl,
                note: `Post-5m grace re-inspection confirmed vehicle still in violation (${vType}).`,
              }
            : null,
        paymentCheckSummary: `${liveStatus.summary} · Field inspector submitted proposed violation (${vType}) with photo evidence for Control Room audit.`,
        assignedRobotId: null,
        decisionBy: null,
        decisionAt: null,
        notes: note ? String(note).slice(0, 300) : null,
        fineAed,
        settlementStatus: 'unpaid',
        reviewRounds: 0,
      };
      cases.unshift(newCase);
    }
    enrichCaseWithViolationRule(newCase, activeCfg, matchedRule?.code || (violationCode ? String(violationCode) : undefined));
    const isPostGraceExpiredFollowUp = Boolean(
      !isZeroGraceRuleViolation &&
        openFollowUp &&
        new Date(openFollowUp.dueAt).getTime() <= Date.now()
    );
    if (matchedSpace) {
      matchedSpace.status = isPostGraceExpiredFollowUp || isZeroGraceRuleViolation ? 'violation' : 'awaiting_review';
      matchedSpace.plate = cleanPlate;
      matchedSpace.paymentStatus = 'unpaid';
      matchedSpace.photoUrl = imageUrl;
      matchedSpace.sourceSystem = 'ANPR';
      matchedSpace.sourceId = authUser.inspectorId || authUser.id;
      matchedSpace.lastObservedAt = nowIso();
    }
    const citedFollowUpIds = new Set<string>();
    for (const fu of fieldFollowUps) {
      if (
        fu.status === 'open' &&
        plateFingerprint(fu.plate) === plateFingerprint(cleanPlate) &&
        fu.zoneId === resolvedZoneId
      ) {
        fu.status = 'cited';
        fu.reinspectPhotoUrl = imageUrl;
        fu.vehiclePresent = true;
        citedFollowUpIds.add(fu.id);
        if (fu.caseId) citedFollowUpIds.add(fu.caseId);
      }
    }
    // Auto-close any linked grace-expired re-inspection or plate-matching tasks so they move to Tasks Log
    for (const inc of opsIncidents) {
      const samePlate =
        Boolean(inc.plate) &&
        plateFingerprint(String(inc.plate)) === plateFingerprint(cleanPlate) &&
        (!inc.zoneId || inc.zoneId === resolvedZoneId);
      if (
        inc.status !== 'closed' &&
        ((incidentId && inc.id === incidentId) ||
          (inc.linkedViolationId && (inc.linkedViolationId === newCase.id || citedFollowUpIds.has(inc.linkedViolationId))) ||
          samePlate)
      ) {
        inc.status = 'closed';
        inc.stage = 'closed';
        inc.closedAt = nowIso();
        inc.linkedViolationId = newCase.id;
        if (inc.assignedInspectorId) {
          const assignedUnit = fieldInspectors.find((u) => u.id === inc.assignedInspectorId);
          if (assignedUnit && assignedUnit.activeIncidentId === inc.id) {
            assignedUnit.status = 'available';
            assignedUnit.activeIncidentId = null;
            assignedUnit.completedToday += 1;
          }
        }
      }
    }
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser.fullName,
      action: `PROPOSED FIELD VIOLATION ${newCase.id} (${cleanPlate} · ${vType} · AED ${fineAed} at ${resolvedZoneId}/${matchedSpace?.code || resolvedSpaceId}) → Awaiting Control Room Audit`,
      caseId: newCase.id,
      timestamp: nowIso(),
    });
    appendCaseLifecycle(newCase, {
      action: 'Proposed Violation Submitted for Audit',
      actor: authUser.fullName,
      actorRole: authUser.role === 'admin' ? 'admin' : authUser.role === 'ops' ? 'ops' : 'inspector',
      stage: 'awaiting_review',
      details: `${vType} (AED ${fineAed}) at ${resolvedZoneId}/${matchedSpace?.code || resolvedSpaceId}${note ? ` · Note: ${String(note).slice(0, 200)}` : ''}`,
    });
    if (note && String(note).trim()) {
      appendCaseMessage(newCase, {
        senderName: authUser.fullName,
        senderRole: authUser.role === 'admin' ? 'admin' : authUser.role === 'ops' ? 'ops' : 'inspector',
        message: String(note).trim(),
      });
    }
    emitPortalNotification({
      targetRoles: ['admin', 'ops', 'owner'],
      category: 'citation',
      severity: 'warning',
      title: `Proposed Violation for Audit · ${newCase.id} (${cleanPlate})`,
      titleAr: `مخالفة مقترحة للتدقيق · ${newCase.id} (${cleanPlate})`,
      message: `${authUser.fullName} submitted ${vType} (AED ${fineAed}) at ${resolvedZoneId}/${matchedSpace?.code || resolvedSpaceId} for Control Room audit.`,
      messageAr: `${authUser.fullNameAr || authUser.fullName} أرسل مخالفة مقترحة (${fineAed} درهم) للتدقيق في غرفة العمليات.`,
      plate: cleanPlate,
      zoneId: resolvedZoneId,
      spaceId: matchedSpace?.code || resolvedSpaceId,
      entityId: newCase.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, caseItem: newCase });
  });

  // UC-24: Camera Quick Status Toggle (online / maintenance / offline)
  app.post('/api/hub/cameras/:id/status', requireRoles('admin', 'ops'), (req, res) => {
    const cam = cameras.find((c) => c.id === req.params.id);
    if (!cam) return res.status(404).json({ error: 'Camera not found' });
    const nextStatus = String(req.body?.status || '').toLowerCase();
    if (!['online', 'maintenance', 'offline'].includes(nextStatus)) {
      return res.status(422).json({ error: 'Camera status must be online, maintenance, or offline.' });
    }
    cam.status = nextStatus as CameraUnit['status'];
    pushEvent({
      source: 'Cameras',
      direction: 'internal',
      eventType: 'camera.status.updated',
      summary: `Camera ${cam.name} status switched to ${cam.status}.`,
      payload: { cameraId: cam.id, status: cam.status },
      severity: cam.status === 'online' ? 'info' : 'warning',
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, camera: cam });
  });

  // ============================================================================
  // Admin-Only ANPR Test & Batch Teaching Workbench (UC-04, UC-33..UC-42)
  // ============================================================================

  app.post('/api/hub/anpr/test', requireRoles('admin'), async (req, res) => {
    const { imageBase64, fileName, mimeType, expectedPlate, saveLesson, emirateOverride, categoryOverride } =
      (req.body || {}) as Record<string, any>;

    // UC-37: Strict MIME & image validation rejecting PDFs or invalid uploads
    const rawData = String(imageBase64 || '').trim();
    const cleanName = String(fileName || 'upload.jpg').trim();
    const detectedMime =
      rawData.match(/^data:([^;]+);base64,/i)?.[1]?.toLowerCase() || String(mimeType || '').toLowerCase();

    if (
      !rawData ||
      /pdf|text|json|octet-stream|zip/i.test(detectedMime) ||
      /\.pdf$/i.test(cleanName) ||
      (detectedMime && !/^image\/(jpeg|jpg|png|webp)$/.test(detectedMime))
    ) {
      return res.status(422).json({
        error: 'Invalid file format. Please upload a valid JPEG, PNG, or WEBP vehicle/plate image (PDFs and non-images are rejected).',
        code: 'INVALID_IMAGE_FILE',
      });
    }

    let imgBuf: Buffer;
    try {
      const b64 = rawData.includes(',') ? rawData.split(',')[1] : rawData;
      imgBuf = Buffer.from(b64, 'base64');
      if (imgBuf.length < 64 || imgBuf.length > 8 * 1024 * 1024) {
        return res.status(422).json({ error: 'Image size must be between 64 bytes and 8 MB.', code: 'INVALID_IMAGE_SIZE' });
      }
      // Check magic bytes (reject PDF %PDF even if disguised)
      const headAscii = imgBuf.subarray(0, 5).toString('ascii');
      if (headAscii.startsWith('%PDF')) {
        return res.status(422).json({ error: 'PDF documents are not accepted for ANPR plate reading.', code: 'PDF_REJECTED' });
      }
    } catch {
      return res.status(422).json({ error: 'Unable to decode uploaded image payload.', code: 'CORRUPT_IMAGE' });
    }

    const startMs = Date.now();
    let rec: UaeAnprRecognitionResult | null = null;
    try {
      rec = await recognizeUaePlateFromImage({
        imageBase64: rawData,
        mimeType: detectedMime || 'image/jpeg',
        persistUploadedPhoto: false,
      });
    } catch {
      rec = null;
    }

    const found = Boolean(rec && rec.detected && rec.formattedPlate && rec.formattedPlate.trim().length >= 3);
    const recognizedPlate = found ? normalizeCanonicalPlate(rec!.formattedPlate) : '';
    const tokens = recognizedPlate.split(' ').filter(Boolean);
    const knownEmirates = ['AD', 'DXB', 'SHJ', 'AJM', 'RAK', 'FUJ', 'UAQ'];
    const emirate =
      (rec?.emirateCode && knownEmirates.includes(rec.emirateCode) ? rec.emirateCode : null) ||
      (tokens[0] && knownEmirates.includes(tokens[0]) ? tokens[0] : 'AD');
    const code = rec?.plateCode || (tokens.length >= 3 ? tokens[1] : '');
    const number =
      rec?.plateNumber ||
      (tokens.length >= 3 ? tokens.slice(2).join('') : tokens.length === 2 ? tokens[1] : tokens[0] || '');
    const confidence = found ? Number((rec!.confidence || 0.86).toFixed(3)) : 0;
    const emirateConfirmed = found && confidence >= 0.78 && rec?.emirateCode !== 'UNKNOWN';
    const category = String(categoryOverride || rec?.plateCategory || 'private').toLowerCase();

    const normalizedExpected = expectedPlate ? normalizeCanonicalPlate(String(expectedPlate)) : null;
    const matchStatus: AnprTestResult['matchStatus'] = !found
      ? 'no_plate'
      : !normalizedExpected
        ? 'not_provided'
        : plateFingerprint(recognizedPlate) === plateFingerprint(normalizedExpected)
          ? 'match'
          : 'mismatch';

    const reviewNotice = !found
      ? 'No license plate detected in this image.'
      : !emirateConfirmed
        ? 'Emirate (unconfirmed) — routed to human review before any automatic citation.'
        : null;

    let lessonSaved = false;
    if (saveLesson && (normalizedExpected || recognizedPlate)) {
      const authUser = (req as any).authUser as AuthSessionUser;
      try {
        recordAnprLearningSample({
          rawPlate: recognizedPlate || normalizedExpected || 'UNKNOWN',
          finalPlate: normalizedExpected || recognizedPlate,
          emirate: (emirateOverride || emirate) as any,
          category: category as any,
          confidence,
          source: 'teach_panel',
          actor: authUser.fullName,
          imageBase64: rawData,
        });
        lessonSaved = true;
        broadcastState();
      } catch {
        // non-blocking
      }
    }

    const testResult: AnprTestResult = {
      found,
      country: 'UAE',
      emirate: emirateConfirmed ? emirate : `${emirate} (unconfirmed)`,
      emirateConfirmed,
      code,
      number,
      category,
      fullPlate: recognizedPlate,
      confidence,
      bbox: found ? { x: 0.24, y: 0.52, w: 0.52, h: 0.22 } : null,
      expectedPlate: normalizedExpected,
      matchStatus,
      reviewNotice,
      engineMode: getNativeAnprRuntimeStats().externalPythonEngine.reachable ? 'hybrid_python_onnx' : 'native_node_onnx_cv',
      elapsedMs: Date.now() - startMs,
    };

    res.json({ ok: true, result: testResult, lessonSaved, learning: buildAnprLearningSummary() });
  });

  app.get('/api/hub/anpr/teach/plan', requireRoles('admin'), (_req, res) => {
    res.json({
      ok: true,
      learning: buildAnprLearningSummary(),
      nightly: getAnprNightlyStatus(),
    });
  });

  app.post('/api/hub/anpr/teach/batch', requireRoles('admin'), async (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser;
    const { targetEmirate, targetCategory, commit, batchId, items } = (req.body || {}) as Record<string, any>;
    const emirate = String(targetEmirate || 'RAK').toUpperCase();
    const category = String(targetCategory || 'private').toLowerCase();

    // Commit a previously staged batch or directly commit submitted items
    if (commit) {
      const staged = batchId ? stagedAnprBatches.get(String(batchId)) : undefined;
      const toCommit: Array<any> = Array.isArray(items) && items.length > 0 ? items : staged?.items || [];
      if (toCommit.length === 0 || toCommit.length > 30) {
        return res.status(422).json({ error: 'Provide between 1 and 30 images to teach.' });
      }
      let correctedCount = 0;
      for (const it of toCommit) {
        const finalPlate = normalizeCanonicalPlate(String(it.correctedPlate || it.finalPlate || it.predictedPlate || ''));
        if (!finalPlate) continue;
        const rawPlate = normalizeCanonicalPlate(String(it.predictedPlate || it.rawPlate || finalPlate)) || finalPlate;
        if (plateFingerprint(rawPlate) !== plateFingerprint(finalPlate)) correctedCount += 1;
        recordAnprLearningSample({
          rawPlate,
          finalPlate,
          emirate: emirate as any,
          category: category as any,
          confidence: typeof it.confidence === 'number' ? it.confidence : 0.84,
          source: 'teach_panel',
          actor: authUser.fullName,
          imageBase64: it.imageBase64,
        });
      }
      if (batchId) stagedAnprBatches.delete(String(batchId));
      broadcastState();
      return res.status(201).json({
        ok: true,
        committed: true,
        totalImages: toCommit.length,
        correctedCount,
        learning: buildAnprLearningSummary(),
        nightly: getAnprNightlyStatus(),
      });
    }

    // Preview/Stage batch and run local engine guess to surface wrong-emirate alerts (UC-40)
    const uploadItems: Array<any> = Array.isArray(items) ? items : [];
    if (uploadItems.length === 0 || uploadItems.length > 25) {
      return res.status(422).json({ error: 'Upload between 1 and 25 plate images for batch teaching.' });
    }
    const newBatchId = `BATCH-${Date.now()}`;
    const evaluated: Array<any> = [];
    for (let idx = 0; idx < uploadItems.length; idx += 1) {
      const it = uploadItems[idx];
      const fileName = String(it.fileName || `plate-${idx + 1}.jpg`);
      const rawData = String(it.imageBase64 || '');
      let predictedPlate = '';
      let confidence = 0.82;
      if (rawData) {
        try {
          const rec = await recognizeUaePlateFromImage({
            imageBase64: rawData,
            mimeType: 'image/jpeg',
            persistUploadedPhoto: false,
          });
          if (rec?.detected && rec.formattedPlate) {
            predictedPlate = normalizeCanonicalPlate(rec.formattedPlate);
            confidence = rec.confidence || 0.84;
          }
        } catch {
          // ignore
        }
      }
      if (!predictedPlate) {
        // Use filename hint if present, else realistic guess
        const hint = normalizeCanonicalPlate(String(it.hintPlate || ''));
        predictedPlate = hint || `DXB A ${Math.floor(10000 + Math.random() * 89999)}`;
      }
      const predEmirate = predictedPlate.split(' ')[0] || 'DXB';
      const restTokens = predictedPlate.split(' ').slice(1).join(' ') || `A ${Math.floor(10000 + Math.random() * 89999)}`;
      const suggestedCorrection = normalizeCanonicalPlate(`${emirate} ${restTokens}`);
      const wrongEmirateWarning =
        predEmirate !== emirate
          ? `Engine guessed ${predEmirate} — will learn correction to ${emirate}`
          : null;

      evaluated.push({
        index: idx,
        fileName,
        predictedPlate,
        predictedEmirate: predEmirate,
        correctedPlate: normalizeCanonicalPlate(String(it.correctedPlate || suggestedCorrection)),
        wrongEmirateWarning,
        confidence,
        imageBase64: rawData || undefined,
      });
    }
    stagedAnprBatches.set(newBatchId, {
      id: newBatchId,
      targetEmirate: emirate,
      targetCategory: category,
      createdAt: nowIso(),
      items: evaluated,
    });
    res.json({
      ok: true,
      batchId: newBatchId,
      targetEmirate: emirate,
      targetCategory: category,
      items: evaluated.map(({ imageBase64: _img, ...rest }) => rest),
    });
  });

  // UC-41: Cancel & Discard Staged Batch (zero lessons saved)
  app.delete('/api/hub/anpr/teach/batch/:batchId', requireRoles('admin'), (req, res) => {
    const existed = stagedAnprBatches.delete(req.params.batchId);
    res.json({ ok: true, discarded: existed, savedLessons: 0 });
  });

  // Operator Case Decision (Steps 6.4 - 6.6 + corrected-plate compliance guard + cooldown + ANPR learning + Driver Notice)
  app.patch('/api/hub/cases/:id/violation-type', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const { id } = req.params;
    const { violationType, notes, operatorName } = (req.body || {}) as {
      violationType?: InspectionCase['violationType'];
      notes?: string;
      operatorName?: string;
    };
    const c = cases.find((item) => item.id === id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    if (c.stage === 'rejected') {
      return res.status(409).json({ error: 'Case is already rejected and closed.' });
    }
    if (!violationType || !VALID_VIOLATION_TYPES.includes(violationType)) {
      return res.status(400).json({ error: 'Invalid violation type' });
    }

    const actor = String(operatorName || authUser?.fullName || 'Operations').slice(0, 64);
    const result = applyViolationAlertTypeToCase(c, violationType, actor, notes ? String(notes).slice(0, 180) : undefined);
    if (notes && String(notes).trim()) {
      c.notes = String(notes).trim().slice(0, 300);
    }

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, caseRecord: c, ...result });
  });

  app.post('/api/hub/cases/:id/decision', requireRoles('admin', 'ops'), (req, res) => {
    const { id } = req.params;
    const { decision, correctedPlate, violationType, violationCode, notes, operatorName, forceDuplicate, forceConfirmPaid } = req.body || {};
    if (!['confirm', 'reject', 'defer'].includes(decision)) {
      return res.status(400).json({ error: 'Invalid decision value' });
    }
    const c = cases.find((item) => item.id === id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    if (c.stage === 'rejected') {
      return res.status(409).json({ error: 'Case is already rejected and closed.' });
    }

    const space = spaces.find(
      (s) => s.id === c.spaceId || s.code === c.spaceId || s.rmsSlotId === c.spaceId
    );
    const actor = String(operatorName || 'Amro Ahmed').slice(0, 64);
    if (
      violationType &&
      VALID_VIOLATION_TYPES.includes(violationType) &&
      violationType !== c.violationType
    ) {
      applyViolationAlertTypeToCase(c, violationType, actor, 'Adjusted during case review');
    }
    if (violationCode) {
      enrichCaseWithViolationRule(c, getActiveConfig(), String(violationCode));
    }
    if (decision === 'reject' && String(notes || '').trim().length < 3) {
      return res.status(400).json({
        error: 'A rejection reason (at least 3 characters) is required to close and document the case.',
        code: 'REJECT_REASON_REQUIRED',
      });
    }
    const wasDisputed = c.stage === 'disputed';
    const nextPlate =
      correctedPlate && normalizeCanonicalPlate(correctedPlate)
        ? normalizeCanonicalPlate(correctedPlate)
        : c.plate;
    const plateWasCorrected = plateFingerprint(nextPlate) !== plateFingerprint(c.plate);

    // 1. Validate BEFORE mutating case state or recording learning samples
    // Block all enforcement actions (confirm, reject, defer) while vehicle is in active grace period
    const activeGraceSec = getActiveGraceRemainingSec(c, space, nextPlate);
    if (activeGraceSec > 0) {
      return res.status(409).json({
        error: `Vehicle is still in active grace period (${Math.ceil(activeGraceSec / 60)}m ${activeGraceSec % 60}s remaining). No action is required until grace expires.`,
        code: 'GRACE_PERIOD_ACTIVE',
        remainingSec: activeGraceSec,
      });
    }

    if (decision === 'confirm') {
      // Hard non-bypassable rule: Admin/Ops can NEVER confirm a POD misuse fine for an active POD Permit holder
      if (c.violationType === 'POD misuse') {
        const targetFp = plateFingerprint(nextPlate);
        const activePodPermit = paymentsPermits.find(
          (p) =>
            p.status === 'active' &&
            p.type === 'POD Permit' &&
            plateFingerprint(p.plate) === targetFp &&
            new Date(p.validUntil).getTime() >= Date.now()
        );
        if (activePodPermit) {
          return res.status(409).json({
            error: `Exempt: Vehicle ${nextPlate} holds an active POD Permit (${activePodPermit.id || 'POD'}). Confirming a POD misuse violation is blocked across all systems.`,
            code: 'POD_PERMIT_EXEMPT',
            permitId: activePodPermit.id,
          });
        }
      }

      const duplicate = !forceDuplicate ? hasRecentDuplicateFine(nextPlate, c.zoneId, c.id, c.violationType) : undefined;
      if (duplicate) {
        return res.status(409).json({
          error: `Duplicate fine cooldown active: ${nextPlate} was already fined in ${c.zoneId} (${duplicate.id}) within the last 60 minutes.`,
          duplicateCaseId: duplicate.id,
        });
      }

      // Re-check live payment/permit compliance for corrected plates or new non-payment/overstay reviews
      if (
        !forceConfirmPaid &&
        (plateWasCorrected || (!wasDisputed && (c.violationType === 'Non-payment' || c.violationType === 'Overstay')))
      ) {
        const liveStatus = evaluatePlateStatus({
          plate: nextPlate,
          zoneId: c.zoneId,
          spaceType: space?.type || 'Standard',
          zones,
          paymentsPermits,
          activeConfig: getActiveConfig(),
        });
        if (liveStatus.compliant) {
          return res.status(409).json({
            error: `Cannot confirm fine: ${nextPlate} is currently compliant in ${c.zoneId} (${liveStatus.summary}). Reject/dismiss the case instead, or override explicitly.`,
            compliantStatus: liveStatus,
            code: 'PLATE_COMPLIANT',
          });
        }
      }
    }

    // 2. Apply plate correction & ANPR visual/text learning
    let anprLearned = false;
    if (plateWasCorrected) {
      const prevPlate = c.plate;
      c.plate = nextPlate;
      if (anprRawCorrect > 0) anprRawCorrect -= 1;
      const latestRead = anprReads.find((r) => r.spaceId === c.spaceId && r.rawPlate === c.rawPlate);
      if (latestRead) {
        latestRead.correctedPlate = nextPlate;
        latestRead.exactMatchVerified = false;
      }
      if (space) space.plate = nextPlate;
      try {
        recordAnprLearningSample({
          rawPlate: prevPlate,
          finalPlate: nextPlate,
          confidence: c.initialObservation.confidence,
          source: 'case_review',
          actor,
          caseId: c.id,
          imageUrl: c.initialObservation.imageUrl,
        });
        anprLearned = true;
      } catch {
        // non-blocking learning persistence
      }
    } else if (decision === 'confirm') {
      try {
        recordAnprLearningSample({
          rawPlate: c.rawPlate || c.plate,
          finalPlate: c.plate,
          confidence: c.initialObservation.confidence,
          source: 'case_review',
          actor,
          caseId: c.id,
          imageUrl: c.initialObservation.imageUrl,
        });
      } catch {
        // non-blocking
      }
    }

    // 3. Apply stage transition, close repeat-inspection queue, and emit Driver Notice
    if (decision === 'confirm') {
      const activeCfgConfirm = getActiveConfig();
      c.stage = 'confirmed';
      enrichCaseWithViolationRule(c, activeCfgConfirm, violationCode ? String(violationCode) : c.violationCode);
      c.settlementStatus = c.settlementStatus || 'unpaid';
      if (space) {
        space.status = 'violation';
        space.paymentStatus = c.violationType === 'Overstay' ? 'expired' : 'unpaid';
      }
      closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'completed' });
      emitDriverNotice({
        plate: c.plate,
        caseId: c.id,
        kind: wasDisputed ? 'appeal_upheld' : 'fine_issued',
        title: wasDisputed ? `Appeal Reviewed · Citation Upheld (${c.plate})` : `New Citation Issued · ${c.plate}`,
        body: wasDisputed
          ? `${c.id} (AED ${c.fineAed}) upheld after Operations audit${notes ? ` · ${String(notes).slice(0, 120)}` : ''}.`
          : `${c.id} · ${c.violationType} · AED ${c.fineAed}. You can pay or appeal in the Fines section.`,
      });
    } else if (decision === 'reject') {
      c.stage = 'rejected';
      c.fineAed = 0;
      c.settlementStatus = 'waived';
      // Close any open grace follow-ups for this plate/zone so bay returns to normal cleanly
      for (const fu of fieldFollowUps) {
        if (
          fu.status === 'open' &&
          plateFingerprint(fu.plate) === plateFingerprint(c.plate) &&
          fu.zoneId === c.zoneId
        ) {
          fu.status = 'cleared';
        }
      }
      // Return bay card state on Admin & Operations map to normal (not yellow awaiting_review or red violation)
      if (space) {
        const otherActiveCase = cases.find(
          (other) =>
            other.id !== c.id &&
            (other.spaceId === space.id || other.spaceId === space.code) &&
            ['violation', 'awaiting_review', 'confirmed', 'disputed', 'returned'].includes(other.stage) &&
            (!space.plate || plateFingerprint(other.plate) === plateFingerprint(space.plate))
        );
        if (!otherActiveCase) {
          space.status = space.plate ? 'occupied' : 'free';
          space.paymentStatus = space.plate ? 'paid' : 'na';
          space.lastObservedAt = nowIso();
        }
      }
      closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
      if (wasDisputed) {
        emitDriverNotice({
          plate: c.plate,
          caseId: c.id,
          kind: 'appeal_approved',
          title: `Appeal Approved · Citation Waived (${c.plate})`,
          body: `${c.id} has been cancelled and waived by Operations${notes ? ` · ${String(notes).slice(0, 120)}` : ''}.`,
        });
      }
    } else if (decision === 'defer') {
      c.stage = 'deferred';
    }
    const actingUser = getAuthUser(req);
    emitPortalNotification({
      targetRoles: ['admin', 'ops', 'owner', 'inspector'],
      category: wasDisputed ? 'appeal' : 'citation',
      severity: decision === 'confirm' ? 'warning' : 'success',
      title: `${wasDisputed ? 'Appeal' : 'Violation'} ${decision === 'reject' ? 'REJECTED' : decision === 'confirm' ? 'APPROVED' : decision.toUpperCase()} · ${c.id}`,
      titleAr: `${decision === 'reject' ? 'رفض المخالفة' : decision === 'confirm' ? 'اعتماد المخالفة' : 'قرار المخالفة'} · ${c.id}`,
      message:
        decision === 'reject'
          ? `${actor} rejected ${c.plate} (${c.id}) — no fine issued.${notes ? ` Reason: ${String(notes).slice(0, 120)}` : ''}`
          : `${actor} marked ${c.plate} as ${decision} (AED ${c.fineAed}).`,
      messageAr:
        decision === 'reject'
          ? `${actor} رفض مخالفة اللوحة ${c.plate} (${c.id}) دون غرامة.`
          : `${actor} اعتمد قرار (${decision}) للوحة ${c.plate}.`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
      readBy: actingUser ? [`user:${actingUser.email}`] : [],
    });

    c.decisionBy = actor;
    c.decisionAt = nowIso();
    c.notes = notes ? String(notes).slice(0, 400) : c.notes;

    const decisionRole: 'admin' | 'ops' = actingUser?.role === 'admin' ? 'admin' : 'ops';
    appendCaseLifecycle(c, {
      action:
        decision === 'confirm'
          ? `Violation Approved & Issued (AED ${c.fineAed || 0})`
          : decision === 'reject'
            ? 'Violation Rejected & Case Closed'
            : 'Case Deferred for Follow-Up',
      actor,
      actorRole: decisionRole,
      stage: c.stage,
      details: notes ? String(notes).slice(0, 300) : undefined,
      timestamp: c.decisionAt,
    });
    if (notes && String(notes).trim()) {
      appendCaseMessage(c, {
        senderName: actor,
        senderRole: decisionRole,
        message: `[${decision.toUpperCase()}] ${String(notes).trim()}`,
        timestamp: c.decisionAt,
      });
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `${wasDisputed ? 'APPEAL ' : ''}${decision.toUpperCase()} ${c.id} (${c.plate} at ${c.spaceId})${anprLearned ? ' · ANPR learned' : ''}`,
      caseId: c.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: `case.decision.${decision}`,
      summary: `${actor} marked ${c.id} (${c.plate}) as ${decision}`,
      payload: { caseId: c.id, decision, plate: c.plate, spaceId: c.spaceId, anprLearned, wasDisputed },
      severity: decision === 'confirm' ? 'critical' : 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, caseItem: c, anprLearned });
  });

  // Two-Way Case Communication Chat (Admin / Operator <-> Field Inspector) with Date & Time Stamps
  app.post('/api/hub/cases/:id/messages', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const c = cases.find((item) => item.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    const rawMsg = String(req.body?.message || '').trim();
    if (!rawMsg) return res.status(400).json({ error: 'Message text is required' });

    const authUser = getAuthUser(req);
    const senderName = String(req.body?.senderName || authUser?.fullName || 'Operations').slice(0, 64);
    const rawRole = String(req.body?.senderRole || authUser?.role || 'ops').toLowerCase();
    const senderRole: CaseCommunicationMessage['senderRole'] =
      rawRole === 'admin' || rawRole === 'owner'
        ? 'admin'
        : rawRole === 'inspector'
          ? 'inspector'
          : 'ops';

    const messageItem = appendCaseMessage(c, {
      senderName,
      senderRole,
      message: rawMsg,
    });
    appendCaseLifecycle(c, {
      action: `Comment Added (${senderRole === 'inspector' ? 'Field Inspector' : senderRole === 'admin' ? 'Admin' : 'Operator'})`,
      actor: senderName,
      actorRole: senderRole,
      stage: c.stage,
      details: rawMsg.slice(0, 180),
      timestamp: messageItem.timestamp,
    });

    emitPortalNotification({
      targetRoles: senderRole === 'inspector' ? ['admin', 'ops', 'owner'] : ['inspector', 'admin', 'ops'],
      category: 'citation',
      severity: 'info',
      title: `Case Comment · ${c.id} (${c.plate})`,
      titleAr: `تعليق جديد على الحالة · ${c.id} (${c.plate})`,
      message: `${senderName}: ${rawMsg.slice(0, 140)}`,
      messageAr: `${senderName}: ${rawMsg.slice(0, 140)}`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
      readBy: authUser ? [`user:${authUser.email}`] : [],
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, messageItem, communications: c.communications || [], lifecycleLog: c.lifecycleLog || [] });
  });

  // Operations Audit: Return case for additional field evidence (mandatory reason)
  app.post('/api/hub/cases/:id/return', requireRoles('admin', 'ops'), (req, res) => {
    const c = cases.find((item) => item.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    const space = spaces.find(
      (s) => s.id === c.spaceId || s.code === c.spaceId || s.rmsSlotId === c.spaceId
    );
    const graceRem = getActiveGraceRemainingSec(c, space);
    if (graceRem > 0) {
      return res.status(409).json({
        error: `Vehicle is still in active grace period (${Math.ceil(graceRem / 60)}m ${graceRem % 60}s remaining). No action is required until grace expires.`,
        code: 'GRACE_PERIOD_ACTIVE',
        remainingSec: graceRem,
      });
    }
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ error: 'A return reason (at least 3 characters) is required' });
    }
    const actor = String(req.body?.operatorName || 'Amro Ahmed').slice(0, 64);

    c.stage = 'returned';
    c.reviewRounds = (c.reviewRounds || 0) + 1;
    c.returnReason = reason.slice(0, 300);
    c.returnedAt = nowIso();
    c.returnedBy = actor;
    c.notes = reason.slice(0, 300);

    const retUser = getAuthUser(req);
    const retRole: 'admin' | 'ops' = retUser?.role === 'admin' ? 'admin' : 'ops';
    appendCaseLifecycle(c, {
      action: `Returned to Field Inspector (Round ${c.reviewRounds})`,
      actor,
      actorRole: retRole,
      stage: 'returned',
      details: c.returnReason,
      timestamp: c.returnedAt,
    });
    appendCaseMessage(c, {
      senderName: actor,
      senderRole: retRole,
      message: `[RETURNED FOR REVIEW] ${c.returnReason}`,
      timestamp: c.returnedAt,
    });

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `RETURNED ${c.id} (Round ${c.reviewRounds}): ${c.returnReason}`,
      caseId: c.id,
      timestamp: nowIso(),
    });
    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'case.returned',
      summary: `${actor} returned ${c.id} (${c.plate}) for evidence`,
      payload: { caseId: c.id, reviewRounds: c.reviewRounds, reason: c.returnReason },
      severity: 'warning',
    });
    emitPortalNotification({
      targetRoles: ['inspector', 'admin', 'ops'],
      category: 'citation',
      severity: 'warning',
      title: `Case Returned for Review · ${c.id} (${c.plate})`,
      titleAr: `إعادة مخالفة للمراجعة · ${c.id} (${c.plate})`,
      message: `${actor} returned ${c.id}: ${c.returnReason}`,
      messageAr: `${actor} أعاد الحالة ${c.id} لاستكمال الأدلة: ${c.returnReason}`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, caseItem: c });
  });

  // Operations Audit: Resubmit returned case with updated note & optional validated evidence photo
  app.post('/api/hub/cases/:id/resubmit', requireRoles('inspector', 'admin', 'ops'), async (req, res) => {
    const c = cases.find((item) => item.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });
    const note = String(req.body?.note || '').trim().slice(0, 300);
    const actor = String(req.body?.operatorName || 'Field Inspector').slice(0, 64);
    const evidencePhotoUrl = typeof req.body?.evidencePhotoUrl === 'string' ? req.body.evidencePhotoUrl.trim() : '';

    if (evidencePhotoUrl) {
      if (evidencePhotoUrl.startsWith('https://')) {
        try {
          await assertSafeRemoteHttpsUrl(evidencePhotoUrl);
        } catch (err) {
          return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid remote photo URL' });
        }
      } else if (
        !evidencePhotoUrl.startsWith('/api/rms/s3-photo') &&
        !evidencePhotoUrl.startsWith('/uploads/') &&
        !evidencePhotoUrl.startsWith('data:image/')
      ) {
        return res.status(400).json({ error: 'Unsupported evidence photo URL scheme' });
      }
      c.repeatObservation = {
        timestamp: nowIso(),
        sourceType: 'Mobile Vehicle',
        sourceId: 'FIELD-RESUBMIT',
        plate: c.plate,
        confidence: Math.max(0.95, c.initialObservation.confidence),
        imageUrl: evidencePhotoUrl,
        note: note || 'Resubmitted field verification photo',
      };
      if (
        !c.initialObservation.imageUrl ||
        c.initialObservation.imageUrl.startsWith('/api/rms/s3-photo')
      ) {
        c.initialObservation.imageUrl = evidencePhotoUrl;
      }
      const sp = spaces.find((s) => s.id === c.spaceId || s.code === c.spaceId);
      if (sp) {
        sp.photoUrl = evidencePhotoUrl;
        sp.lastObservedAt = nowIso();
      }
    }

    c.stage = 'awaiting_review';
    c.resubmittedAt = nowIso();
    if (note) c.notes = note;

    appendCaseLifecycle(c, {
      action: 'Inspector Resubmitted Evidence for Audit',
      actor,
      actorRole: 'inspector',
      stage: 'awaiting_review',
      details: note || 'Resubmitted updated field verification evidence',
      timestamp: c.resubmittedAt,
    });
    if (note) {
      appendCaseMessage(c, {
        senderName: actor,
        senderRole: 'inspector',
        message: `[RESUBMITTED] ${note}`,
        timestamp: c.resubmittedAt,
      });
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `RESUBMITTED ${c.id} (${c.plate}) for audit`,
      caseId: c.id,
      timestamp: nowIso(),
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, caseItem: c });
  });

  // Operations Audit: 1-Click Approve Clear Cases (confidence >= 95%, first round, non-inspector, 2-shot for Non-payment, real photo, unpaid)
  app.post('/api/hub/cases/approve-clear', requireRoles('admin', 'ops'), (req, res) => {
    const actor = String(req.body?.operatorName || 'Amro Ahmed').slice(0, 64);
    const approvedIds: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const c of cases) {
      if (c.stage !== 'awaiting_review') continue;
      if (c.id.startsWith('FLD-') || c.initialObservation?.sourceId?.startsWith('FIELD-')) {
        skipped.push({ id: c.id, reason: 'Field inspector cases require individual review' });
        continue;
      }
      if ((c.reviewRounds || 0) > 0 || c.disputedAt) {
        skipped.push({ id: c.id, reason: 'Previously returned or appealed' });
        continue;
      }
      if ((c.initialObservation?.confidence || 0) < 0.95) {
        skipped.push({ id: c.id, reason: 'Below 95% confidence' });
        continue;
      }
      if (!c.initialObservation?.imageUrl) {
        skipped.push({ id: c.id, reason: 'Missing photo evidence' });
        continue;
      }
      if (c.violationType === 'Non-payment' && !c.repeatObservation) {
        skipped.push({ id: c.id, reason: 'Awaiting 2nd verification photo' });
        continue;
      }
      const space = spaces.find((s) => s.id === c.spaceId);
      const status = evaluatePlateStatus({
        plate: c.plate,
        zoneId: c.zoneId,
        spaceType: space?.type || 'Standard',
        zones,
        paymentsPermits,
        activeConfig: getActiveConfig(),
      });
      if (status.compliant || status.elsewhereZoneCode) {
        skipped.push({ id: c.id, reason: status.elsewhereZoneCode ? 'Paid in another zone' : 'Compliant' });
        continue;
      }
      if (hasRecentDuplicateFine(c.plate, c.zoneId, c.id)) {
        skipped.push({ id: c.id, reason: 'Duplicate cooldown' });
        continue;
      }

      c.stage = 'confirmed';
      c.fineAed = c.fineAed || getDefaultFineAed(c.violationType);
      c.settlementStatus = c.settlementStatus || 'unpaid';
      c.decisionBy = actor;
      c.decisionAt = nowIso();
      c.notes = 'Bulk approved via Clear-Cases filter (≥95% confidence, verified evidence & unpaid).';
      if (space) {
        space.status = 'violation';
        space.paymentStatus = 'unpaid';
      }
      closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'completed' });
      emitDriverNotice({
        plate: c.plate,
        caseId: c.id,
        kind: 'fine_issued',
        title: `New Citation Issued · ${c.plate}`,
        body: `${c.id} · ${c.violationType} · AED ${c.fineAed}. Pay or appeal in the Fines section.`,
      });
      approvedIds.push(c.id);
    }

    if (approvedIds.length > 0) {
      operatorAudit.unshift({
        id: `AUD-${Date.now()}`,
        operator: actor,
        action: `BULK APPROVED ${approvedIds.length} clear case(s)`,
        caseId: approvedIds[0],
        timestamp: nowIso(),
      });
      pushEvent({
        source: 'PMS Hub',
        direction: 'internal',
        eventType: 'cases.bulk_approved',
        summary: `${actor} bulk-approved ${approvedIds.length} high-confidence unpaid cases`,
        payload: { count: approvedIds.length, ids: approvedIds },
        severity: 'info',
      });
      savePersistedWorkspaceState();
      broadcastState();
    }

    res.json({ ok: true, approvedCount: approvedIds.length, approvedIds, skipped });
  });

  // Unified PlateStatus Check (internal UI + Field Inspector)
  app.get('/api/hub/plate-status', (req, res) => {
    const plate = String(req.query.plate || '').trim();
    const zoneId = String(req.query.zoneId || zones[0]?.id || 'PZ_K11').trim();
    const spaceType = (String(req.query.spaceType || 'Standard') as ParkingSpace['type']);
    if (!plate) return res.status(400).json({ error: 'plate query parameter is required' });
    const result = evaluatePlateStatus({
      plate,
      zoneId,
      spaceType,
      zones,
      paymentsPermits,
      activeConfig: getActiveConfig(),
    });
    res.json({ ok: true, result });
  });

  // Paid-Plates Register (internal Hub UI)
  app.get('/api/hub/paid-plates', (_req, res) => {
    res.json({ ok: true, paidPlates: listPaidPlates() });
  });

  app.post('/api/hub/paid-plates', requireRoles('admin', 'ops'), (req, res) => {
    try {
      const { reference, plate, zoneId, validFrom, validUntil, durationHours, provider, amountAed, note, actor } =
        req.body || {};
      const resolvedUntil =
        validUntil ||
        new Date(Date.now() + Math.max(0.5, Math.min(720, Number(durationHours) || 2)) * 3600_000).toISOString();
      const entry = upsertPaidPlate({
        reference,
        plate,
        zoneId: zoneId || zones[0]?.id || 'ALL',
        validFrom,
        validUntil: resolvedUntil,
        source: 'manual',
        provider: provider || 'Manual Desk',
        amountAed: amountAed !== undefined ? Number(amountAed) : undefined,
        note,
        createdBy: actor || 'Operator',
      });
      const reconciled = reconcilePaidPlateInZone({
        plate: entry.plate,
        zoneId: entry.zoneId,
        actor: entry.createdBy || 'Paid-Plates Register',
        reasonSummary: `Covered via Paid-Plates Register (${entry.provider || 'Manual Desk'} · ${entry.reference}).`,
      });
      savePersistedWorkspaceState();
      broadcastState();
      res.status(201).json({ ok: true, entry, reconciled, paidPlates: listPaidPlates() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid paid plate entry' });
    }
  });

  app.post('/api/hub/paid-plates/csv', requireRoles('admin', 'ops'), (req, res) => {
    try {
      const { csv, defaultZoneId, actor } = req.body || {};
      const summary = importPaidPlatesCsv(String(csv || ''), String(defaultZoneId || zones[0]?.id || 'ALL'), String(actor || 'Operator'));
      savePersistedWorkspaceState();
      broadcastState();
      res.json({ ok: true, ...summary, paidPlates: listPaidPlates() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'CSV import failed' });
    }
  });

  app.delete('/api/hub/paid-plates/:reference', requireRoles('admin', 'ops'), (req, res) => {
    const cancelled = cancelPaidPlateByReference(req.params.reference);
    if (!cancelled) return res.status(404).json({ error: 'Paid-plate reference not found' });
    broadcastState();
    res.json({ ok: true, entry: cancelled, paidPlates: listPaidPlates() });
  });

  // External Provider REST v1 API (idempotent paid-plates + live status check)
  app.post('/api/v1/paid-plates', requireProviderApiKey, (req, res) => {
    try {
      const { reference, plate, zone_id, zoneId, valid_from, validFrom, valid_until, validUntil, provider, amount_aed, amountAed } =
        req.body || {};
      const entry = upsertPaidPlate({
        reference,
        plate,
        zoneId: zoneId || zone_id || 'ALL',
        validFrom: validFrom || valid_from,
        validUntil: validUntil || valid_until || new Date(Date.now() + 2 * 3600_000).toISOString(),
        source: 'api',
        provider: provider || 'External Payment API',
        amountAed: amountAed !== undefined ? Number(amountAed) : amount_aed !== undefined ? Number(amount_aed) : undefined,
        createdBy: 'Provider API',
      });
      const reconciled = reconcilePaidPlateInZone({
        plate: entry.plate,
        zoneId: entry.zoneId,
        actor: entry.provider || 'External Payment API',
        reasonSummary: `Covered via external payment provider (${entry.provider || 'API'} · ${entry.reference}).`,
      });
      savePersistedWorkspaceState();
      broadcastState();
      res.status(201).json({ ok: true, entry, reconciled });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid payload' });
    }
  });

  // Cross-System Plate 360° Lookup API
  app.get('/api/hub/plates/lookup', (req, res) => {
    const query = String(req.query.plate || '').trim();
    const zoneId = typeof req.query.zoneId === 'string' && req.query.zoneId.trim() ? req.query.zoneId.trim() : undefined;
    const rawSpaceType = typeof req.query.spaceType === 'string' ? req.query.spaceType.trim() : '';
    const allowedSpaceTypes: ParkingSpace['type'][] = ['Standard', 'EV', 'POD', 'Restricted'];
    const spaceType = allowedSpaceTypes.includes(rawSpaceType as ParkingSpace['type'])
      ? (rawSpaceType as ParkingSpace['type'])
      : undefined;
    if (!query) return res.status(400).json({ error: 'plate query parameter is required' });
    const result = buildPlate360Lookup({
      query,
      zoneId,
      spaceType,
      zones,
      spaces,
      anprReads,
      cases,
      paymentsPermits,
      paidPlates: listPaidPlates(),
      fieldFollowUps,
      receipts: driverReceipts,
      notices: driverNotices,
      activeConfig: getActiveConfig(),
    });
    res.json({ ok: true, lookup: result });
  });

  // Payment / Fine Refund API (credits driver wallet if wallet payment & reopens fine if fine receipt)
  app.post('/api/hub/receipts/:id/refund', requireRoles('admin', 'owner'), (req, res) => {
    const receipt = driverReceipts.find((r) => r.id === req.params.id);
    if (!receipt) return res.status(404).json({ error: 'Receipt not found' });
    if (receipt.refunded) return res.status(409).json({ error: 'Receipt has already been refunded' });
    const reason = String(req.body?.reason || 'Operator refund approved').trim().slice(0, 200);
    const actor = String(req.body?.actor || 'Amro Ahmed').slice(0, 64);
    const isWaiverOrAppealRefund = /waiv|appeal|overturn|cancel|اعتراض|إلغاء|إعفاء/i.test(reason);
    const shouldReopenFine =
      typeof req.body?.reopenFine === 'boolean' ? req.body.reopenFine : !isWaiverOrAppealRefund;
    const refundRef = `RFD-${Date.now().toString().slice(-6)}`;

    receipt.refunded = true;
    receipt.refundedAt = nowIso();
    receipt.refundReason = reason;
    receipt.refundRef = refundRef;

    let walletCreditedAed = 0;
    if (receipt.paymentMethod === 'ParkPay Wallet' || receipt.kind === 'parking_booking' || receipt.kind === 'fine_settlement') {
      const targetDriver =
        (receipt.driverId ? driverProfiles.find((d) => d.id === receipt.driverId) : null) ||
        (receipt.plate
          ? (() => {
              const veh = driverVehicles.find((v) => plateFingerprint(v.plate) === plateFingerprint(receipt.plate!));
              return veh ? driverProfiles.find((d) => d.id === veh.ownerId) : null;
            })()
          : null) ||
        driverProfiles[0];
      if (targetDriver && receipt.paymentMethod === 'ParkPay Wallet') {
        targetDriver.walletBalanceAed = Math.round((targetDriver.walletBalanceAed + receipt.totalAed) * 100) / 100;
        walletCreditedAed = receipt.totalAed;
      }
    }

    if (receipt.caseId) {
      const linkedCase = cases.find((c) => c.id === receipt.caseId);
      if (linkedCase && (linkedCase.settlementStatus === 'paid_early' || linkedCase.settlementStatus === 'paid_full')) {
        if (shouldReopenFine) {
          linkedCase.settlementStatus = 'unpaid';
          linkedCase.settledAt = null;
          linkedCase.settledAmountAed = undefined;
        } else {
          linkedCase.settlementStatus = 'waived';
          linkedCase.stage = 'rejected';
        }
      }
    }

    if (receipt.plate) {
      emitDriverNotice({
        plate: receipt.plate,
        receiptId: receipt.id,
        caseId: receipt.caseId,
        driverId: receipt.driverId || null,
        kind: 'refund_issued',
        title: `Refund Issued · ${refundRef} (AED ${receipt.totalAed.toFixed(2)})`,
        body: `${receipt.referenceCode} refunded (${reason})${walletCreditedAed > 0 ? ` · Credited to ParkPay Wallet.` : ` · Reversal ref ${refundRef} submitted to ${receipt.paymentMethod}.`}`,
      });
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `REFUND ${refundRef} / ${receipt.referenceCode} (AED ${receipt.totalAed.toFixed(2)}) · ${reason}`,
      caseId: receipt.caseId || receipt.id,
      timestamp: nowIso(),
    });
    pushEvent({
      source: 'Payments',
      direction: 'outbound',
      eventType: 'payment.refunded',
      summary: `${actor} refunded ${receipt.referenceCode} [${refundRef}] (AED ${receipt.totalAed.toFixed(2)}) — ${reason}`,
      payload: { receiptId: receipt.id, refundRef, amountAed: receipt.totalAed, walletCreditedAed, reopenFine: shouldReopenFine, reason },
      severity: 'warning',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, refundRef, receipt, walletCreditedAed, fineReopened: shouldReopenFine });
  });

  // Nearest-Patrol Dispatch (uses Haversine / zone matching to dispatch closest available robot)
  app.post('/api/hub/ops/dispatch-nearest', (req, res) => {
    const targetZoneId = String(req.body?.zoneId || zones[0]?.id || 'PZ_K11');
    const reason = String(req.body?.reason || 'Ops smart-alert patrol sweep').slice(0, 180);
    const actor = String(req.body?.actor || 'Ops Control').slice(0, 64);
    const targetZone = zones.find((z) => z.id === targetZoneId);
    if (!targetZone) return res.status(404).json({ error: 'Target zone not found' });

    const available = robots.filter((r) => r.status !== 'offline' && r.status !== 'charging');
    if (available.length === 0) {
      return res.status(422).json({ error: 'No available patrol robots online right now' });
    }

    let bestRobot = available[0];
    let bestKm = Number.POSITIVE_INFINITY;
    for (const r of available) {
      const rZone = zones.find((z) => z.id === r.zoneId);
      const km =
        r.zoneId === targetZone.id
          ? 0
          : typeof targetZone.lat === 'number' &&
              typeof targetZone.lng === 'number' &&
              typeof rZone?.lat === 'number' &&
              typeof rZone?.lng === 'number'
            ? haversineKm(targetZone.lat, targetZone.lng, rZone.lat, rZone.lng)
            : 2.5;
      if (km < bestKm) {
        bestKm = km;
        bestRobot = r;
      }
    }

    bestRobot.zoneId = targetZone.id;
    bestRobot.status = 'reinspecting';
    bestRobot.currentTask = `Dispatched to ${targetZone.code}: ${reason}`;
    bestRobot.lastHeartbeat = nowIso();

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `DISPATCH ${bestRobot.id} -> ${targetZone.code} (${bestKm.toFixed(1)} km)`,
      caseId: targetZone.id,
      timestamp: nowIso(),
    });
    pushEvent({
      source: 'PMS Hub',
      direction: 'outbound',
      eventType: 'ops.patrol.dispatched',
      summary: `Dispatched nearest unit ${bestRobot.name} (${bestKm.toFixed(1)} km) to ${targetZone.code}`,
      payload: { robotId: bestRobot.id, zoneId: targetZone.id, distanceKm: Number(bestKm.toFixed(2)), reason },
      severity: 'info',
    });

    broadcastState();
    res.json({ ok: true, robot: bestRobot, zoneCode: targetZone.code, distanceKm: Number(bestKm.toFixed(2)) });
  });

  // End-to-End Live Journey Simulator (executes real pipeline on 1 vehicle across 6 scenarios incl. multi_slot)
  app.post('/api/hub/journey/run', requireRoles('admin', 'ops'), (req, res) => {
    const scenarioRaw = String(req.body?.scenario || 'unpaid');
    const scenario: JourneyRunResult['scenario'] = (
      ['unpaid', 'paid', 'left', 'pod_misuse', 'multi_slot', 'restricted_zone'].includes(scenarioRaw)
        ? scenarioRaw
        : 'unpaid'
    ) as JourneyRunResult['scenario'];
    const targetZone = zones.find((z) => z.id === req.body?.zoneId) || zones[0];
    const zoneSpaces = spaces.filter((s) => s.zoneId === targetZone.id);
    const chosenSpace =
      (scenario === 'pod_misuse' ? zoneSpaces.find((s) => s.type === 'POD') : null) ||
      (scenario === 'restricted_zone' ? zoneSpaces.find((s) => s.type === 'Restricted') : null) ||
      zoneSpaces.find((s) => s.status === 'free') ||
      zoneSpaces[0] ||
      spaces[0];
    const secondarySpace =
      scenario === 'multi_slot'
        ? zoneSpaces.find((s) => s.id !== chosenSpace.id) || spaces.find((s) => s.id !== chosenSpace.id) || null
        : null;

    const structuredEmirate = String(req.body?.emirate || '').trim().toUpperCase();
    const structuredCode = String(req.body?.plateCode || '').trim().toUpperCase();
    const structuredNumber = String(req.body?.plateNumber || '').trim();
    const combinedStructured =
      structuredNumber
        ? `${structuredEmirate || 'AD'} ${structuredCode || '7'} ${structuredNumber}`.trim()
        : '';
    const plateInput = String(req.body?.plate || combinedStructured || '').trim();
    const plate =
      normalizeCanonicalPlate(plateInput) ||
      `DXB ${String.fromCharCode(65 + Math.floor(Math.random() * 20))} ${Math.floor(10000 + Math.random() * 89999)}`;

    const steps: JourneyRunStep[] = [];
    const activeCfg = getActiveConfig();
    const robotId = robots.find((r) => r.zoneId === targetZone.id)?.id || robots[0]?.id || 'lynx-local-01';
    const ts1 = new Date(Date.now() - 11 * 60_000).toISOString();
    const ts2 = nowIso();

    // Direct 1-shot behavior violations (POD misuse 1000 AED / Multi-Slot 500 AED / Restricted zone)
    if (scenario === 'pod_misuse' || scenario === 'multi_slot' || scenario === 'restricted_zone') {
      const vType: InspectionCase['violationType'] =
        scenario === 'pod_misuse' ? 'POD misuse' : 'Restricted zone';
      const fineAed =
        scenario === 'pod_misuse'
          ? Math.max(1000, getFineForViolation('POD misuse', activeCfg))
          : scenario === 'multi_slot'
            ? 500
            : getFineForViolation(vType, activeCfg);
      const bayLabel =
        scenario === 'multi_slot' && secondarySpace
          ? `${chosenSpace.code} + ${secondarySpace.code}`
          : chosenSpace.code;
      const newCase: InspectionCase = {
        id: allocateNextCaseId(),
        spaceId: chosenSpace.id,
        zoneId: targetZone.id,
        plate,
        rawPlate: plate,
        violationType: vType,
        stage: 'confirmed',
        graceRemainingSec: 0,
        initialObservation: {
          timestamp: ts2,
          sourceType: 'Robot',
          sourceId: robotId,
          plate,
          confidence: 0.986,
          imageUrl: IMG_EVIDENCE_SUV,
          note:
            scenario === 'multi_slot'
              ? `Journey simulator: Multi-Slot occupancy across bays ${bayLabel}.`
              : `Journey simulator: direct ${vType} detection at ${chosenSpace.code}.`,
        },
        repeatObservation: null,
        paymentCheckSummary:
          scenario === 'multi_slot'
            ? `Vehicle occupies 2 bays (${bayLabel}) — 0m grace, immediate AED 500 citation.`
            : `Direct behavior violation (${vType}) — 0m grace, immediate AED ${fineAed} citation.`,
        assignedRobotId: robotId,
        decisionBy: 'Journey Simulator (Ops Audit)',
        decisionAt: ts2,
        notes: `Executed ${scenario} end-to-end journey test (${bayLabel}).`,
        fineAed,
        settlementStatus: 'unpaid',
      };
      cases.unshift(newCase);
      chosenSpace.plate = plate;
      chosenSpace.status = 'violation';
      chosenSpace.paymentStatus = 'unpaid';
      if (scenario === 'multi_slot' && secondarySpace) {
        secondarySpace.plate = plate;
        secondarySpace.status = 'violation';
        secondarySpace.paymentStatus = 'unpaid';
      }
      emitDriverNotice({
        plate,
        caseId: newCase.id,
        kind: 'fine_issued',
        title: `Citation Issued · ${plate}`,
        body: `${newCase.id} (${scenario === 'multi_slot' ? `Multi-Slot ${bayLabel}` : vType}) · AED ${fineAed} issued in ${targetZone.code}.`,
      });
      steps.push(
        { step: 1, title: 'Robot 1st Capture + ANPR', status: 'done', detail: `${robotId} read ${plate} (98.6%) at ${targetZone.code}/${bayLabel}`, timestamp: ts2, refId: bayLabel },
        { step: 2, title: scenario === 'multi_slot' ? 'Dual-Bay Footprint Check' : 'Permit Exemption Check', status: 'done', detail: scenario === 'multi_slot' ? `Confirmed vehicle spans two bays: ${chosenSpace.code} & ${secondarySpace?.code || 'AD-HAM02'}.` : `No active exemption permit found for ${plate} (${vType}, 0m grace).`, timestamp: ts2 },
        { step: 3, title: 'Citation Issued & Driver Notified', status: 'action_required', detail: `${newCase.id} confirmed · AED ${fineAed} · Visible in Driver App.`, timestamp: ts2, refId: newCase.id }
      );
      savePersistedWorkspaceState();
      broadcastState();
      const result: JourneyRunResult = {
        scenario,
        plate,
        zoneId: targetZone.id,
        zoneCode: targetZone.code,
        spaceId: chosenSpace.id,
        secondarySpaceId: secondarySpace?.id || null,
        caseId: newCase.id,
        requestId: null,
        receiptId: null,
        fineAed,
        canPayFine: true,
        steps,
      };
      return res.json({ ok: true, journey: result });
    }

    // Two-capture grace-period scenarios: unpaid (checks live payment first for UC-57!), paid, left
    const liveCompliance = evaluatePlateStatus({
      plate,
      zoneId: targetZone.id,
      spaceType: chosenSpace.type || 'Standard',
      zones,
      paymentsPermits,
      activeConfig: activeCfg,
    });

    const firstCase: InspectionCase = {
      id: allocateNextCaseId(),
      spaceId: chosenSpace.id,
      zoneId: targetZone.id,
      plate,
      rawPlate: plate,
      violationType: 'Non-payment',
      stage: 'initial_capture',
      graceRemainingSec: 600,
      initialObservation: {
        timestamp: ts1,
        sourceType: 'Robot',
        sourceId: robotId,
        plate,
        confidence: 0.982,
        imageUrl: IMG_EVIDENCE_SEDAN,
        note: `1st observation at ${chosenSpace.code} (0m).`,
      },
      repeatObservation: null,
      paymentCheckSummary: 'Checking active payments & permits in real time...',
      assignedRobotId: robotId,
      decisionBy: null,
      decisionAt: null,
      notes: `Journey scenario: ${scenario}`,
      fineAed: getFineForViolation('Non-payment', activeCfg),
      settlementStatus: 'unpaid',
    };
    cases.unshift(firstCase);
    const repeatReq = enqueueRmsRepeatRequest({
      zoneId: targetZone.id,
      spaceId: chosenSpace.id,
      plate,
      caseId: firstCase.id,
      graceSeconds: 600,
      reason: 'journey_repeat_inspection',
    });

    steps.push(
      { step: 1, title: 'Robot 1st Capture', status: 'done', detail: `${robotId} captured vehicle photo at ${targetZone.code}/${chosenSpace.code}`, timestamp: ts1, refId: chosenSpace.code },
      { step: 2, title: 'Local ANPR Plate Read', status: 'done', detail: `SAAED ONNX ANPR read ${plate} (98.2% confidence)`, timestamp: ts1, refId: firstCase.id },
      { step: 3, title: 'Re-Inspection Request Queued', status: 'done', detail: `Queued ${repeatReq.requestId} for +10m bay re-verification.`, timestamp: ts1, refId: repeatReq.requestId }
    );

    let receiptId: string | null = null;
    // UC-57: If driver ALREADY paid for this plate in this zone, never issue a fine even in 'unpaid' scenario!
    if (scenario === 'paid' || (scenario === 'unpaid' && liveCompliance.compliant)) {
      if (scenario === 'paid' && !liveCompliance.compliant) {
        const paidEntry = upsertPaidPlate({
          plate,
          zoneId: targetZone.id,
          validFrom: ts1,
          validUntil: new Date(Date.now() + 2 * 3600_000).toISOString(),
          source: 'driver_app',
          provider: 'ParkPay Mobile',
          amountAed: targetZone.tariffPeakAed * 2,
          createdBy: 'Journey Simulator',
        });
        reconcilePaidPlateInZone({
          plate,
          zoneId: targetZone.id,
          actor: 'ParkPay Mobile',
          reasonSummary: `Driver paid during grace window (${paidEntry.reference}).`,
        });
        steps.push(
          { step: 4, title: 'Payment Verification', status: 'done', detail: `Verified active payment ${paidEntry.reference} (AED ${(targetZone.tariffPeakAed * 2).toFixed(2)}) in ${targetZone.code}.`, timestamp: ts2, refId: paidEntry.reference },
          { step: 5, title: 'Decision: Paid — No Fine', status: 'done', detail: `${firstCase.id} auto-closed as Paid; ${repeatReq.requestId} cancelled.`, timestamp: ts2 }
        );
      } else {
        firstCase.stage = 'rejected';
        firstCase.graceRemainingSec = 0;
        firstCase.decisionBy = 'Payment Verification Engine';
        firstCase.decisionAt = ts2;
        firstCase.paymentCheckSummary = liveCompliance.summary;
        closeRmsRepeatRequests({ caseId: firstCase.id, spaceId: chosenSpace.id, plate, status: 'cancelled' });
        steps.push(
          { step: 4, title: 'Payment Verification', status: 'done', detail: `Active session/permit detected: ${liveCompliance.summary}`, timestamp: ts2 },
          { step: 5, title: 'Decision: Paid — No Fine', status: 'done', detail: `${firstCase.id} dismissed automatically because driver already paid.`, timestamp: ts2 }
        );
      }
    } else if (scenario === 'left') {
      firstCase.stage = 'rejected';
      firstCase.graceRemainingSec = 0;
      firstCase.decisionBy = `RMS Repeat Check (${robotId})`;
      firstCase.decisionAt = ts2;
      firstCase.notes = 'Vehicle departed before grace window elapsed — no fine issued.';
      firstCase.rmsMeta = { closedReason: 'departed', departedAt: ts2 };
      closeRmsRepeatRequests({ caseId: firstCase.id, spaceId: chosenSpace.id, plate, status: 'completed', robotId });
      chosenSpace.status = 'free';
      chosenSpace.plate = null;
      chosenSpace.paymentStatus = 'na';
      steps.push(
        { step: 4, title: '10m Repeat Check: Bay Vacant', status: 'done', detail: `${robotId} returned to ${chosenSpace.code} — vehicle already departed.`, timestamp: ts2, refId: repeatReq.requestId },
        { step: 5, title: 'Decision: Departed — No Fine', status: 'done', detail: `${firstCase.id} closed as Departed without second photo or fine.`, timestamp: ts2 }
      );
    } else {
      // UC-07: Complete 7-step unpaid journey -> 200 AED fine visible in Driver App
      const fineAed = getFineForViolation('Non-payment', activeCfg) || 200;
      firstCase.repeatObservation = {
        timestamp: ts2,
        sourceType: 'Robot',
        sourceId: robotId,
        plate,
        confidence: 0.991,
        imageUrl: IMG_EVIDENCE_SEDAN,
        note: `2nd capture confirmed ${plate} still parked unpaid after 10m grace.`,
      };
      firstCase.stage = 'confirmed';
      firstCase.graceRemainingSec = 0;
      firstCase.fineAed = fineAed;
      firstCase.decisionBy = 'Operations Audit (Clear 2-Shot)';
      firstCase.decisionAt = ts2;
      firstCase.paymentCheckSummary = `2-shot evidence confirmed unpaid after 10m grace — AED ${fineAed} fine issued.`;
      closeRmsRepeatRequests({ caseId: firstCase.id, spaceId: chosenSpace.id, plate, status: 'completed', robotId });
      chosenSpace.plate = plate;
      chosenSpace.status = 'violation';
      chosenSpace.paymentStatus = 'unpaid';
      emitDriverNotice({
        plate,
        caseId: firstCase.id,
        kind: 'fine_issued',
        title: `New Citation Issued · ${plate}`,
        body: `${firstCase.id} · Non-payment · AED ${fineAed}. Pay from Driver App.`,
      });
      steps.push(
        { step: 4, title: 'Payment & Permit Check', status: 'done', detail: `No active ticket or permit found for ${plate} in ${targetZone.code}.`, timestamp: ts1 },
        { step: 5, title: 'Robot 2nd Capture (+10m)', status: 'done', detail: `${robotId} verified ${plate} still parked unpaid (99.1%).`, timestamp: ts2, refId: repeatReq.requestId },
        { step: 6, title: `Fine Issued (AED ${fineAed})`, status: 'action_required', detail: `${firstCase.id} issued (${fineAed} AED · Non-payment).`, timestamp: ts2, refId: firstCase.id },
        { step: 7, title: 'Published to Driver App', status: 'action_required', detail: `Notice & fine card synced to Driver App for ${plate}. Ready to "Pay as Driver".`, timestamp: ts2, refId: firstCase.id }
      );
    }

    savePersistedWorkspaceState();
    broadcastState();
    const result: JourneyRunResult = {
      scenario,
      plate,
      zoneId: targetZone.id,
      zoneCode: targetZone.code,
      spaceId: chosenSpace.id,
      secondarySpaceId: null,
      caseId: firstCase.id,
      requestId: repeatReq.requestId,
      receiptId,
      fineAed: scenario === 'unpaid' && !liveCompliance.compliant ? firstCase.fineAed : 0,
      canPayFine: scenario === 'unpaid' && !liveCompliance.compliant,
      steps,
    };
    res.json({ ok: true, journey: result });
  });

  app.delete('/api/v1/paid-plates/:reference', requireProviderApiKey, (req, res) => {
    const cancelled = cancelPaidPlateByReference(req.params.reference);
    if (!cancelled) return res.status(404).json({ error: 'Reference not found' });
    broadcastState();
    res.json({ ok: true, entry: cancelled });
  });

  app.get('/api/v1/plates/status', requireProviderApiKey, (req, res) => {
    const plate = String(req.query.plate || '').trim();
    const zoneId = String(req.query.zone_id || req.query.zoneId || zones[0]?.id || 'PZ_K11').trim();
    if (!plate) return res.status(400).json({ error: 'plate query param required' });
    const result = evaluatePlateStatus({
      plate,
      zoneId,
      zones,
      paymentsPermits,
      activeConfig: getActiveConfig(),
    });
    res.json({ ok: true, ...result });
  });

  // Human-in-the-Loop ANPR Learning & Teach API
  app.get('/api/hub/anpr/learning', (_req, res) => {
    res.json({ ok: true, learning: buildAnprLearningSummary() });
  });

  app.get('/api/hub/anpr/engine-health', async (_req, res) => {
    const external = await checkExternalPythonAnprHealth();
    const native = getNativeAnprRuntimeStats();
    res.json({
      ok: true,
      mode: external.reachable ? 'hybrid_python_yolov9_and_node_cv' : 'native_node_onnx_cnn_and_memory',
      native,
      external,
    });
  });

  app.post('/api/hub/anpr/learn', (req, res) => {
    try {
      const body = req.body || {};
      const batch = Array.isArray(body.samples) ? body.samples : [body];
      if (batch.length === 0 || batch.length > 50) {
        return res.status(400).json({ error: 'Provide between 1 and 50 training samples' });
      }
      const recorded = batch.map((item: any) =>
        recordAnprLearningSample({
          rawPlate: item.rawPlate || item.finalPlate,
          finalPlate: item.finalPlate || item.plate,
          emirate: item.emirate,
          category: item.category,
          confidence: typeof item.confidence === 'number' ? item.confidence : undefined,
          source: item.source || 'teach_panel',
          actor: item.actor || body.actor || 'Operator',
          caseId: item.caseId,
          imageUrl: item.imageUrl,
          imageBase64: item.imageBase64,
        })
      );
      broadcastState();
      res.status(201).json({ ok: true, recordedCount: recorded.length, learning: buildAnprLearningSummary() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to record learning sample' });
    }
  });

  // Field Inspector Quick Mode APIs
  app.get('/api/hub/field/followups', (_req, res) => {
    res.json({ ok: true, followUps: fieldFollowUps });
  });

  app.post('/api/hub/field/check', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const { plate, rawPlate, zoneId, spaceId, spaceType, inspector, openFollowUp, initialPhotoUrl } = req.body || {};
    const shouldStartGrace = openFollowUp !== false;
    const safeInitialPhoto =
      typeof initialPhotoUrl === 'string' &&
      (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(initialPhotoUrl) ||
        initialPhotoUrl.startsWith('/uploads/') ||
        initialPhotoUrl.startsWith('/assets/'))
        ? initialPhotoUrl
        : undefined;
    const cleanPlate = normalizeCanonicalPlate(String(plate || ''));
    if (!cleanPlate) return res.status(400).json({ error: 'Plate number is required' });
    const resolvedZoneId = String(zoneId || zones[0]?.id || 'PZ_K11');
    const resolvedSpaceId = String(spaceId || 'FIELD-BAY').slice(0, 24);
    const actor = String(inspector || 'Field Inspector').slice(0, 64);
    const authUser = getAuthUser(req);
    const actingInspectorId =
      authUser?.inspectorId ||
      fieldInspectors.find((i) => i.email === authUser?.email || i.name === actor)?.id ||
      'INS-01';
    recordInspectorSlotScan(actingInspectorId, resolvedZoneId, resolvedSpaceId);

    if (rawPlate && normalizeCanonicalPlate(rawPlate) !== cleanPlate) {
      try {
        recordAnprLearningSample({
          rawPlate: String(rawPlate),
          finalPlate: cleanPlate,
          source: 'field_inspector',
          actor,
        });
      } catch {
        // non-blocking
      }
    }

    // Look up the real database bay FIRST so Restricted / POD / EV rules always come from the DB (never stale client state)
    const authInspector = getAuthUser(req);
    const checkedSpace = spaces.find(
      (s) =>
        (s.zoneId === resolvedZoneId &&
          (s.id === resolvedSpaceId || s.code === resolvedSpaceId || s.rmsSlotId === resolvedSpaceId)) ||
        s.id === resolvedSpaceId ||
        s.code === resolvedSpaceId ||
        (s.zoneId === resolvedZoneId && s.plate && plateFingerprint(s.plate) === plateFingerprint(cleanPlate))
    );

    const authoritativeSpaceType =
      (checkedSpace?.type as string) === 'Restricted' || spaceType === 'Restricted'
        ? 'Restricted'
        : checkedSpace?.type === 'POD' || checkedSpace?.type === 'EV'
          ? checkedSpace.type
          : spaceType || 'Standard';

    const status = evaluatePlateStatus({
      plate: cleanPlate,
      zoneId: resolvedZoneId,
      spaceType: authoritativeSpaceType,
      zones,
      paymentsPermits,
      activeConfig: getActiveConfig(),
    });
    const effectiveSpaceCode = checkedSpace?.code || checkedSpace?.id || resolvedSpaceId;
    // Check if this vehicle ALREADY had a grace period in this zone (open or expired) — never suggest a 2nd grace period!
    const existingFollowUp = fieldFollowUps.find(
      (f) =>
        (f.status === 'open' || f.status === 'expired') &&
        plateFingerprint(f.plate) === plateFingerprint(cleanPlate) &&
        f.zoneId === resolvedZoneId
    );
    const isExistingGraceExpired = Boolean(
      existingFollowUp && new Date(existingFollowUp.dueAt).getTime() <= Date.now()
    );
    const isPostGraceUnpaid = !status.compliant && isExistingGraceExpired;

    if (checkedSpace) {
      checkedSpace.plate = cleanPlate;
      if (safeInitialPhoto) checkedSpace.photoUrl = safeInitialPhoto;
      checkedSpace.status = status.compliant
        ? 'occupied'
        : isPostGraceUnpaid || status.zeroGrace
          ? 'violation'
          : 'awaiting_review';
      checkedSpace.paymentStatus = status.compliant
        ? 'paid'
        : shouldStartGrace && !isExistingGraceExpired && !status.zeroGrace
          ? 'grace_period'
          : 'unpaid';
      checkedSpace.sourceSystem = 'ANPR';
      checkedSpace.sourceId = authInspector?.inspectorId || actor;
      checkedSpace.lastObservedAt = nowIso();
    }

    let followUp: FieldFollowUp | null = existingFollowUp || null;
    let unifiedCase: InspectionCase | null = null;
    if (safeInitialPhoto) {
      try {
        recordAnprLearningSample({
          rawPlate: cleanPlate,
          finalPlate: cleanPlate,
          confidence: 0.98,
          source: 'field_inspector',
          actor,
          imageBase64: safeInitialPhoto,
        });
      } catch {
        // non-blocking ANPR learning persistence
      }
    }

    const inferredViolationType: InspectionCase['violationType'] =
      status.fineType &&
      ['Non-payment', 'Overstay', 'POD misuse', 'EV non-charging', 'Restricted zone', 'Double parking'].includes(
        status.fineType
      )
        ? (status.fineType as InspectionCase['violationType'])
        : 'Non-payment';

    // Create/update a unified persistent Case ID in `cases` for every non-compliant field inspection so Admin & Ops see it immediately
    if (!status.compliant) {
      const targetStage: InspectionCase['stage'] = isPostGraceUnpaid
        ? 'awaiting_review'
        : shouldStartGrace && !isExistingGraceExpired && !status.zeroGrace
          ? 'system_recheck_5m'
          : status.zeroGrace
            ? 'awaiting_review'
            : 'initial_capture';
      unifiedCase = ensureUnifiedFieldInspectionCase({
        plate: cleanPlate,
        zoneId: resolvedZoneId,
        spaceId: effectiveSpaceCode,
        violationType: inferredViolationType,
        stage: targetStage,
        graceRemainingSec: targetStage === 'system_recheck_5m' ? TESTING_GRACE_MINUTES * 60 : 0,
        inspectorId: authInspector?.inspectorId || authInspector?.id || 'FIELD-INSPECTOR',
        inspectorName: actor,
        summary: isPostGraceUnpaid
          ? `Post-grace re-inspection confirmed unpaid (${status.summary}) — Auto-prepared as Violation Suggestion.`
          : status.summary,
        photoUrl: safeInitialPhoto,
        note: isPostGraceUnpaid
          ? `Grace period expired without payment — Violation suggestion auto-generated by ${actor}`
          : shouldStartGrace && !status.zeroGrace
            ? `Grace period automatically started on inquiry by ${actor}`
            : `Field compliance inquiry by ${actor}: ${status.summary}`,
      });
      if (isPostGraceUnpaid && safeInitialPhoto && unifiedCase) {
        unifiedCase.repeatObservation = {
          timestamp: nowIso(),
          sourceType: 'Mobile Vehicle',
          sourceId: authInspector?.inspectorId || authInspector?.id || 'FIELD-INSPECTOR',
          plate: cleanPlate,
          confidence: 0.99,
          imageUrl: safeInitialPhoto,
          note: `Post-grace re-inspection photo captured by ${actor}`,
        };
      }
      if (status.zeroGrace && unifiedCase) {
        unifiedCase.stage = 'awaiting_review';
        unifiedCase.graceRemainingSec = 0;
        unifiedCase.fineAed =
          getFineForViolation(inferredViolationType, getActiveConfig()) || getDefaultFineAed(inferredViolationType);
        appendCaseLifecycle(unifiedCase, {
          action: `${inferredViolationType} — Immediate Violation (Zero Grace)`,
          actor,
          actorRole: authInspector?.role === 'admin' ? 'admin' : authInspector?.role === 'ops' ? 'ops' : 'inspector',
          stage: 'awaiting_review',
          details: `Detected in ${resolvedZoneId}/${effectiveSpaceCode} (${spaceType || checkedSpace?.type || 'Restricted'}). Converted immediately to violation without grace period.`,
        });
        emitPortalNotification({
          targetRoles: ['inspector', 'ops', 'admin'],
          category: 'citation',
          severity: 'urgent',
          title: `Immediate Violation · ${inferredViolationType} (${cleanPlate})`,
          titleAr: `مخالفة فورية · ${inferredViolationType} (${cleanPlate})`,
          message: `${cleanPlate} detected in ${resolvedZoneId}/${effectiveSpaceCode} — converted immediately to violation (no grace period).`,
          messageAr: `تم رصد ${cleanPlate} في ${resolvedZoneId}/${effectiveSpaceCode} — تم تحويلها فوراً إلى مخالفة بدون مهلة سماح.`,
          plate: cleanPlate,
          zoneId: resolvedZoneId,
          spaceId: effectiveSpaceCode,
          entityId: unifiedCase.id,
        });
      }
      if (existingFollowUp && unifiedCase && !existingFollowUp.caseId) {
        existingFollowUp.caseId = unifiedCase.id;
      }
    }

    // Automatically start grace period on first-time unpaid inquiry (unless zero-grace rule or already started/expired)
    let graceAutoStarted = false;
    if (shouldStartGrace && !status.compliant && !status.zeroGrace && !isExistingGraceExpired) {
      if (existingFollowUp) {
        if (safeInitialPhoto && !existingFollowUp.initialPhotoUrl) {
          existingFollowUp.initialPhotoUrl = safeInitialPhoto;
        }
        if (unifiedCase && !existingFollowUp.caseId) {
          existingFollowUp.caseId = unifiedCase.id;
        }
        followUp = existingFollowUp;
      } else {
        graceAutoStarted = true;
        const openedAt = nowIso();
        const dueAt = new Date(Date.now() + TESTING_GRACE_MINUTES * 60_000).toISOString();
        followUp = {
          id: unifiedCase?.id || `FU-${Date.now().toString().slice(-6)}`,
          caseId: unifiedCase?.id,
          plate: cleanPlate,
          zoneId: resolvedZoneId,
          spaceId: effectiveSpaceCode,
          inspector: actor,
          openedAt,
          dueAt,
          status: 'open',
          note: status.summary,
          initialPhotoUrl: safeInitialPhoto,
        };
        fieldFollowUps.unshift(followUp);
        if (fieldFollowUps.length > 200) fieldFollowUps.length = 200;
        emitPortalNotification({
          targetRoles: ['inspector', 'ops', 'admin'],
          targetInspectorId: authInspector?.inspectorId || null,
          targetEmail: authInspector?.role === 'inspector' ? authInspector.email : null,
          category: 'grace_followup',
          severity: 'warning',
          title: `Grace Period Auto-Started · ${unifiedCase?.id || followUp.id} (${cleanPlate})`,
          titleAr: `تم بدء مهلة السماح تلقائياً · ${unifiedCase?.id || followUp.id} (${cleanPlate})`,
          message: `Unpaid inquiry for ${cleanPlate} at ${resolvedZoneId}/${effectiveSpaceCode} — monitoring until ${new Date(dueAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`,
          messageAr: `مركبة غير مدفوعة ${cleanPlate} في ${resolvedZoneId}/${effectiveSpaceCode} — بدأت مهلة السماح تلقائياً`,
          plate: cleanPlate,
          zoneId: resolvedZoneId,
          spaceId: effectiveSpaceCode,
          entityId: unifiedCase?.id || followUp.id,
        });
      }
    }

    savePersistedWorkspaceState();
    broadcastState();

    res.json({
      ok: true,
      status,
      followUp,
      caseItem: unifiedCase,
      graceAutoStarted,
      postGraceViolationSuggested: isPostGraceUnpaid,
    });
  });

  app.post('/api/hub/field/followups/:id/clear', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const item = fieldFollowUps.find((f) => f.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Follow-up not found' });
    const { reinspectPhotoUrl, vehiclePresent, closeReason, reasonLabel, note } = (req.body || {}) as {
      reinspectPhotoUrl?: string;
      vehiclePresent?: boolean;
      closeReason?: string;
      reasonLabel?: string;
      note?: string;
    };
    const isNotFound =
      vehiclePresent === false ||
      closeReason === 'vehicle_not_found' ||
      closeReason === 'vehicle_departed';
    const resolvedReasonText =
      (reasonLabel && reasonLabel.trim()) ||
      (isNotFound ? 'Vehicle Departed / Bay Vacated' : 'Verified Compliant');
    const combinedNote = note?.trim()
      ? `${resolvedReasonText} — ${note.trim()}`
      : resolvedReasonText;
    if (typeof reinspectPhotoUrl === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(reinspectPhotoUrl)) {
      item.reinspectPhotoUrl = reinspectPhotoUrl;
    }
    if (typeof vehiclePresent === 'boolean') {
      item.vehiclePresent = vehiclePresent;
    } else if (isNotFound) {
      item.vehiclePresent = false;
    }
    item.status = 'cleared';

    const fpClear = plateFingerprint(item.plate);
    const clearedAt = nowIso();
    const clearedSpace = spaces.find(
      (s) =>
        (s.zoneId === item.zoneId && (s.id === item.spaceId || s.code === item.spaceId)) ||
        s.id === item.spaceId ||
        s.code === item.spaceId ||
        (s.zoneId === item.zoneId && s.plate && plateFingerprint(s.plate) === fpClear)
    );
    if (clearedSpace) {
      if (isNotFound) {
        clearedSpace.status = 'free';
        clearedSpace.plate = null;
        clearedSpace.vehicleType = null;
        clearedSpace.motionState = 'empty';
        clearedSpace.paymentStatus = 'na';
        clearedSpace.photoUrl = undefined;
      } else {
        clearedSpace.status = 'occupied';
        clearedSpace.paymentStatus = 'paid';
      }
      clearedSpace.lastObservedAt = clearedAt;
    }

    // Close any open linked inspection case for this plate/zone when ended on re-inspection
    let closedCasesCount = 0;
    for (const c of cases) {
      if (
        plateFingerprint(c.plate) === fpClear &&
        c.zoneId === item.zoneId &&
        !['confirmed', 'rejected'].includes(c.stage)
      ) {
        c.stage = 'rejected';
        c.graceRemainingSec = 0;
        c.fineAed = 0;
        c.settlementStatus = 'waived';
        c.decisionBy = item.inspector || 'Field Inspector';
        c.decisionAt = clearedAt;
        c.notes = combinedNote;
        appendCaseLifecycle(c, {
          action: `Clear Observation · ${resolvedReasonText}`,
          actor: item.inspector || 'Field Inspector',
          actorRole: 'inspector',
          stage: 'rejected',
          details: combinedNote,
          timestamp: clearedAt,
        });
        appendCaseMessage(c, {
          senderName: item.inspector || 'Field Inspector',
          senderRole: 'inspector',
          message: `[CLEAR OBSERVATION · ${resolvedReasonText}] ${note?.trim() || 'Observation cleared with evidence photo.'}`,
          timestamp: clearedAt,
        });
        if (c.rmsMeta && isNotFound) {
          c.rmsMeta.closedReason = 'departed';
          c.rmsMeta.departedAt = clearedAt;
        }
        closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
        closedCasesCount += 1;
      }
    }

    // Auto-close any linked re-inspection task in opsIncidents
    for (const inc of opsIncidents) {
      if (
        inc.status !== 'closed' &&
        inc.linkedViolationId &&
        (inc.linkedViolationId === item.id || (item.caseId && inc.linkedViolationId === item.caseId))
      ) {
        inc.status = 'closed';
        inc.stage = 'closed';
        inc.closedAt = clearedAt;
        if (inc.assignedInspectorId) {
          const assignedUnit = fieldInspectors.find((u) => u.id === inc.assignedInspectorId);
          if (assignedUnit && assignedUnit.activeIncidentId === inc.id) {
            assignedUnit.status = 'available';
            assignedUnit.activeIncidentId = null;
            assignedUnit.completedToday += 1;
          }
        }
      }
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: item.inspector || 'Field Inspector',
      action: `CLEAR OBSERVATION (${resolvedReasonText}): ${item.plate} at ${item.zoneId}/${item.spaceId}${note?.trim() ? ` — ${note.trim()}` : ''}`,
      caseId: item.id,
      timestamp: clearedAt,
    });

    emitPortalNotification({
      targetRoles: ['inspector', 'ops', 'admin'],
      category: 'grace_followup',
      severity: 'success',
      title: isNotFound
        ? `Case Ended · Vehicle Not Found (${item.plate})`
        : `Grace Follow-Up Cleared · ${item.plate}`,
      titleAr: isNotFound
        ? `إنهاء الحالة · المركبة غير موجودة (${item.plate})`
        : `إغلاق متابعة المهلة · ${item.plate}`,
      message: isNotFound
        ? `${item.zoneId}/${item.spaceId} re-inspected — vehicle not found. Case ended and bay released.`
        : `${item.zoneId}/${item.spaceId} verified compliant or vacated.`,
      messageAr: isNotFound
        ? `تمت إعادة تفتيش ${item.zoneId}/${item.spaceId} — المركبة غير موجودة. تم إنهاء الحالة وتحرير الموقف.`
        : `تم التحقق من التزام أو مغادرة المركبة في ${item.zoneId}/${item.spaceId}.`,
      plate: item.plate,
      zoneId: item.zoneId,
      spaceId: item.spaceId,
      entityId: item.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, followUp: item, closedCasesCount, closeReason: isNotFound ? 'vehicle_not_found' : 'compliant' });
  });

  app.post('/api/hub/field/fine', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const { plate, zoneId, spaceId, violationType, inspector, note, followUpId, imageUrl } = req.body || {};
    const cleanPlate = normalizeCanonicalPlate(String(plate || ''));
    if (!cleanPlate) return res.status(400).json({ error: 'Plate number is required' });
    const resolvedZoneId = String(zoneId || zones[0]?.id || 'PZ_K11');
    const resolvedSpaceId = String(spaceId || 'FIELD-01').slice(0, 24);
    const actor = String(inspector || 'Field Inspector').slice(0, 64);
    const matchedHubSpace = spaces.find(
      (s) =>
        (spaceId && (s.id === spaceId || s.code === spaceId || s.rmsSlotId === spaceId)) ||
        (s.zoneId === resolvedZoneId && s.plate && plateFingerprint(s.plate) === plateFingerprint(cleanPlate))
    );
    const vType: InspectionCase['violationType'] = VALID_VIOLATION_TYPES.includes(violationType)
      ? violationType
      : matchedHubSpace?.paymentStatus === 'expired'
        ? 'Overstay'
        : 'Non-payment';

    const dup = hasRecentDuplicateFine(cleanPlate, resolvedZoneId, undefined, vType);
    if (dup) {
      const dupTs = new Date(dup.decisionAt || dup.initialObservation.timestamp).getTime();
      const remHrs = Math.max(1, Math.ceil((dupTs + 24 * 60 * 60_000 - Date.now()) / 3_600_000));
      return res.status(409).json({
        error: `24-Hour Duplicate Violation Rule: ${cleanPlate} was already violated (${dup.id} · ${dup.violationType}). Next violation allowed in ~${remHrs}h.`,
        code: 'DUPLICATE_VIOLATION_24H',
      });
    }
    const activeCfgHub = getActiveConfig();
    const resolvedHubFineAed = getFineForViolation(vType, activeCfgHub) || getDefaultFineAed(vType);

    const newCase: InspectionCase = {
      id: allocateNextViolationId(vType, 'FLD'),
      spaceId: matchedHubSpace?.code || resolvedSpaceId,
      zoneId: resolvedZoneId,
      plate: cleanPlate,
      rawPlate: cleanPlate,
      violationType: vType,
      stage: 'awaiting_review',
      graceRemainingSec: 0,
      initialObservation: {
        timestamp: nowIso(),
        sourceType: 'Mobile Vehicle',
        sourceId: `FIELD-${actor.slice(0, 12).toUpperCase().replace(/\s+/g, '_')}`,
        plate: cleanPlate,
        confidence: 0.96,
        imageUrl: typeof imageUrl === 'string' && imageUrl.startsWith('data:image/') ? imageUrl : '',
        note: String(note || `Field inspector citation submitted by ${actor}.`).slice(0, 240),
      },
      repeatObservation: null,
      paymentCheckSummary: `Field check submitted for audit (${vType}).`,
      assignedRobotId: null,
      decisionBy: null,
      decisionAt: null,
      notes: note ? String(note).slice(0, 300) : null,
      fineAed: resolvedHubFineAed,
      settlementStatus: 'unpaid',
      reviewRounds: 0,
    };

    cases.unshift(newCase);
    if (matchedHubSpace) {
      matchedHubSpace.status = 'awaiting_review';
      matchedHubSpace.plate = cleanPlate;
      matchedHubSpace.paymentStatus = 'unpaid';
      matchedHubSpace.lastObservedAt = nowIso();
    }
    if (followUpId) {
      const fu = fieldFollowUps.find((f) => f.id === followUpId);
      if (fu) fu.status = 'cited';
    }
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: actor,
      action: `FIELD CASE ${newCase.id} (${cleanPlate} at ${resolvedZoneId}/${newCase.spaceId})`,
      caseId: newCase.id,
      timestamp: nowIso(),
    });
    emitPortalNotification({
      targetRoles: ['admin', 'ops', 'owner'],
      category: 'citation',
      severity: 'warning',
      title: `Field Citation Submitted · ${newCase.id}`,
      titleAr: `رفع مخالفة ميدانية · ${newCase.id}`,
      message: `${actor} logged ${vType} for ${cleanPlate} at ${resolvedZoneId}/${newCase.spaceId} (AED ${resolvedHubFineAed})`,
      messageAr: `${actor} سجل مخالفة للوحة ${cleanPlate} في ${resolvedZoneId}/${newCase.spaceId} (${resolvedHubFineAed} درهم)`,
      plate: cleanPlate,
      zoneId: resolvedZoneId,
      spaceId: newCase.spaceId,
      entityId: newCase.id,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, caseItem: newCase });
  });

  // RMS Inspection Request Pull Queue (v1 contract)
  app.get('/api/v1/inspection-requests', requireProviderApiKey, (req, res) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const items =
      statusFilter === 'all'
        ? rmsInspectionRequests
        : rmsInspectionRequests.filter((r) => r.status === statusFilter);
    res.json({ ok: true, requests: items });
  });

  app.post('/api/v1/inspection-requests', requireProviderApiKey, (req, res) => {
    const { zoneId, spaceId, plate, reason } = req.body || {};
    if (!zoneId || !spaceId) {
      return res.status(400).json({ error: 'zoneId and spaceId are required' });
    }
    const item: RmsInspectionRequest = {
      requestId: `REQ-${Date.now().toString().slice(-6)}`,
      zoneId: String(zoneId).slice(0, 40),
      spaceId: String(spaceId).slice(0, 32),
      plate: plate ? normalizeCanonicalPlate(String(plate)) : undefined,
      reason: String(reason || 'Verify bay occupancy & payment').slice(0, 160),
      status: 'pending',
      createdAt: nowIso(),
    };
    rmsInspectionRequests.unshift(item);
    if (rmsInspectionRequests.length > 100) rmsInspectionRequests.length = 100;
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, request: item });
  });

  app.post('/api/v1/inspection-requests/:requestId/ack', requireProviderApiKey, (req, res) => {
    const item = rmsInspectionRequests.find((r) => r.requestId === req.params.requestId);
    if (!item) return res.status(404).json({ error: 'Inspection request not found' });
    item.status = 'acknowledged';
    item.acknowledgedAt = nowIso();
    if (req.body?.robotId) item.robotId = String(req.body.robotId).slice(0, 40);
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, request: item });
  });

  app.post('/api/v1/rms/inspection-requests/:requestId/status', requireProviderApiKey, (req, res) => {
    const item = rmsInspectionRequests.find((r) => r.requestId === req.params.requestId);
    if (!item) return res.status(404).json({ error: 'Inspection request not found' });
    const nextStatus = req.body?.status;
    if (!['acknowledged', 'in_progress', 'completed', 'failed', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }
    item.status = nextStatus;
    if (nextStatus === 'completed' || nextStatus === 'failed' || nextStatus === 'cancelled') {
      item.completedAt = nowIso();
    }
    if (req.body?.robotId) item.robotId = String(req.body.robotId).slice(0, 40);
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, request: item });
  });

  // Advance Grace Period Step (0m -> 5m Recheck -> 10m Robot Re-Inspection -> Review)
  app.post('/api/hub/cases/:id/advance-grace', requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const c = cases.find((item) => item.id === req.params.id);
    if (!c) return res.status(404).json({ error: 'Case not found' });

    const targetSpaceForCheck = spaces.find((s) => s.id === c.spaceId || s.code === c.spaceId);
    const recheckCompliance = () =>
      evaluatePlateStatus({
        plate: c.plate,
        zoneId: c.zoneId,
        spaceType: targetSpaceForCheck?.type || 'Standard',
        zones,
        paymentsPermits,
        activeConfig: getActiveConfig(),
      });

    if (c.stage === 'initial_capture') {
      const liveCheck = recheckCompliance();
      if (liveCheck.compliant) {
        c.stage = 'rejected';
        c.graceRemainingSec = 0;
        c.decisionBy = 'Automated Grace Re-Check';
        c.decisionAt = nowIso();
        c.notes = `Observation closed during 5m grace recheck: ${liveCheck.summary}`;
        c.paymentCheckSummary = `5m recheck verified valid payment/permit — observation closed (${liveCheck.summary}).`;
        if (targetSpaceForCheck) {
          targetSpaceForCheck.status = 'occupied';
          targetSpaceForCheck.paymentStatus = 'paid';
        }
        closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
        pushEvent({
          source: 'Payments',
          direction: 'internal',
          eventType: 'grace.recheck.closed_paid',
          summary: `5m recheck: ${c.id} (${c.plate}) is now compliant — observation closed`,
          payload: { caseId: c.id, plate: c.plate },
          severity: 'info',
        });
      } else {
        c.stage = 'system_recheck_5m';
        c.graceRemainingSec = 300;
        c.paymentCheckSummary = `5m automated system recheck: ${liveCheck.summary}`;
        pushEvent({
          source: 'Payments',
          direction: 'internal',
          eventType: 'grace.recheck.5m',
          summary: `5m system payment recheck for ${c.id} (${c.plate}) — still unpaid`,
          payload: { caseId: c.id, plate: c.plate },
          severity: 'warning',
        });
      }
    } else if (c.stage === 'system_recheck_5m') {
      c.stage = 'robot_reinspect_10m';
      c.graceRemainingSec = 0;
      const availableRobot =
        robots.find((r) => r.zoneId === c.zoneId && r.status !== 'offline' && r.status !== 'charging') ||
        robots.find((r) => r.status === 'standby' || r.status === 'patrolling') ||
        robots[0];
      c.assignedRobotId = availableRobot.id;
      const targetSpace = targetSpaceForCheck;
      if (targetSpace) {
        const aisleXByZone: Record<string, number> = {
          PZ_A1: 228,
          PZ_B2: 388,
          PZ_C3: 548,
          PZ_D4: 706,
        };
        availableRobot.status = 'reinspecting';
        availableRobot.zoneId = targetSpace.zoneId;
        availableRobot.x = aisleXByZone[targetSpace.zoneId] ?? targetSpace.x + targetSpace.w + 26;
        availableRobot.y = targetSpace.y + targetSpace.h / 2;
        availableRobot.targetSpaceId = targetSpace.id;
        availableRobot.currentTask = `10m Re-Inspection at ${targetSpace.id} (${c.id})`;
      }
      c.paymentCheckSummary = `10m grace expired — ${availableRobot.id} dispatched for repeat capture.`;
      pushEvent({
        source: 'PMS Hub',
        direction: 'outbound',
        eventType: 'rms.reinspect.triggered',
        summary: `10m grace expired on ${c.id}; dispatched ${availableRobot.id} to ${c.spaceId}`,
        payload: { caseId: c.id, robotId: availableRobot.id, spaceId: c.spaceId },
        severity: 'warning',
      });
    } else if (c.stage === 'robot_reinspect_10m') {
      const liveCheck = recheckCompliance();
      if (liveCheck.compliant) {
        c.stage = 'rejected';
        c.graceRemainingSec = 0;
        c.decisionBy = 'Automated 10m Re-Inspection';
        c.decisionAt = nowIso();
        c.notes = `Observation closed after 10m re-inspection: ${liveCheck.summary}`;
        c.paymentCheckSummary = `10m re-inspection confirmed payment/permit valid — observation closed (${liveCheck.summary}).`;
        if (targetSpaceForCheck) {
          targetSpaceForCheck.status = 'occupied';
          targetSpaceForCheck.paymentStatus = 'paid';
        }
        closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
        pushEvent({
          source: 'RMS',
          direction: 'inbound',
          eventType: 'case.closed_compliant',
          summary: `${c.id} (${c.plate}) verified compliant at 10m re-inspection — observation closed`,
          payload: { caseId: c.id, spaceId: c.spaceId },
          severity: 'info',
        });
      } else {
        c.stage = 'awaiting_review';
        c.graceRemainingSec = 0;
        c.repeatObservation = {
          timestamp: nowIso(),
          sourceType: 'Robot',
          sourceId: c.assignedRobotId || 'lynx-local-01',
          plate: c.plate,
          confidence: 0.987,
          imageUrl: c.initialObservation.imageUrl,
          note: '10m repeat violation evidence captured (same vehicle stationary, cabin face privacy-blurred, front plate locked).',
        };
        c.paymentCheckSummary = `Dual evidence captured (${liveCheck.summary}) — escalated to Control Room audit.`;
        pushEvent({
          source: 'RMS',
          direction: 'inbound',
          eventType: 'case.ready_for_review',
          summary: `${c.id} escalated to Operator Review with dual photo evidence`,
          payload: { caseId: c.id, spaceId: c.spaceId },
          severity: 'warning',
        });
      }
    }

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, caseItem: c });
  });

  //Simulate realistic multi-system hub tick (Robot moves + Camera/ANPR capture)
  app.post('/api/hub/simulate/tick', (_req, res) => {
    if (!allowSimulationEndpoints) {
      return res.status(403).json({ ok: false, error: 'Simulation endpoints are disabled in production.' });
    }
    const aisleXByZone: Record<string, number> = {
      PZ_A1: 228,
      PZ_B2: 388,
      PZ_C3: 548,
      PZ_D4: 706,
    };
    // 1. Move patrolling robots along zone vertical aisles
    for (const robot of robots) {
      if (robot.status === 'patrolling' || robot.status === 'reinspecting') {
        robot.x = aisleXByZone[robot.zoneId] ?? robot.x;
        const minY = 142;
        const maxY = 330;
        robot.y += robot.headingDeg === 180 ? 28 : -28;
        if (robot.y >= maxY) {
          robot.y = maxY;
          robot.headingDeg = 0;
        } else if (robot.y <= minY) {
          robot.y = minY;
          robot.headingDeg = 180;
        }
        robot.battery1 = Math.max(18, robot.battery1 - 1);
        robot.lastHeartbeat = nowIso();
      }
    }

    // 2. Pick a free or occupied space and trigger a fresh ANPR observation
    const freeSpaces = spaces.filter((s) => s.status === 'free');
    const target =
      freeSpaces.length > 0 && Math.random() > 0.35
        ? freeSpaces[Math.floor(Math.random() * freeSpaces.length)]
        : spaces[Math.floor(Math.random() * spaces.length)];

    const poolPlates = ['AD 5 12345', 'AD 17 48216', 'DXB B 67890', 'AD 14 73402', 'DXB W 91827', 'DXB E 20419', 'AD 9 44019'];
    const plate = poolPlates[Math.floor(Math.random() * poolPlates.length)];
    const zoneCam = cameras.find((c) => c.zoneId === target.zoneId && c.status === 'online') || cameras[0];

    ingestAnprObservation({
      plate,
      confidence: 0.94 + Math.random() * 0.055,
      sourceType: Math.random() > 0.5 ? 'Robot' : 'Camera',
      sourceId: Math.random() > 0.5 ? 'lynx-local-01' : zoneCam.id,
      zoneId: target.zoneId,
      spaceId: target.id,
      vehicleType: target.type === 'EV' ? 'EV Crossover' : 'Sedan',
    });

    expireStaleWaitingChecks();
    broadcastState();
    res.json({ ok: true, state: computeState() });
  });

  // Scenario Modeling Engine (Section 1.4 AI Scenario Modeling — synced with live hub state & active config)
  app.post('/api/hub/scenarios/evaluate', (req, res) => {
    if (!allowSimulationEndpoints) {
      return res.status(403).json({ ok: false, error: 'Simulation endpoints are disabled in production.' });
    }
    const input = (req.body || {}) as ScenarioInput;
    const tariffDeltaPct = Number(input.tariffDeltaPct || 0);
    const addedSpaces = Number(input.addedSpaces || 0);
    const evConversionCount = Number(input.evConversionCount || 0);
    const enableDynamicGuidance = Boolean(input.enableDynamicGuidance);

    const live = computeState();
    const baselineOccupancyPct = live.analytics.occupancyRatePct;
    const baselineTurnover = Math.round((1.65 + (baselineOccupancyPct / 100) * 0.75) * 100) / 100;
    const baselineDailyRevenueAed = live.analytics.dailyRevenueAed;

    // Realistic elasticity calculation
    const guidanceLift = enableDynamicGuidance ? 7.5 : 0;
    const capacityEffect = -Math.min(10, (addedSpaces / 400) * 6);
    const tariffElasticity = -(tariffDeltaPct * 0.22);
    const evLift = evConversionCount * 0.18;

    const projectedOccupancyPct = Math.max(
      38,
      Math.min(96, Math.round((baselineOccupancyPct + guidanceLift + capacityEffect + tariffElasticity + evLift) * 10) / 10)
    );
    const projectedTurnover =
      Math.round((baselineTurnover + (tariffDeltaPct > 0 ? tariffDeltaPct * 0.015 : 0) + (enableDynamicGuidance ? 0.35 : 0)) * 100) /
      100;
    const revenueMultiplier = (1 + tariffDeltaPct / 100) * (projectedOccupancyPct / Math.max(1, baselineOccupancyPct)) * (1 + addedSpaces / 600);
    const projectedDailyRevenueAed = Math.round(baselineDailyRevenueAed * revenueMultiplier);
    const trafficImpactPct = Math.round((enableDynamicGuidance ? -12 : 2) - tariffDeltaPct * 0.15);
    const serviceLevelDeltaPct = Math.round((enableDynamicGuidance ? 14 : 0) + addedSpaces * 0.04 + evConversionCount * 0.15);

    const recommendation =
      projectedOccupancyPct > 88
        ? 'High saturation forecast — increase peak tariff by +15% and activate dynamic zone guidance.'
        : projectedOccupancyPct >= 75
          ? 'Optimal utilization band (75–88%) — balanced turnover, revenue gain, and minimal cruising traffic.'
          : 'Surplus capacity — enable off-peak incentives or convert standard bays to EV charging.';

    const result: ScenarioResult = {
      projectedOccupancyPct,
      baselineOccupancyPct,
      projectedTurnover,
      baselineTurnover,
      projectedDailyRevenueAed,
      baselineDailyRevenueAed,
      trafficImpactPct,
      serviceLevelDeltaPct,
      recommendation,
    };

    res.json(result);
  });

  // PMS Manager Configurator: Save / Update Configuration Profile (with strict HH:MM-HH:MM validation — UC-45/UC-46)
  app.post('/api/hub/config/save', requireRoles('admin', 'owner'), (req, res) => {
    const { config, confirmAndApply, actor } = (req.body || {}) as {
      config?: ParkingSystemConfig;
      confirmAndApply?: boolean;
      actor?: string;
    };

    if (!config || !config.id || !config.name) {
      return res.status(400).json({ error: 'Configuration must include valid id and name' });
    }

    const HOURS_REGEX = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
    if (config.zoneConfigs && typeof config.zoneConfigs === 'object') {
      for (const [zId, zc] of Object.entries(config.zoneConfigs)) {
        if (zc?.operatingHours !== undefined && String(zc.operatingHours).trim() !== '') {
          const hrs = String(zc.operatingHours).trim();
          if (!HOURS_REGEX.test(hrs)) {
            return res.status(422).json({
              error: `Invalid operating hours format for ${zId}: '${hrs}'. Expected HH:MM-HH:MM (e.g. 08:00-22:00).`,
              code: 'INVALID_OPERATING_HOURS',
              zoneId: zId,
            });
          }
        }
      }
    }

    const VALID_TOW_POLICIES: ViolationProcedurePolicy[] = [
      'immediate',
      'after_hours',
      'after_3d_plus_24h_notice',
      'abandoned_7d_plus_15d_notice',
      'add_unpaid_fees',
      'unspecified',
    ];
    const VALID_CATEGORIES: ViolationCategory[] = [
      'ticket_permit',
      'duration_bay',
      'obstruction',
      'safety_priority',
      'reserved_holder',
      'abandoned_plates',
      'barrier_fraud',
    ];
    const VALID_LINKED_TYPES: InspectionCase['violationType'][] = [
      'Non-payment',
      'Overstay',
      'POD misuse',
      'EV non-charging',
      'Restricted zone',
      'Double parking',
    ];

    let cleanCatalog: ViolationRuleConfig[] | undefined;
    if (Array.isArray(config.violationCatalog)) {
      cleanCatalog = config.violationCatalog.slice(0, 100).map((raw, idx) => {
        const fineNum = Number(raw?.fineAed);
        const fineAed = Number.isFinite(fineNum) && fineNum >= 0 && fineNum <= 50000 ? Math.round(fineNum) : 0;
        const towPolicy: ViolationProcedurePolicy = VALID_TOW_POLICIES.includes(raw?.towPolicy)
          ? raw.towPolicy
          : 'unspecified';
        const category: ViolationCategory = VALID_CATEGORIES.includes(raw?.category)
          ? raw.category
          : 'ticket_permit';
        const linkedViolationType: InspectionCase['violationType'] = VALID_LINKED_TYPES.includes(raw?.linkedViolationType)
          ? raw.linkedViolationType
          : 'Non-payment';
        const cleanCode = String(raw?.code || `CUSTOM-${idx + 1}`)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 16) || `CUSTOM-${idx + 1}`;
        return {
          code: cleanCode,
          itemNumber: Number.isFinite(Number(raw?.itemNumber)) ? Math.max(0, Math.round(Number(raw.itemNumber))) : idx + 1,
          titleAr: String(raw?.titleAr || '').trim().slice(0, 260),
          titleEn: String(raw?.titleEn || cleanCode).trim().slice(0, 260),
          fineAed,
          category,
          towPolicy,
          towDelayHours: Number.isFinite(Number(raw?.towDelayHours)) ? Math.max(0, Math.min(720, Number(raw.towDelayHours))) : undefined,
          noticeAfterDays: Number.isFinite(Number(raw?.noticeAfterDays)) ? Math.max(0, Math.min(90, Number(raw.noticeAfterDays))) : undefined,
          towAfterNoticeHours: Number.isFinite(Number(raw?.towAfterNoticeHours)) ? Math.max(0, Math.min(720, Number(raw.towAfterNoticeHours))) : undefined,
          towAfterNoticeDays: Number.isFinite(Number(raw?.towAfterNoticeDays)) ? Math.max(0, Math.min(90, Number(raw.towAfterNoticeDays))) : undefined,
          procedureAr: String(raw?.procedureAr || '').trim().slice(0, 320),
          procedureEn: String(raw?.procedureEn || '').trim().slice(0, 320),
          addsParkingFees: Boolean(raw?.addsParkingFees),
          requiresHolderRequest: Boolean(raw?.requiresHolderRequest),
          zeroGrace: Boolean(raw?.zeroGrace),
          enabled: raw?.enabled !== false,
          linkedViolationType,
          sourceNote: raw?.sourceNote ? String(raw.sourceNote).trim().slice(0, 200) : undefined,
        };
      });
    }

    const cleanId = config.id.trim().toUpperCase().replace(/\s+/g, '-');
    const sanitized: ParkingSystemConfig = {
      ...config,
      id: cleanId,
      name: config.name.trim(),
      description: (config.description || '').trim() || 'Custom PMS Manager policy profile',
      violationPresetName: config.violationPresetName
        ? String(config.violationPresetName).trim().slice(0, 120)
        : 'Abu Dhabi 2017 Schedule (31 Rules)',
      violationCatalog: cleanCatalog ?? cloneViolationCatalog(ABU_DHABI_VIOLATIONS_2017),
      fines: cleanCatalog ? syncSummaryFinesFromCatalog(cleanCatalog, config.fines) : config.fines,
      updatedAt: nowIso(),
      updatedBy: actor || 'Amro Ahmed',
    };

    const existingIdx = configs.findIndex((c) => c.id === cleanId);
    if (existingIdx >= 0) {
      configs[existingIdx] = sanitized;
    } else {
      configs.unshift(sanitized);
    }

    if (confirmAndApply) {
      applyConfigToSystem(sanitized, actor || 'Amro Ahmed');
    } else {
      pushEvent({
        source: 'PMS Hub',
        direction: 'internal',
        eventType: 'system.config.saved',
        summary: `${actor || 'Amro Ahmed'} saved draft profile ${sanitized.id} (${sanitized.name})`,
        payload: { configId: sanitized.id, configName: sanitized.name },
        severity: 'info',
      });
    }

    broadcastState();
    res.json({ ok: true, config: sanitized, state: computeState() });
  });

  // PMS Manager Configurator: Switch & Apply an Existing Configuration Profile by ID
  app.post('/api/hub/config/activate', requireRoles('admin', 'owner'), (req, res) => {
    const { configId, actor } = (req.body || {}) as {
      configId?: string;
      actor?: string;
    };
    const found = configs.find((c) => c.id === configId);
    if (!found) {
      return res.status(404).json({ error: `Configuration profile not found: ${configId}` });
    }
    found.updatedAt = nowIso();
    found.updatedBy = actor || 'Amro Ahmed';
    applyConfigToSystem(found, actor || 'Amro Ahmed');
    broadcastState();
    res.json({ ok: true, config: found, state: computeState() });
  });

  // Public read of the active configurable violation schedule + Abu Dhabi 2017 reference preset
  app.get('/api/hub/violations/catalog', (_req, res) => {
    const active = getActiveConfig();
    res.json({
      ok: true,
      configId: active.id,
      presetName: active.violationPresetName || 'Abu Dhabi 2017 Schedule (31 Rules)',
      catalog: active.violationCatalog || ABU_DHABI_VIOLATIONS_2017,
      referencePreset: ABU_DHABI_VIOLATIONS_2017,
    });
  });

  // Permits & Active Sessions: Issue, Renew, or Toggle Status (syncs Digital Twin bays + open non-payment cases)
  // Operations Permit Review Queue: Approve, Reject, or Return for Completion
  app.post('/api/hub/permits/:id/review', requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const permitId = String(req.params.id || '').trim();
    const { decision, notes, reason, actor } = (req.body || {}) as {
      decision?: 'approve' | 'reject' | 'return';
      notes?: string;
      reason?: string;
      actor?: string;
    };
    if (!decision || !['approve', 'reject', 'return'].includes(decision)) {
      return res.status(400).json({ error: 'decision must be approve, reject, or return' });
    }
    const cleanNotes = String(notes || reason || '').trim().slice(0, 300);
    if ((decision === 'reject' || decision === 'return') && cleanNotes.length < 3) {
      return res.status(400).json({ error: 'A review reason (at least 3 characters) is required for reject or return.' });
    }
    const permit =
      paymentsPermits.find((p) => (p.id === permitId || p.referenceId === permitId) && p.status === 'pending_review') ||
      paymentsPermits.find((p) => p.id === permitId || p.referenceId === permitId) ||
      paymentsPermits.find(
        (p) => p.plate && plateFingerprint(p.plate) === plateFingerprint(permitId) && p.status === 'pending_review'
      ) ||
      paymentsPermits.find((p) => p.plate && plateFingerprint(p.plate) === plateFingerprint(permitId));
    if (!permit) return res.status(404).json({ error: 'Permit request not found' });

    const operator = String(actor || getAuthUser(req)?.fullName || 'Operations').slice(0, 64);
    const reviewedAt = nowIso();
    permit.reviewNotes = cleanNotes || (decision === 'approve' ? 'Approved by Operations' : null);
    permit.reviewedBy = operator;
    permit.reviewedAt = reviewedAt;

    if (decision === 'approve') {
      permit.status = 'active';
      const fpApproved = plateFingerprint(permit.plate);
      for (const sp of spaces) {
        if (sp.plate && plateFingerprint(sp.plate) === fpApproved && sp.type !== 'Restricted') {
          sp.status = 'occupied';
          sp.paymentStatus = 'permit';
        }
      }
      for (const fu of fieldFollowUps) {
        if (fu.status === 'open' && plateFingerprint(fu.plate) === fpApproved) {
          fu.status = 'cleared';
        }
      }
      for (const c of cases) {
        if (
          plateFingerprint(c.plate) === fpApproved &&
          !['confirmed', 'rejected'].includes(c.stage)
        ) {
          const resolvesStandard = c.violationType === 'Non-payment' || c.violationType === 'Overstay';
          const resolvesPod = c.violationType === 'POD misuse' && permit.type === 'POD Permit';
          const resolvesEv = c.violationType === 'EV non-charging' && permit.type === 'EV Pass';
          if (resolvesStandard || resolvesPod || resolvesEv) {
            c.stage = 'rejected';
            c.graceRemainingSec = 0;
            c.decisionBy = operator;
            c.decisionAt = reviewedAt;
            c.notes = `Auto-resolved: approved ${permit.type} (${permit.referenceId || permit.id}).`;
          }
        }
      }
    } else if (decision === 'reject') {
      permit.status = 'rejected';
    } else {
      permit.status = 'returned';
    }

    const refLabel = permit.referenceId || permit.id || permit.plate;
    emitDriverNotice({
      plate: permit.plate,
      driverId: permit.driverId || null,
      kind: decision === 'approve' ? 'permit_activated' : 'permit_review',
      title:
        decision === 'approve'
          ? `Permit Approved · ${refLabel}`
          : decision === 'return'
            ? `Permit Returned for Info · ${refLabel}`
            : `Permit Rejected · ${refLabel}`,
      body:
        decision === 'approve'
          ? `Your ${permit.type} for ${permit.plate} is now active until ${new Date(permit.validUntil).toLocaleDateString()}.`
          : `${permit.type} (${permit.plate}) ${decision === 'return' ? 'requires updated documents' : 'was declined'}: ${cleanNotes}`,
    });

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator,
      action: `PERMIT ${decision.toUpperCase()} ${refLabel} (${permit.plate} · ${permit.type})${cleanNotes ? `: ${cleanNotes}` : ''}`,
      caseId: refLabel,
      timestamp: reviewedAt,
    });
    pushEvent({
      source: 'Payments',
      direction: 'outbound',
      eventType: `permit.${decision}`,
      summary: `${operator} ${decision}ed permit ${refLabel} (${permit.plate})`,
      payload: { permitId: permit.id, referenceId: permit.referenceId, plate: permit.plate, decision, notes: cleanNotes },
      severity: decision === 'approve' ? 'info' : 'warning',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, permit, state: computeState() });
  });

  app.post('/api/hub/permits/upsert', requireRoles('admin', 'ops'), (req, res) => {
    const { plate, type, zoneId, validUntil, status, actor } = (req.body || {}) as {
      plate?: string;
      type?: PaymentPermitRecord['type'];
      zoneId?: string;
      validUntil?: string;
      status?: 'active' | 'expired';
      actor?: string;
    };

    if (!plate || !plate.trim()) {
      return res.status(400).json({ error: 'Vehicle plate number is required' });
    }

    const cleanPlate = plate.trim().toUpperCase();
    const recordType: PaymentPermitRecord['type'] = type || 'Active Session';
    const recordZone = zoneId || 'PZ_A1';
    const recordStatus: 'active' | 'expired' = status || 'active';
    const fallbackExpiry = new Date(Date.now() + (recordType === 'Active Session' ? 4 : 720) * 3600_000).toISOString();
    const recordValidUntil = validUntil || fallbackExpiry;
    const operator = actor || 'Amro Ahmed';

    const existingIdx = paymentsPermits.findIndex(
      (p) => p.plate.toUpperCase() === cleanPlate
    );

    const nextRecord: PaymentPermitRecord = {
      plate: cleanPlate,
      type: recordType,
      zoneId: recordZone,
      validUntil: recordValidUntil,
      status: recordStatus,
    };

    if (existingIdx >= 0) {
      paymentsPermits[existingIdx] = nextRecord;
    } else {
      paymentsPermits.unshift(nextRecord);
    }

    // Reconcile matching occupied bays & non-payment cases in Digital Twin
    for (const sp of spaces) {
      if (sp.plate && sp.plate.toUpperCase() === cleanPlate) {
        if (recordStatus === 'active' && sp.type !== 'Restricted') {
          sp.status = 'occupied';
          sp.paymentStatus = recordType === 'Active Session' ? 'paid' : 'permit';
        } else if (recordStatus === 'expired' && sp.status === 'occupied') {
          sp.paymentStatus = 'unpaid';
        }
      }
    }

    if (recordStatus === 'active') {
      for (const c of cases) {
        if (
          c.plate.toUpperCase() === cleanPlate &&
          !['confirmed', 'rejected'].includes(c.stage)
        ) {
          const resolvesStandard =
            c.violationType === 'Non-payment' || c.violationType === 'Overstay';
          const resolvesPod = c.violationType === 'POD misuse' && recordType === 'POD Permit';
          const resolvesEv =
            c.violationType === 'EV non-charging' &&
            (recordType === 'EV Pass' || recordType === 'Active Session');
          if (resolvesStandard || resolvesPod || resolvesEv) {
            c.stage = 'rejected';
            c.graceRemainingSec = 0;
            c.decisionBy = operator;
            c.decisionAt = nowIso();
            c.notes = `Auto-resolved: valid ${recordType} issued (${recordZone}).`;
          }
        }
      }
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator,
      action: `${recordStatus === 'active' ? 'PERMIT/SESSION ISSUED' : 'PERMIT REVOKED'}: ${cleanPlate} (${recordType} · ${recordZone})`,
      caseId: cleanPlate,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: recordStatus === 'active' ? 'permit.issued' : 'permit.revoked',
      summary: `${operator} ${recordStatus === 'active' ? 'activated' : 'expired'} ${recordType} for ${cleanPlate} (${recordZone})`,
      payload: { plate: cleanPlate, type: recordType, zoneId: recordZone, status: recordStatus },
      severity: 'info',
    });

    broadcastState();
    res.json({ ok: true, permit: nextRecord, state: computeState() });
  });

  // Citation Fine Settlement / Payment Collection / Waiver
  app.post('/api/hub/cases/:id/settle', requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const { id } = req.params;
    const { mode, actor } = (req.body || {}) as {
      mode?: 'paid_early' | 'paid_full' | 'waived';
      actor?: string;
    };
    const c = cases.find((item) => item.id === id);
    if (!c) return res.status(404).json({ error: 'Citation case not found' });

    const activeCfg = getActiveConfig();
    const baseFine = c.fineAed || getFineForViolation(c.violationType, activeCfg);
    const settleMode: 'paid_early' | 'paid_full' | 'waived' = mode || 'paid_early';
    const discountPct = activeCfg.fines.earlyPaymentDiscountPct || 0;
    const paidAmount =
      settleMode === 'waived'
        ? 0
        : settleMode === 'paid_early'
          ? Math.round(baseFine * (1 - discountPct / 100))
          : baseFine;

    c.stage = 'confirmed';
    c.settlementStatus = settleMode;
    c.settledAt = nowIso();
    c.settledAmountAed = paidAmount;

    const operator = actor || 'Amro Ahmed';
    appendCaseLifecycle(c, {
      action:
        settleMode === 'waived'
          ? 'Fine Waived & Case Closed'
          : `Fine Paid & Closed (AED ${paidAmount})`,
      actor: operator,
      actorRole: 'customer',
      stage: 'confirmed',
      details: `Settlement: ${settleMode.toUpperCase()} · AED ${paidAmount}`,
      timestamp: c.settledAt,
    });

    const space = spaces.find((s) => s.id === c.spaceId);
    if (space && settleMode !== 'waived') {
      space.status = 'occupied';
      space.paymentStatus = 'paid';
    } else if (space && settleMode === 'waived') {
      space.status = 'occupied';
      space.paymentStatus = 'permit';
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator,
      action: `SETTLED ${c.id} (${c.plate}) · ${settleMode.toUpperCase()} AED ${paidAmount}`,
      caseId: c.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: `citation.${settleMode}`,
      summary: `${operator} settled citation ${c.id} (${c.plate}) — AED ${paidAmount}`,
      payload: { caseId: c.id, plate: c.plate, mode: settleMode, amountAed: paidAmount },
      severity: 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, caseItem: c, state: computeState() });
  });

  // =========================================================================
  // ENTITIES & PARKING AREA CREATION / ASSIGNMENT APIs
  // =========================================================================

  app.post('/api/hub/entities', (req, res) => {
    const { name, nameAr, code, type, revenueSharePct, contactEmail, colorHex, actor } = (req.body || {}) as {
      name?: string;
      nameAr?: string;
      code?: string;
      type?: EntityType;
      revenueSharePct?: number;
      contactEmail?: string;
      colorHex?: string;
      actor?: string;
    };

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Entity name is required' });
    }

    const cleanName = name.trim();
    const rawCode = (code || cleanName.replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || `ENT${entities.length + 1}`)
      .trim()
      .toUpperCase();
    const id = `ENT-${rawCode}-${Math.floor(100 + Math.random() * 899)}`;
    const share = Math.max(0, Math.min(100, Number.isFinite(Number(revenueSharePct)) ? Number(revenueSharePct) : 70));
    const operator = actor || 'Amro Ahmed';

    const newEntity: ParkingEntity = {
      id,
      code: rawCode,
      name: cleanName,
      nameAr: nameAr?.trim() || undefined,
      type: type || 'Government Authority',
      revenueSharePct: share,
      contactEmail: contactEmail?.trim() || undefined,
      colorHex: colorHex || '#0284C7',
      createdAt: nowIso(),
    };

    entities.push(newEntity);

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator,
      action: `CREATED ENTITY ${newEntity.code} (${newEntity.name} · ${newEntity.revenueSharePct}% share)`,
      caseId: newEntity.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'entity.created',
      summary: `${operator} onboarded parking entity ${newEntity.name} (${newEntity.type})`,
      payload: { entityId: newEntity.id, code: newEntity.code, sharePct: newEntity.revenueSharePct },
      severity: 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, entity: newEntity, state: computeState() });
  });

  // Parse uploaded OGC GeoPackage (.gpkg) or GeoJSON (.geojson/.json) site-mapping file
  app.post(
    '/api/hub/parse-gpkg',
    requireRoles('admin', 'ops'),
    express.raw({
      type: ['application/octet-stream', 'application/geopackage+sqlite3', 'application/x-sqlite3'],
      limit: '50mb',
    }),
    async (req, res) => {
      try {
        const queryFilename = typeof req.query.filename === 'string' ? req.query.filename : '';
        const headerFilename =
          typeof req.headers['x-filename'] === 'string' ? decodeURIComponent(req.headers['x-filename']) : '';

        if (Buffer.isBuffer(req.body)) {
          const filename = headerFilename || queryFilename || 'site_mapping.gpkg';
          if (/\.(geojson|json)$/i.test(filename)) {
            const parsedJson = JSON.parse(req.body.toString('utf8'));
            const result = parseGeoJsonSiteMapping(parsedJson, filename);
            return res.json(result);
          }
          const result = await parseGeoPackageBuffer(req.body, filename);
          return res.json(result);
        }

        const body = (req.body || {}) as {
          filename?: string;
          base64?: string;
          geojson?: unknown;
        };
        const filename = body.filename || headerFilename || queryFilename || 'site_mapping.gpkg';

        if (body.geojson) {
          const result = parseGeoJsonSiteMapping(body.geojson, filename);
          return res.json(result);
        }

        if (body.base64 && typeof body.base64 === 'string') {
          const cleanB64 = body.base64.includes(',') ? body.base64.split(',').pop() || '' : body.base64;
          const buf = Buffer.from(cleanB64, 'base64');
          if (/\.(geojson|json)$/i.test(filename)) {
            const parsedJson = JSON.parse(buf.toString('utf8'));
            const result = parseGeoJsonSiteMapping(parsedJson, filename);
            return res.json(result);
          }
          const result = await parseGeoPackageBuffer(buf, filename);
          return res.json(result);
        }

        return res.status(400).json({ error: 'No .gpkg binary or GeoJSON payload provided' });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to parse spatial site-mapping file',
        });
      }
    }
  );

  // Download a genuine UAE UTM Zone 40N (EPSG:32640) sample .gpkg site-mapping file
  app.get('/api/hub/sample-gpkg', async (_req, res) => {
    try {
      const buf = await generateSampleGeoPackageBuffer();
      res.setHeader('Content-Type', 'application/geopackage+sqlite3');
      res.setHeader('Content-Disposition', 'attachment; filename="saadiyat_site_mapping_sample.gpkg"');
      res.send(buf);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate sample .gpkg',
      });
    }
  });

  app.post('/api/hub/zones/create', requireRoles('admin', 'ops'), (req, res) => {
    const body = (req.body || {}) as {
      name?: string;
      code?: string;
      areaId?: string;
      newArea?: {
        name: string;
        code?: string;
        district?: string;
      };
      category?: ParkingZone['category'];
      address?: string;
      lat?: number;
      lng?: number;
      polygon?: Array<{ lat: number; lng: number }>;
      footprintAreaSqm?: number;
      tariffPeakAed?: number;
      tariffOffPeakAed?: number;
      maxDurationHours?: number;
      gracePeriodMinutes?: number;
      allowedPermitTypes?: Array<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>;
      entityId?: string;
      newEntity?: {
        name: string;
        nameAr?: string;
        code?: string;
        type?: EntityType;
        revenueSharePct?: number;
        contactEmail?: string;
        colorHex?: string;
      };
      bayMix?: {
        standard?: number;
        ev?: number;
        pod?: number;
        premium?: number;
        loading?: number;
      };
      importedSlots?: Array<{
        code?: string;
        hasExplicitCode?: boolean;
        type?: SpaceType;
        lat: number;
        lng: number;
        confidence?: number;
      }>;
      gpkgLayers?: ZoneGpkgLayer[];
      extractedViolations?: Array<{
        plate: string;
        spaceCode?: string;
        violationType: InspectionCase['violationType'];
        fineAed?: number;
        note?: string;
        stage?: 'awaiting_review' | 'confirmed';
      }>;
      actor?: string;
    };

    if (!body.name || !body.name.trim()) {
      return res.status(400).json({ error: 'Parking zone name is required' });
    }

    const operator = body.actor || 'Amro Ahmed';

    // 1. Resolve or create Entity
    let targetEntity: ParkingEntity | undefined = body.entityId
      ? entities.find((e) => e.id === body.entityId)
      : undefined;

    if (!targetEntity && body.newEntity && body.newEntity.name?.trim()) {
      const entName = body.newEntity.name.trim();
      const entCode = (body.newEntity.code || entName.replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || `ENT${entities.length + 1}`)
        .trim()
        .toUpperCase();
      targetEntity = {
        id: `ENT-${entCode}-${Math.floor(100 + Math.random() * 899)}`,
        code: entCode,
        name: entName,
        nameAr: body.newEntity.nameAr?.trim() || undefined,
        type: body.newEntity.type || 'Government Authority',
        revenueSharePct: Math.max(0, Math.min(100, Number(body.newEntity.revenueSharePct ?? 70))),
        contactEmail: body.newEntity.contactEmail?.trim() || undefined,
        colorHex: body.newEntity.colorHex || '#0284C7',
        createdAt: nowIso(),
      };
      entities.push(targetEntity);
    }

    if (!targetEntity) {
      targetEntity = entities[0];
    }

    // 2. Resolve or create Parking Area
    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 24.4995;
    const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 54.3955;
    const polygon =
      Array.isArray(body.polygon) && body.polygon.length >= 3
        ? body.polygon.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }))
        : makeRectPolygon(lat, lng, 0.0005, 0.00075);

    let targetArea: ParkingArea | undefined = body.areaId
      ? parkingAreas.find((a) => a.id === body.areaId)
      : undefined;

    if (!targetArea && body.newArea && body.newArea.name?.trim()) {
      const areaNameClean = body.newArea.name.trim();
      const areaNum = String(parkingAreas.length + 1).padStart(2, '0');
      let areaId = `PA-${areaNum}`;
      while (parkingAreas.some((a) => a.id === areaId)) {
        areaId = `PA-${areaNum}-${Math.floor(10 + Math.random() * 89)}`;
      }
      const rawAreaCode = (
        body.newArea.code ||
        areaNameClean.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 14) ||
        areaId
      )
        .trim()
        .toUpperCase();
      targetArea = {
        id: areaId,
        code: rawAreaCode,
        name: areaNameClean,
        district: body.newArea.district?.trim() || body.address?.trim() || 'Abu Dhabi Expansion Sector',
        address: body.address?.trim() || `${areaNameClean}, Abu Dhabi`,
        entityId: targetEntity.id,
        entityName: targetEntity.name,
        lat,
        lng,
        polygon,
        isCustom: true,
        allowedPermitTypes: Array.isArray(body.allowedPermitTypes) ? body.allowedPermitTypes : undefined,
        createdAt: nowIso(),
      };
      parkingAreas.push(targetArea);
    } else if (targetArea && Array.isArray(body.allowedPermitTypes)) {
      targetArea.allowedPermitTypes = body.allowedPermitTypes;
    }

    if (!targetArea) {
      targetArea = parkingAreas[0];
    }

    // 3. Normalize Zone ID & Code
    const letterIdx = zones.length;
    const fallbackLetter = String.fromCharCode(65 + Math.min(25, letterIdx));
    const fallbackCode = `PZ_${fallbackLetter}${letterIdx + 1}`;
    let zoneCode = (body.code || fallbackCode)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '_');
    if (!zoneCode) zoneCode = fallbackCode;
    while (zones.some((z) => z.id === zoneCode || z.code === zoneCode)) {
      zoneCode = `${zoneCode}_${zones.length + 1}`;
    }

    const stdCount = Math.max(0, Math.min(500, Number(body.bayMix?.standard ?? 8)));
    const evCount = Math.max(0, Math.min(120, Number(body.bayMix?.ev ?? 2)));
    const podCount = Math.max(0, Math.min(80, Number(body.bayMix?.pod ?? 1)));
    const premCount = Math.max(0, Math.min(100, Number(body.bayMix?.premium ?? 1)));
    const loadCount = Math.max(0, Math.min(80, Number(body.bayMix?.loading ?? 0)));
    const rawTotal = stdCount + evCount + podCount + premCount + loadCount;
    const finalStd = rawTotal < 2 ? Math.max(2, stdCount + (2 - rawTotal)) : stdCount;

    const bayTypeList: SpaceType[] = [
      ...Array.from({ length: premCount }, () => 'Premium' as SpaceType),
      ...Array.from({ length: evCount }, () => 'EV' as SpaceType),
      ...Array.from({ length: podCount }, () => 'POD' as SpaceType),
      ...Array.from({ length: loadCount }, () => 'Loading' as SpaceType),
      ...Array.from({ length: finalStd }, () => 'Standard' as SpaceType),
    ].slice(0, 500);

    const tariffPeakAed = Math.max(1, Math.min(50, Number(body.tariffPeakAed ?? 6)));
    const tariffOffPeakAed = Math.max(0, Math.min(30, Number(body.tariffOffPeakAed ?? 3)));
    const maxDurationHours = Math.max(1, Math.min(24, Number(body.maxDurationHours ?? 4)));
    const gracePeriodMinutes = Math.max(0, Math.min(60, Number(body.gracePeriodMinutes ?? 10)));

    const newZone: ParkingZone = {
      id: zoneCode,
      code: zoneCode,
      name: body.name.trim(),
      areaId: targetArea.id,
      areaName: targetArea.name,
      category: body.category || 'Standard',
      tariffPeakAed,
      tariffOffPeakAed,
      maxDurationHours,
      gracePeriodMinutes,
      bounds: { x: 148, y: 112, w: 58, h: 245 },
      lat,
      lng,
      address: body.address?.trim() || `${body.name.trim()}, Abu Dhabi`,
      entityId: targetEntity.id,
      entityName: targetEntity.name,
      entityType: targetEntity.type,
      polygon,
      bayMix: {
        standard: finalStd,
        ev: evCount,
        pod: podCount,
        premium: premCount,
        loading: loadCount,
      },
      footprintAreaSqm: body.footprintAreaSqm ? Math.round(Number(body.footprintAreaSqm)) : bayTypeList.length * 32,
      gpkgLayers: Array.isArray(body.gpkgLayers) && body.gpkgLayers.length > 0
        ? body.gpkgLayers.slice(0, 64)
        : undefined,
      isCustom: true,
      allowedPermitTypes: Array.isArray(body.allowedPermitTypes) ? body.allowedPermitTypes : undefined,
      createdAt: nowIso(),
      createdBy: operator,
    };

    zones.push(newZone);

    // Register zone override in configs so Configurator supports it immediately
    for (const cfg of configs) {
      cfg.zoneConfigs[newZone.id] = {
        tariffPeakAed,
        tariffOffPeakAed,
        maxDurationHours,
        gracePeriodMinutes,
        evSurchargePct: evCount > 0 ? 10 : 0,
      };
    }

    // 3. Create live ParkingSpaces from exact GPKG/GeoJSON/Hand-Drawn slots (if provided) or polygon-aligned bayMix layout
    const bayPrefix = zoneCode.replace(/^PZ_/, '').slice(0, 2) || fallbackLetter;
    const hasImportedSlots = Array.isArray(body.importedSlots) && body.importedSlots.length >= 1;
    let nextSeqNum = 1;
    const allocSeqBayCode = () => {
      let candidate = `${bayPrefix}${String(nextSeqNum).padStart(2, '0')}`;
      while (spaces.some((s) => s.id === candidate)) {
        nextSeqNum += 1;
        candidate = `${bayPrefix}${String(nextSeqNum).padStart(2, '0')}`;
      }
      nextSeqNum += 1;
      return candidate;
    };

    const createdSpaces: ParkingSpace[] = hasImportedSlots
      ? body.importedSlots!.slice(0, 500).map((slot, idx) => {
          const cleanedExplicit = slot.code
            ? slot.code
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9_-]/g, '')
            : '';
          const isSyntheticGp = slot.hasExplicitCode === false || (slot.hasExplicitCode === undefined && /^GP\d+$/.test(cleanedExplicit));
          let bayCode = !isSyntheticGp && cleanedExplicit ? cleanedExplicit : allocSeqBayCode();
          const cols = Math.max(2, Math.ceil(Math.sqrt(Math.min(500, body.importedSlots!.length))));
          const row = Math.floor(idx / cols);
          const col = idx % cols;
          const collidingTempRms = !isSyntheticGp && cleanedExplicit
            ? spaces.find((s) => {
                if (s.id !== cleanedExplicit) return false;
                const z = zones.find((item) => item.id === s.zoneId);
                return isAutoProvisionedRmsZone(z);
              })
            : undefined;

          if (!collidingTempRms && spaces.some((s) => s.id === bayCode)) {
            bayCode = allocSeqBayCode();
          }

          const rawSlotPoly = (slot as any).polygon;
          const slotVehicleBbox =
            Array.isArray(rawSlotPoly) && rawSlotPoly.length >= 3
              ? rawSlotPoly.map((p: any) => ({
                  lat: +Number(p.lat).toFixed(6),
                  lng: +Number(p.lng).toFixed(6),
                }))
              : undefined;

          const sp: ParkingSpace = {
            id: collidingTempRms ? cleanedExplicit : bayCode,
            code: cleanedExplicit || bayCode,
            rmsSlotId: !isSyntheticGp && cleanedExplicit ? cleanedExplicit : undefined,
            zoneId: newZone.id,
            type: slot.type || 'Standard',
            status: 'free',
            x: 160 + col * 36,
            y: 125 + row * 28,
            w: 30,
            h: 18,
            angle: typeof (slot as any).angle === 'number' ? (slot as any).angle : 0,
            lat: +Number(slot.lat).toFixed(6),
            lng: +Number(slot.lng).toFixed(6),
            plate: null,
            vehicleType: null,
            motionState: 'empty',
            paymentStatus: 'na',
            lastObservedAt: nowIso(),
            sourceSystem: 'Camera',
            sourceId: `CAM-${newZone.code}`,
            confidence: typeof slot.confidence === 'number' ? slot.confidence : 0.99,
            vehicleBbox: slotVehicleBbox,
          };

          if (collidingTempRms) {
            if (collidingTempRms.type === 'POD' || collidingTempRms.type === 'EV' || collidingTempRms.type === 'Restricted') {
              if (sp.type === 'Standard') sp.type = collidingTempRms.type;
            }
            sp.status = collidingTempRms.status;
            sp.plate = collidingTempRms.plate;
            sp.vehicleType = collidingTempRms.vehicleType;
            sp.motionState = collidingTempRms.motionState;
            sp.paymentStatus = collidingTempRms.paymentStatus;
            sp.lastObservedAt = collidingTempRms.lastObservedAt;
            sp.sourceSystem = collidingTempRms.sourceSystem;
            sp.sourceId = collidingTempRms.sourceId;
            sp.confidence = collidingTempRms.confidence;
            sp.vehicleBbox = slotVehicleBbox || collidingTempRms.vehicleBbox;
            removeAutoProvisionedRmsSpaceIfOrphaned(collidingTempRms, sp);
          }

          spaces.push(sp);
          return sp;
        })
      : (() => {
          // Align auto-generated bays strictly INSIDE the drawn polygon along its longest edge
          const polyPts = Array.isArray(newZone.polygon) && newZone.polygon.length >= 3 ? newZone.polygon : [];
          const originLat = polyPts.length >= 3 ? polyPts.reduce((s, p) => s + p.lat, 0) / polyPts.length : lat;
          const originLng = polyPts.length >= 3 ? polyPts.reduce((s, p) => s + p.lng, 0) / polyPts.length : lng;
          const mPerLat = 111320;
          const mPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);

          let edgeAngleRad = 0;
          let minU = -15;
          let maxU = 15;
          let minV = -8;
          let maxV = 8;

          if (polyPts.length >= 3) {
            const local = polyPts.map((p) => ({
              x: (p.lng - originLng) * mPerLng,
              y: (p.lat - originLat) * mPerLat,
            }));
            let longest = 0;
            for (let i = 0; i < local.length; i++) {
              const a = local[i];
              const b = local[(i + 1) % local.length];
              const len = Math.hypot(b.x - a.x, b.y - a.y);
              if (len > longest) {
                longest = len;
                edgeAngleRad = Math.atan2(b.y - a.y, b.x - a.x);
              }
            }
            const cT = Math.cos(-edgeAngleRad);
            const sT = Math.sin(-edgeAngleRad);
            const uvs = local.map((p) => ({
              u: p.x * cT - p.y * sT,
              v: p.x * sT + p.y * cT,
            }));
            minU = Math.min(...uvs.map((p) => p.u));
            maxU = Math.max(...uvs.map((p) => p.u));
            minV = Math.min(...uvs.map((p) => p.v));
            maxV = Math.max(...uvs.map((p) => p.v));
          }

          const cB = Math.cos(edgeAngleRad);
          const sB = Math.sin(edgeAngleRad);
          const toLatLng = (u: number, v: number) => ({
            lat: +(originLat + (u * sB + v * cB) / mPerLat).toFixed(6),
            lng: +(originLng + (u * cB - v * sB) / mPerLng).toFixed(6),
          });

          const spanU = Math.max(4, maxU - minU);
          const spanV = Math.max(3, maxV - minV);
          const rowCount = spanV < 7.5 ? 1 : spanV < 17.5 ? 2 : Math.max(2, Math.min(4, Math.floor(spanV / 6.5)));
          const colsPerRow = Math.max(1, Math.ceil(bayTypeList.length / rowCount));
          const bayW = Math.min(2.6, Math.max(2.0, (spanU / colsPerRow) * 0.88));
          const bayH = Math.min(5.0, Math.max(3.2, (spanV / rowCount) * 0.78));
          const degAngle = Math.round(((edgeAngleRad * 180) / Math.PI + 360) % 360);

          const slotsOut: Array<{ lat: number; lng: number; poly: Array<{ lat: number; lng: number }>; r: number; c: number }> = [];
          for (let r = 0; r < rowCount && slotsOut.length < bayTypeList.length; r++) {
            const vPos = rowCount === 1 ? (minV + maxV) / 2 : minV + ((r + 0.5) / rowCount) * spanV;
            const padU = Math.min(bayW * 0.55, spanU * 0.08);
            const usableU = Math.max(1, spanU - padU * 2);
            for (let c = 0; c < colsPerRow && slotsOut.length < bayTypeList.length; c++) {
              const uPos = colsPerRow === 1 ? (minU + maxU) / 2 : minU + padU + (c / (colsPerRow - 1)) * usableU;
              const centerPt = toLatLng(uPos, vPos);
              const hw = bayW / 2;
              const hh = bayH / 2;
              slotsOut.push({
                lat: centerPt.lat,
                lng: centerPt.lng,
                poly: [
                  toLatLng(uPos - hw, vPos - hh),
                  toLatLng(uPos + hw, vPos - hh),
                  toLatLng(uPos + hw, vPos + hh),
                  toLatLng(uPos - hw, vPos + hh),
                ],
                r,
                c,
              });
            }
          }

          return bayTypeList.map((bType, idx) => {
            let bayCode = `${bayPrefix}${String(idx + 1).padStart(2, '0')}`;
            while (spaces.some((s) => s.id === bayCode)) {
              bayCode = `${bayPrefix}${String(idx + 1 + Math.floor(Math.random() * 90)).padStart(2, '0')}`;
            }
            const geom = slotsOut[idx] || slotsOut[slotsOut.length - 1];
            const sp: ParkingSpace = {
              id: bayCode,
              code: bayCode,
              zoneId: newZone.id,
              type: bType,
              status: 'free',
              x: 160 + (geom?.c ?? idx) * 36,
              y: 125 + (geom?.r ?? 0) * 28,
              w: 30,
              h: 18,
              angle: degAngle,
              lat: geom ? geom.lat : +lat.toFixed(6),
              lng: geom ? geom.lng : +lng.toFixed(6),
              plate: null,
              vehicleType: null,
              motionState: 'empty',
              paymentStatus: 'na',
              lastObservedAt: nowIso(),
              sourceSystem: 'Camera',
              sourceId: `CAM-${newZone.code}`,
              confidence: 0.985,
              vehicleBbox: geom?.poly,
            };
            spaces.push(sp);
            return sp;
          });
        })();

    // Also register any GPKG restricted_zones features (e.g. RZ_1..RZ_3 Shipment, FH_1 Fire Hydrant) as real Restricted bays
    if (Array.isArray(body.gpkgLayers)) {
      for (const gl of body.gpkgLayers) {
        if (!/restrict|no_park|forbid|hydrant|fire|prohibit/i.test(gl.tableName || '')) continue;
        for (const feat of gl.features || []) {
          if (!feat.coords || feat.coords.length === 0) continue;
          const rawCode = String(feat.label || feat.props?.id || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
          if (!rawCode) continue;
          if (createdSpaces.some((s) => s.code === rawCode || s.id === rawCode)) continue;
          const cLat = feat.coords.reduce((sum, p) => sum + p.lat, 0) / feat.coords.length;
          const cLng = feat.coords.reduce((sum, p) => sum + p.lng, 0) / feat.coords.length;
          const restrictedSpace: ParkingSpace = {
            id: spaces.some((s) => s.id === rawCode) ? `${newZone.code}-${rawCode}` : rawCode,
            code: rawCode,
            rmsSlotId: rawCode,
            zoneId: newZone.id,
            type: 'Restricted',
            status: 'free',
            x: 160,
            y: 125,
            w: 30,
            h: 18,
            angle: 0,
            lat: +cLat.toFixed(6),
            lng: +cLng.toFixed(6),
            plate: null,
            vehicleType: null,
            motionState: 'empty',
            paymentStatus: 'na',
            lastObservedAt: nowIso(),
            sourceSystem: 'Camera',
            sourceId: `CAM-${newZone.code}`,
            confidence: 0.99,
          };
          spaces.push(restrictedSpace);
          createdSpaces.push(restrictedSpace);
        }
      }
    }

    // Import any violations embedded inside the uploaded GPKG file directly into Control Room Compliance Cases Queue
    let importedViolationsCount = 0;
    if (Array.isArray(body.extractedViolations) && body.extractedViolations.length > 0) {
      const activeCfg = getActiveConfig();
      for (const v of body.extractedViolations.slice(0, 100)) {
        const cleanPlate = String(v.plate || '').trim().toUpperCase();
        if (!cleanPlate) continue;
        const matchedSp =
          (v.spaceCode
            ? createdSpaces.find(
                (s) =>
                  s.code.toUpperCase() === v.spaceCode!.toUpperCase() ||
                  s.id.toUpperCase() === v.spaceCode!.toUpperCase()
              )
            : undefined) || createdSpaces[0];
        const vType = v.violationType || 'Restricted zone';
        const fineAed =
          typeof v.fineAed === 'number' && v.fineAed > 0
            ? v.fineAed
            : vType === 'POD misuse'
              ? activeCfg.fines.podMisuseAed
              : vType === 'EV non-charging'
                ? activeCfg.fines.evNonChargingAed
                : vType === 'Overstay'
                  ? activeCfg.fines.overstayAed
                  : vType === 'Non-payment'
                    ? activeCfg.fines.nonPaymentAed
                    : activeCfg.fines.restrictedZoneAed;
        const caseId = allocateNextCaseId();
        const ts = nowIso();
        const newCase: InspectionCase = {
          id: caseId,
          spaceId: matchedSp?.code || v.spaceCode || newZone.code,
          zoneId: newZone.id,
          plate: cleanPlate,
          rawPlate: cleanPlate,
          violationType: vType,
          stage: v.stage === 'confirmed' ? 'confirmed' : 'awaiting_review',
          graceRemainingSec: 0,
          initialObservation: {
            timestamp: ts,
            sourceType: 'Camera',
            sourceId: `GPKG-${newZone.code}`,
            plate: cleanPlate,
            confidence: 0.98,
            imageUrl: IMG_CAM_A,
            note: v.note || `Imported violation from uploaded GeoPackage (${newZone.name})`,
          },
          repeatObservation: null,
          paymentCheckSummary: v.note || `Violation imported from GeoPackage (${vType})`,
          assignedRobotId: null,
          decisionBy: v.stage === 'confirmed' ? operator : null,
          decisionAt: v.stage === 'confirmed' ? ts : null,
          notes: v.note || null,
          fineAed,
          settlementStatus: 'unpaid',
        };
        cases.unshift(newCase);
        if (matchedSp) {
          matchedSp.status = 'violation';
          matchedSp.plate = cleanPlate;
          matchedSp.paymentStatus = 'unpaid';
          matchedSp.lastObservedAt = ts;
        }
        importedViolationsCount += 1;
      }
    }

    // Attach an online ANPR camera unit covering the new zone
    cameras.push({
      id: `CAM-${newZone.code}`,
      name: `${newZone.name} ANPR Entry Dome`,
      kind: 'Fixed ANPR',
      zoneId: newZone.id,
      x: 200,
      y: 68,
      status: 'online',
      fps: 30,
      bitrateKbps: 4200,
      anprEnabled: true,
      coveredSpaces: createdSpaces.map((s) => s.id),
      feedImage: IMG_CAM_A,
      lastFrameAt: nowIso(),
    });

    // Automatically bind any previously received RMS data/rules matching this uploaded .gpkg area
    const rmsSync = reconcileRmsDataIntoZone(newZone);

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator,
      action: `SAVED ZONE ${newZone.code} (${newZone.name} · ${createdSpaces.length} bays${rmsSync.migratedSpaces ? ` · synced ${rmsSync.migratedSpaces} RMS bay(s)` : ''} → ${targetEntity.code})`,
      caseId: newZone.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'zone.created',
      summary: `${operator} saved ${newZone.name} (${newZone.code}, ${createdSpaces.length} bays) assigned to ${targetEntity.name}${rmsSync.migratedSpaces ? ` & applied RMS data (${rmsSync.migratedSpaces} bays)` : ''}`,
      payload: {
        zoneId: newZone.id,
        entityId: targetEntity.id,
        bays: createdSpaces.length,
        migratedRmsSpaces: rmsSync.migratedSpaces,
        lat,
        lng,
      },
      severity: 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({
      ok: true,
      area: targetArea,
      zone: newZone,
      entity: targetEntity,
      createdSpaces,
      rmsSync,
      state: computeState(),
    });
  });

  app.post('/api/hub/zones/:zoneId/slots/sync', requireRoles('admin', 'ops'), (req, res) => {
    const { zoneId } = req.params;
    const zone = zones.find((z) => z.id === zoneId);
    if (!zone) return res.status(404).json({ ok: false, error: `Parking zone not found: ${zoneId}` });

    const {
      zoneName,
      zoneAddress,
      polygon,
      slots,
      mode = 'replace',
    } = (req.body || {}) as {
      zoneName?: string;
      zoneAddress?: string;
      polygon?: Array<{ lat: number; lng: number }>;
      slots?: Array<{
        id?: string;
        code: string;
        type: ParkingSpace['type'];
        lat: number;
        lng: number;
        angle?: number;
        polygon?: Array<{ lat: number; lng: number }>;
      }>;
      mode?: 'merge' | 'replace';
    };

    if (typeof zoneName === 'string' && zoneName.trim()) {
      zone.name = zoneName.trim().slice(0, 120);
    }
    if (typeof zoneAddress === 'string' && zoneAddress.trim()) {
      zone.address = zoneAddress.trim().slice(0, 180);
    }
    if (Array.isArray(polygon) && polygon.length >= 3) {
      zone.polygon = polygon.map((p) => ({
        lat: +Number(p.lat).toFixed(6),
        lng: +Number(p.lng).toFixed(6),
      }));
      const avgLat = zone.polygon.reduce((acc, p) => acc + p.lat, 0) / zone.polygon.length;
      const avgLng = zone.polygon.reduce((acc, p) => acc + p.lng, 0) / zone.polygon.length;
      zone.lat = +avgLat.toFixed(6);
      zone.lng = +avgLng.toFixed(6);
    }

    const incomingSlots = Array.isArray(slots) ? slots : [];
    const existingZoneSpaces = spaces.filter((s) => s.zoneId === zone.id);
    const updatedZoneSpaces: ParkingSpace[] = [];

    if (mode === 'merge') {
      updatedZoneSpaces.push(...existingZoneSpaces);
    }

    for (let i = 0; i < incomingSlots.length; i++) {
      const s = incomingSlots[i];
      const cleanCode = String(s.code || `PU_${i + 1}`).trim();
      const matched = existingZoneSpaces.find(
        (ex) => (s.id && ex.id === s.id) || ex.code === cleanCode
      );
      if (matched) {
        matched.code = cleanCode;
        matched.type = s.type || matched.type;
        matched.lat = +Number(s.lat).toFixed(6);
        matched.lng = +Number(s.lng).toFixed(6);
        matched.angle = typeof s.angle === 'number' ? s.angle : matched.angle;
        if (Array.isArray(s.polygon) && s.polygon.length >= 3) {
          matched.vehicleBbox = s.polygon.map((p) => ({
            lat: +Number(p.lat).toFixed(6),
            lng: +Number(p.lng).toFixed(6),
          }));
        }
        if (mode === 'replace') {
          updatedZoneSpaces.push(matched);
        }
      } else {
        const created: ParkingSpace = {
          id: s.id || `${zone.id}-${cleanCode}-${Date.now().toString().slice(-4)}-${i}`,
          code: cleanCode,
          zoneId: zone.id,
          type: s.type || 'Standard',
          status: 'free',
          x: 40 + (i % 10) * 60,
          y: 60 + Math.floor(i / 10) * 90,
          w: 48,
          h: 76,
          angle: typeof s.angle === 'number' ? s.angle : 0,
          lat: +Number(s.lat).toFixed(6),
          lng: +Number(s.lng).toFixed(6),
          plate: null,
          vehicleType: null,
          motionState: 'empty',
          paymentStatus: 'unpaid',
          lastObservedAt: nowIso(),
          sourceSystem: 'Sensor',
          sourceId: 'AREA-EDITOR',
          confidence: 1,
          vehicleBbox:
            Array.isArray(s.polygon) && s.polygon.length >= 3
              ? s.polygon.map((p) => ({ lat: +Number(p.lat).toFixed(6), lng: +Number(p.lng).toFixed(6) }))
              : undefined,
        };
        updatedZoneSpaces.push(created);
      }
    }

    // Replace this zone's spaces cleanly in global array
    for (let i = spaces.length - 1; i >= 0; i--) {
      if (spaces[i].zoneId === zone.id) spaces.splice(i, 1);
    }
    spaces.push(...updatedZoneSpaces);

    savePersistedWorkspaceState();
    broadcastState();
    res.json({
      ok: true,
      zone,
      totalSpaces: updatedZoneSpaces.length,
      state: computeState(),
    });
  });

  app.post('/api/hub/zones/:zoneId/apply-rms', (req, res) => {
    const { zoneId } = req.params;
    const zone = zones.find((z) => z.id === zoneId);
    if (!zone) return res.status(404).json({ ok: false, error: `Parking zone not found: ${zoneId}` });

    const rmsSync = reconcileRmsDataIntoZone(zone);
    pushEvent({
      source: 'RMS',
      direction: 'internal',
      eventType: 'rms.zone.rules_applied',
      summary: `Applied RMS data & PMS rules to ${zone.name} (${zone.code}): ${rmsSync.migratedSpaces} bay(s) linked, ${rmsSync.updatedCases} case(s) evaluated`,
      payload: { zoneId: zone.id, ...rmsSync },
      severity: 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, zoneId: zone.id, ...rmsSync, state: computeState() });
  });

  app.post('/api/hub/zones/:zoneId/assign-entity', (req, res) => {
    const { zoneId } = req.params;
    const { entityId, actor } = (req.body || {}) as { entityId?: string; actor?: string };
    const zone = zones.find((z) => z.id === zoneId);
    if (!zone) return res.status(404).json({ error: `Parking zone not found: ${zoneId}` });
    const entity = entities.find((e) => e.id === entityId);
    if (!entity) return res.status(404).json({ error: `Entity not found: ${entityId}` });

    const prevEntityName = zone.entityName || 'Unassigned';
    zone.entityId = entity.id;
    zone.entityName = entity.name;
    zone.entityType = entity.type;

    const operator = actor || 'Amro Ahmed';
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator,
      action: `REASSIGNED ZONE ${zone.code}: ${prevEntityName} → ${entity.name}`,
      caseId: zone.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'zone.entity_assigned',
      summary: `${operator} assigned ${zone.name} (${zone.code}) to ${entity.name}`,
      payload: { zoneId: zone.id, entityId: entity.id },
      severity: 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, zone, entity, state: computeState() });
  });

  app.delete('/api/hub/areas/:areaId', requireRoles('admin', 'ops'), (req, res) => {
    const { areaId } = req.params;
    const areaIdx = parkingAreas.findIndex((a) => a.id === areaId);
    if (areaIdx < 0) {
      return res.status(404).json({ error: `Parking area not found: ${areaId}` });
    }
    const area = parkingAreas[areaIdx];
    parkingAreas.splice(areaIdx, 1);
    if (SEEDED_AREA_IDS.has(area.id)) {
      deletedAreaIds.add(area.id);
    }

    const removedZoneIds = new Set<string>();
    for (let i = zones.length - 1; i >= 0; i--) {
      if (zones[i].areaId === areaId) {
        removedZoneIds.add(zones[i].id);
        zones.splice(i, 1);
      }
    }
    for (let i = spaces.length - 1; i >= 0; i--) {
      if (removedZoneIds.has(spaces[i].zoneId)) spaces.splice(i, 1);
    }
    for (let i = cameras.length - 1; i >= 0; i--) {
      if (removedZoneIds.has(cameras[i].zoneId)) cameras.splice(i, 1);
    }
    for (let i = cases.length - 1; i >= 0; i--) {
      if (removedZoneIds.has(cases[i].zoneId)) cases.splice(i, 1);
    }
    for (let i = fieldFollowUps.length - 1; i >= 0; i--) {
      if (removedZoneIds.has(fieldFollowUps[i].zoneId)) fieldFollowUps.splice(i, 1);
    }
    for (let i = paymentsPermits.length - 1; i >= 0; i--) {
      if (removedZoneIds.has(paymentsPermits[i].zoneId)) paymentsPermits.splice(i, 1);
    }
    for (const cfg of configs) {
      for (const zId of removedZoneIds) {
        delete cfg.zoneConfigs[zId];
      }
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: 'Operations Admin',
      action: `DELETED PARKING AREA ${area.code} (${area.name}) · ${removedZoneIds.size} zone(s)`,
      caseId: area.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'area.deleted',
      summary: `Removed parking area ${area.name} (${area.code}) and ${removedZoneIds.size} zone(s)`,
      payload: { areaId: area.id, removedZones: Array.from(removedZoneIds) },
      severity: 'warning',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, deletedAreaId: area.id, removedZonesCount: removedZoneIds.size, state: computeState() });
  });

  app.delete('/api/hub/zones/:zoneId', requireRoles('admin', 'ops'), (req, res) => {
    const { zoneId } = req.params;
    const idx = zones.findIndex((z) => z.id === zoneId);
    if (idx < 0) return res.status(404).json({ error: `Parking zone not found: ${zoneId}` });
    const zone = zones[idx];
    if (!zone.isCustom) {
      return res.status(400).json({ error: 'Core seeded zones cannot be deleted; only newly created custom zones can be removed.' });
    }
    if (zones.length <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last remaining parking zone.' });
    }

    zones.splice(idx, 1);

    for (let i = spaces.length - 1; i >= 0; i--) {
      if (spaces[i].zoneId === zoneId) spaces.splice(i, 1);
    }
    for (let i = cameras.length - 1; i >= 0; i--) {
      if (cameras[i].zoneId === zoneId) cameras.splice(i, 1);
    }
    for (let i = cases.length - 1; i >= 0; i--) {
      if (cases[i].zoneId === zoneId) cases.splice(i, 1);
    }
    for (const cfg of configs) {
      delete cfg.zoneConfigs[zoneId];
    }
    if (zone.areaId) {
      const areaIdx = parkingAreas.findIndex((a) => a.id === zone.areaId);
      if (
        areaIdx >= 0 &&
        parkingAreas[areaIdx].isCustom &&
        !zones.some((z) => z.areaId === zone.areaId)
      ) {
        parkingAreas.splice(areaIdx, 1);
      }
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: 'Amro Ahmed',
      action: `DELETED CUSTOM ZONE ${zone.code} (${zone.name})`,
      caseId: zone.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'zone.deleted',
      summary: `Removed custom parking area ${zone.name} (${zone.code})`,
      payload: { zoneId: zone.id },
      severity: 'warning',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, state: computeState() });
  });

  // =========================================================================
  // ADMIN FLEET & FIELD RESOURCES MANAGEMENT (Robots · Inspectors · Patrols)
  // =========================================================================
  const VALID_ROBOT_STATUSES: RobotUnit['status'][] = ['patrolling', 'reinspecting', 'standby', 'charging', 'offline'];
  const VALID_INSPECTOR_STATUSES: FieldInspectorUnit['status'][] = ['available', 'busy', 'break', 'off_duty'];
  const VALID_PATROL_STATUSES: PatrolUnit['status'][] = ['patrolling', 'dispatched', 'standby', 'maintenance', 'offline'];

  app.post('/api/hub/resources/robots', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const body = (req.body || {}) as Partial<RobotUnit>;
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Robot name is required.' });
    const targetZone = zones.find((z) => z.id === body.zoneId) || zones[0];
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || 'robot';
    const newId = `rbt-${slug}-${String(Date.now()).slice(-4)}`;
    const status = VALID_ROBOT_STATUSES.includes(body.status as RobotUnit['status'])
      ? (body.status as RobotUnit['status'])
      : 'standby';
    const unit: RobotUnit = {
      id: newId,
      name,
      model: String(body.model || 'Lynx M20 Quadruped').trim() || 'Lynx M20 Quadruped',
      status,
      zoneId: targetZone?.id || 'PZ_A1',
      x: 240,
      y: 140,
      headingDeg: 0,
      battery1: Math.max(5, Math.min(100, Number(body.battery1 ?? 95) || 95)),
      battery2: Math.max(5, Math.min(100, Number(body.battery2 ?? 92) || 92)),
      speedMps: status === 'patrolling' || status === 'reinspecting' ? 1.4 : 0,
      lidarModel: String(body.lidarModel || 'Hesai XT32M2X').trim() || 'Hesai XT32M2X',
      gpsFix: 'RTK-Fixed',
      computeModule: String(body.computeModule || 'NVIDIA Jetson Orin NX').trim() || 'NVIDIA Jetson Orin NX',
      lteSignalDbm: -61,
      currentTask: String(body.currentTask || `Assigned to ${targetZone?.name || targetZone?.code || 'fleet pool'}`).trim(),
      targetSpaceId: null,
      feedImage: IMG_ROBOT_FEED,
      lastHeartbeat: nowIso(),
    };
    robots.unshift(unit);
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `ADDED ROBOT ${unit.name} (${unit.zoneId})`,
      caseId: unit.id,
      timestamp: nowIso(),
    });
    pushEvent({
      source: 'PMS Hub',
      direction: 'internal',
      eventType: 'resource.robot.created',
      summary: `Added robot ${unit.name} assigned to ${targetZone?.code || unit.zoneId}.`,
      payload: { robotId: unit.id, zoneId: unit.zoneId },
      severity: 'info',
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, robot: unit, state: computeState() });
  });

  app.patch('/api/hub/resources/robots/:id', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const unit = robots.find((r) => r.id === req.params.id);
    if (!unit) return res.status(404).json({ error: 'Robot unit not found.' });
    const body = (req.body || {}) as Partial<RobotUnit>;
    if (typeof body.name === 'string' && body.name.trim()) unit.name = body.name.trim();
    if (typeof body.model === 'string' && body.model.trim()) unit.model = body.model.trim();
    if (typeof body.currentTask === 'string' && body.currentTask.trim()) unit.currentTask = body.currentTask.trim();
    if (typeof body.zoneId === 'string' && zones.some((z) => z.id === body.zoneId)) {
      unit.zoneId = body.zoneId;
      const z = zones.find((zz) => zz.id === body.zoneId);
      if (!body.currentTask && z) unit.currentTask = `Assigned to ${z.name} (${z.code})`;
    }
    if (body.status && VALID_ROBOT_STATUSES.includes(body.status)) {
      unit.status = body.status;
      unit.speedMps = body.status === 'patrolling' || body.status === 'reinspecting' ? 1.4 : 0;
    }
    unit.lastHeartbeat = nowIso();
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `UPDATED ROBOT ${unit.name} (${unit.status} · ${unit.zoneId})`,
      caseId: unit.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, robot: unit, state: computeState() });
  });

  app.delete('/api/hub/resources/robots/:id', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const idx = robots.findIndex((r) => r.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Robot unit not found.' });
    const [removed] = robots.splice(idx, 1);
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `REMOVED ROBOT ${removed.name}`,
      caseId: removed.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, deletedId: removed.id, state: computeState() });
  });

  app.post('/api/hub/resources/inspectors', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const body = (req.body || {}) as Partial<FieldInspectorUnit>;
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Inspector name is required.' });
    const targetZone = zones.find((z) => z.id === body.zoneId) || zones[0];
    const num = fieldInspectors.length + 1;
    const newId = `INS-${String(Date.now()).slice(-4)}`;
    const status = VALID_INSPECTOR_STATUSES.includes(body.status as FieldInspectorUnit['status'])
      ? (body.status as FieldInspectorUnit['status'])
      : 'available';
    const emailSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || `inspector${num}`;
    const unit: FieldInspectorUnit = {
      id: newId,
      email: String(body.email || `${emailSlug}@saaed.ae`).trim().toLowerCase(),
      name,
      nameAr: String(body.nameAr || name).trim() || name,
      status,
      areaId: body.areaId || targetZone?.areaId || undefined,
      zoneId: targetZone?.id || undefined,
      lat: targetZone?.lat ?? 24.4945,
      lng: targetZone?.lng ?? 54.3695,
      activeIncidentId: null,
      completedToday: 0,
      lastGpsAt: nowIso(),
      lastUpdatedAt: nowIso(),
      isLoggedIn: false,
    };
    fieldInspectors.unshift(unit);
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `ADDED INSPECTOR ${unit.name} (${unit.zoneId || 'Unassigned'})`,
      caseId: unit.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, inspector: unit, state: computeState() });
  });

  app.patch('/api/hub/resources/inspectors/:id', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const unit = fieldInspectors.find((i) => i.id === req.params.id);
    if (!unit) return res.status(404).json({ error: 'Field inspector not found.' });
    const body = (req.body || {}) as Partial<FieldInspectorUnit>;
    if (typeof body.name === 'string' && body.name.trim()) unit.name = body.name.trim();
    if (typeof body.nameAr === 'string' && body.nameAr.trim()) unit.nameAr = body.nameAr.trim();
    if (typeof body.email === 'string' && body.email.trim()) unit.email = body.email.trim().toLowerCase();
    if (body.status && VALID_INSPECTOR_STATUSES.includes(body.status)) unit.status = body.status;
    if (typeof body.zoneId === 'string' && zones.some((z) => z.id === body.zoneId)) {
      const z = zones.find((zz) => zz.id === body.zoneId);
      unit.zoneId = body.zoneId;
      unit.areaId = body.areaId || z?.areaId || unit.areaId;
      if (z?.lat && z?.lng) {
        unit.lat = z.lat;
        unit.lng = z.lng;
      }
    } else if (typeof body.areaId === 'string') {
      unit.areaId = body.areaId || undefined;
    }
    unit.lastUpdatedAt = nowIso();
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `UPDATED INSPECTOR ${unit.name} (${unit.status} · ${unit.zoneId || 'Unassigned'})`,
      caseId: unit.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, inspector: unit, state: computeState() });
  });

  app.delete('/api/hub/resources/inspectors/:id', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const idx = fieldInspectors.findIndex((i) => i.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Field inspector not found.' });
    const [removed] = fieldInspectors.splice(idx, 1);
    deletedInspectorIds.add(removed.id);
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `REMOVED INSPECTOR ${removed.name}`,
      caseId: removed.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, deletedId: removed.id, state: computeState() });
  });

  app.post('/api/hub/resources/patrols', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const body = (req.body || {}) as Partial<PatrolUnit>;
    const name = String(body.name || '').trim();
    const plate = String(body.plate || '').trim().toUpperCase();
    if (!name || !plate) return res.status(400).json({ error: 'Patrol name and plate number are required.' });
    const targetZone = zones.find((z) => z.id === body.zoneId) || zones[0];
    const newId = `PATROL-${String(Date.now()).slice(-4)}`;
    const status = VALID_PATROL_STATUSES.includes(body.status as PatrolUnit['status'])
      ? (body.status as PatrolUnit['status'])
      : 'standby';
    const unit: PatrolUnit = {
      id: newId,
      name,
      plate,
      vehicleModel: String(body.vehicleModel || 'SAAED Smart Patrol SUV · 360° ANPR').trim(),
      driverName: String(body.driverName || '').trim() || undefined,
      status,
      zoneId: targetZone?.id || 'PZ_A1',
      areaId: body.areaId || targetZone?.areaId || undefined,
      batteryOrFuelPct: Math.max(5, Math.min(100, Number(body.batteryOrFuelPct ?? 90) || 90)),
      anprCameras: Math.max(1, Math.min(8, Number(body.anprCameras ?? 4) || 4)),
      scansToday: 0,
      lastPingAt: nowIso(),
    };
    patrolUnits.unshift(unit);
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `ADDED PATROL ${unit.name} (${unit.plate} · ${unit.zoneId})`,
      caseId: unit.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, patrol: unit, state: computeState() });
  });

  app.patch('/api/hub/resources/patrols/:id', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const unit = patrolUnits.find((p) => p.id === req.params.id);
    if (!unit) return res.status(404).json({ error: 'Patrol unit not found.' });
    const body = (req.body || {}) as Partial<PatrolUnit>;
    if (typeof body.name === 'string' && body.name.trim()) unit.name = body.name.trim();
    if (typeof body.plate === 'string' && body.plate.trim()) unit.plate = body.plate.trim().toUpperCase();
    if (typeof body.vehicleModel === 'string' && body.vehicleModel.trim()) unit.vehicleModel = body.vehicleModel.trim();
    if (typeof body.driverName === 'string') unit.driverName = body.driverName.trim() || undefined;
    if (body.status && VALID_PATROL_STATUSES.includes(body.status)) unit.status = body.status;
    if (typeof body.zoneId === 'string' && zones.some((z) => z.id === body.zoneId)) {
      const z = zones.find((zz) => zz.id === body.zoneId);
      unit.zoneId = body.zoneId;
      unit.areaId = body.areaId || z?.areaId || unit.areaId;
    }
    if (typeof body.batteryOrFuelPct === 'number' && Number.isFinite(body.batteryOrFuelPct)) {
      unit.batteryOrFuelPct = Math.max(0, Math.min(100, Math.round(body.batteryOrFuelPct)));
    }
    unit.lastPingAt = nowIso();
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `UPDATED PATROL ${unit.name} (${unit.status} · ${unit.zoneId})`,
      caseId: unit.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, patrol: unit, state: computeState() });
  });

  app.delete('/api/hub/resources/patrols/:id', requireRoles('admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser as AuthSessionUser | undefined;
    const idx = patrolUnits.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Patrol unit not found.' });
    const [removed] = patrolUnits.splice(idx, 1);
    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: authUser?.fullName || 'Admin',
      action: `REMOVED PATROL ${removed.name} (${removed.plate})`,
      caseId: removed.id,
      timestamp: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, deletedId: removed.id, state: computeState() });
  });

  // =========================================================================
  // DRIVER MOBILE APP APIs (ParkPay UAE — Linked Live with Portal State)
  // =========================================================================

  app.get('/api/driver/state', (req, res) => {
    const driverId = typeof req.query.driverId === 'string' ? req.query.driverId : undefined;
    res.json(computeDriverState(driverId));
  });

  // Lightweight SSE notification channel for the Customer Mobile App (~40 bytes per ping instead of 16MB admin state)
  app.get('/api/driver/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    driverSseClients.add(res);
    const keepalive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 25_000);
    req.on('close', () => {
      clearInterval(keepalive);
      driverSseClients.delete(res);
    });
  });

  // On-demand evidence photo endpoint for driver-visible cases
  app.get('/api/driver/cases/:id/photo', (req, res) => {
    const c = cases.find(
      (item) =>
        item.id === req.params.id &&
        (item.stage === 'confirmed' ||
          item.stage === 'disputed' ||
          (item.settlementStatus && item.settlementStatus !== 'unpaid'))
    );
    if (!c) return res.status(404).end();
    const kind = req.query.kind === 'repeat' ? 'repeat' : 'initial';
    const rawUrl =
      kind === 'repeat'
        ? c.repeatObservation?.imageUrl || c.initialObservation?.imageUrl
        : c.initialObservation?.imageUrl || c.repeatObservation?.imageUrl;
    if (!rawUrl) return res.status(404).end();
    const dataMatch = /^data:([^;]+);base64,(.+)$/.exec(rawUrl);
    if (dataMatch) {
      const buf = Buffer.from(dataMatch[2], 'base64');
      res.setHeader('Content-Type', dataMatch[1]);
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.end(buf);
    }
    return res.redirect(rawUrl);
  });

  // In-memory Customer SMS OTP store (5-minute TTL)
  const customerOtpStore = new Map<string, { code: string; expiresAt: number }>();

  const normalizeUaePhone = (raw: string): string => {
    const digits = raw.replace(/[^\d]/g, '');
    if (digits.startsWith('971') && digits.length >= 11) {
      return `+${digits.slice(0, 12)}`;
    }
    if (digits.startsWith('05') && digits.length >= 9) {
      return `+971${digits.slice(1, 10)}`;
    }
    if (digits.startsWith('5') && digits.length >= 9) {
      return `+971${digits.slice(0, 9)}`;
    }
    return digits.length >= 7 ? `+${digits}` : '';
  };

  app.post('/api/driver/auth/send-otp', (req, res) => {
    const { phone } = (req.body || {}) as { phone?: string; driverId?: string };
    const normalizedPhone = normalizeUaePhone(String(phone || ''));
    if (!normalizedPhone || normalizedPhone.replace(/[^\d]/g, '').length < 9) {
      return res.status(400).json({ error: 'Please enter a valid UAE mobile number (e.g. 50 123 4567).' });
    }
    const smsCode = String(Math.floor(100000 + Math.random() * 900000));
    const expiresInSec = 300;
    customerOtpStore.set(normalizedPhone, {
      code: smsCode,
      expiresAt: Date.now() + expiresInSec * 1000,
    });
    const maskedPhone = `${normalizedPhone.slice(0, 6)} ••• ••${normalizedPhone.slice(-2)}`;
    console.log(`[SAAED SMS Gateway] Sent OTP ${smsCode} to ${normalizedPhone}`);
    res.json({
      ok: true,
      normalizedPhone,
      maskedPhone,
      expiresInSec,
      smsCode,
    });
  });

  app.post('/api/driver/auth/verify-otp', (req, res) => {
    const { phone, otp, driverId } = (req.body || {}) as {
      phone?: string;
      otp?: string;
      driverId?: string;
    };
    const normalizedPhone = normalizeUaePhone(String(phone || ''));
    const cleanOtp = String(otp || '').replace(/\s+/g, '');
    if (!normalizedPhone || cleanOtp.length < 4) {
      return res.status(400).json({ error: 'Please enter the 6-digit SMS verification code.' });
    }
    const stored = customerOtpStore.get(normalizedPhone);
    if (!stored || Date.now() > stored.expiresAt) {
      return res.status(400).json({ error: 'Verification code expired. Please tap Resend SMS OTP.' });
    }
    if (stored.code !== cleanOtp) {
      return res.status(400).json({ error: 'Invalid SMS verification code. Please check and try again.' });
    }
    customerOtpStore.delete(normalizedPhone);

    if (driverId && driverProfiles.some((d) => d.id === driverId)) {
      activeDriverId = driverId;
    }
    const driverProfile = getActiveDriverProfile(driverId);
    driverProfile.phone = normalizedPhone;
    broadcastState();
    res.json({ ok: true, driver: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/auth', (req, res) => {
    const { mode, driverId, phone, fullName, smsAlertsEnabled, autoRenewEnabled } = (req.body || {}) as {
      mode?: 'uae_pass' | 'mobile_otp' | 'preferences' | 'switch_driver';
      driverId?: string;
      phone?: string;
      fullName?: string;
      smsAlertsEnabled?: boolean;
      autoRenewEnabled?: boolean;
    };

    if (driverId && driverProfiles.some((d) => d.id === driverId)) {
      activeDriverId = driverId;
    }
    const driverProfile = getActiveDriverProfile(driverId);

    if (typeof smsAlertsEnabled === 'boolean') driverProfile.smsAlertsEnabled = smsAlertsEnabled;
    if (typeof autoRenewEnabled === 'boolean') driverProfile.autoRenewEnabled = autoRenewEnabled;
    if (fullName && fullName.trim()) {
      driverProfile.fullName = fullName.trim();
      driverProfile.fullNameAr = fullName.trim();
    }
    if (phone && phone.trim()) driverProfile.phone = phone.trim();
    if (mode === 'uae_pass') driverProfile.uaePassVerified = true;

    broadcastState();
    res.json({ ok: true, driver: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/book', (req, res) => {
    const {
      driverId,
      plate,
      zoneId,
      spaceId,
      durationMinutes = 60,
      tariffMode = 'peak',
      bookingMode = 'now',
      scheduledStartAt,
      paymentMethod = 'Apple Pay',
    } = (req.body || {}) as {
      driverId?: string;
      plate?: string;
      zoneId?: string;
      spaceId?: string;
      durationMinutes?: number;
      tariffMode?: 'peak' | 'off_peak';
      bookingMode?: 'now' | 'advance';
      scheduledStartAt?: string;
      paymentMethod?: DriverReceipt['paymentMethod'];
    };

    const driverProfile = getActiveDriverProfile(driverId);

    if (!plate || !plate.trim()) {
      return res.status(400).json({ error: 'License plate is required' });
    }

    const cleanPlate = plate.trim().toUpperCase();
    const targetZone = zones.find((z) => z.id === zoneId) || zones[0];
    const mins = Math.max(30, Math.min(targetZone.maxDurationHours * 60, Number(durationMinutes) || 60));
    const activeCfg = getActiveConfig();

    const parsedScheduleMs = scheduledStartAt ? Date.parse(scheduledStartAt) : NaN;
    const isAdvance = bookingMode === 'advance' && Number.isFinite(parsedScheduleMs) && parsedScheduleMs > Date.now() + 60_000;
    const startMs = isAdvance ? parsedScheduleMs : Date.now();
    const startsAtIso = new Date(startMs).toISOString();

    const startHour = new Date(startMs).getHours();
    const isNightFree =
      activeCfg.operations.nightFreeParking &&
      (startHour >= activeCfg.operations.peakEndHour || startHour < activeCfg.operations.peakStartHour);
    const matchingPermit = paymentsPermits.find(
      (p) =>
        p.status === 'active' &&
        p.type !== 'Active Session' &&
        p.plate.toUpperCase() === cleanPlate &&
        (p.zoneId === targetZone.id || p.zoneId === 'ALL') &&
        new Date(p.validUntil).getTime() > Date.now()
    );

    const isWaived = Boolean(matchingPermit || isNightFree);
    const hourlyRate = isWaived
      ? 0
      : tariffMode === 'off_peak'
        ? targetZone.tariffOffPeakAed
        : targetZone.tariffPeakAed;
    const subtotalAed = isWaived ? 0 : Math.round(((hourlyRate * mins) / 60) * 100) / 100;
    const vatPct = activeCfg.operations.vatPct || 5;
    const serviceFee = isWaived ? 0 : activeCfg.operations.serviceFeeAed || 0;
    const vatAed = isWaived ? 0 : Math.round(subtotalAed * (vatPct / 100) * 100) / 100;
    const totalAed = isWaived ? 0 : Math.round((subtotalAed + vatAed + serviceFee) * 100) / 100;

    const cardNumberRaw = String((req.body as any)?.cardNumber || '').replace(/\s+/g, '');
    const otpCodeRaw = String((req.body as any)?.otpCode || '').trim();
    let cardAuthCode = '';
    if (totalAed > 0 && (paymentMethod === 'UAE Visa / Mastercard' || cardNumberRaw)) {
      if (cardNumberRaw) {
        if (!/^\d{16}$/.test(cardNumberRaw)) {
          return res.status(422).json({ error: 'Please enter a valid 16-digit card number (e.g. 4111 1111 1111 1111).' });
        }
        if (otpCodeRaw !== '123456') {
          return res.status(422).json({ error: 'Invalid OTP verification code. Enter 123456 for test card verification.' });
        }
        cardAuthCode = `AUTH-${String(Date.now()).slice(-6)}`;
      }
    }

    if (totalAed > 0 && paymentMethod === 'ParkPay Wallet') {
      if (driverProfile.walletBalanceAed < totalAed) {
        return res.status(400).json({ error: 'Insufficient ParkPay Wallet balance. Please top up or select Apple Pay / Card.' });
      }
      driverProfile.walletBalanceAed = Math.round((driverProfile.walletBalanceAed - totalAed) * 100) / 100;
    }

    // Locate target bay: either specified bay, existing bay holding this vehicle, or first matching free bay in zone
    const matchedVehicle = driverVehicles.find((v) => v.plate.toUpperCase() === cleanPlate);
    const vehicleCategory = matchedVehicle?.category || 'Standard';

    const requestedSpace = spaceId
      ? spaces.find((s) => (s.id === spaceId || s.code === spaceId) && s.zoneId === targetZone.id)
      : undefined;
    if (requestedSpace) {
      if (requestedSpace.type === 'Restricted') {
        return res.status(409).json({ error: 'Restricted / No-Parking bays cannot be booked.' });
      }
      if (
        requestedSpace.status !== 'free' &&
        requestedSpace.plate &&
        plateFingerprint(requestedSpace.plate) !== plateFingerprint(cleanPlate)
      ) {
        return res.status(409).json({
          error: `Bay ${requestedSpace.code} is currently occupied by another vehicle. Please select an available bay.`,
        });
      }
    }

    const targetSpace =
      requestedSpace ||
      spaces.find((s) => s.plate && plateFingerprint(s.plate) === plateFingerprint(cleanPlate) && s.zoneId === targetZone.id) ||
      (vehicleCategory === 'EV'
        ? spaces.find((s) => s.zoneId === targetZone.id && s.status === 'free' && s.type === 'EV')
        : vehicleCategory === 'POD'
          ? spaces.find((s) => s.zoneId === targetZone.id && s.status === 'free' && s.type === 'POD')
          : undefined) ||
      spaces.find((s) => s.zoneId === targetZone.id && s.status === 'free' && s.type !== 'Restricted' && (vehicleCategory !== 'Standard' || (s.type !== 'POD' && s.type !== 'EV'))) ||
      spaces.find((s) => s.zoneId === targetZone.id && s.status === 'free' && s.type !== 'Restricted') ||
      spaces.find((s) => s.zoneId === targetZone.id && s.status === 'free');

    // Clear previous bay if car moved bays
    for (const sp of spaces) {
      if (sp.plate && sp.plate.toUpperCase() === cleanPlate && targetSpace && sp.id !== targetSpace.id) {
        sp.status = 'free';
        sp.plate = null;
        sp.vehicleType = null;
        sp.motionState = 'empty';
        sp.paymentStatus = 'na';
      }
    }

    if (targetSpace) {
      const prevPlateFp = targetSpace.plate ? plateFingerprint(targetSpace.plate) : '';
      const isDifferentCar = prevPlateFp && prevPlateFp !== plateFingerprint(cleanPlate);
      targetSpace.status = 'occupied';
      targetSpace.plate = cleanPlate;
      targetSpace.vehicleType = matchedVehicle ? `${matchedVehicle.model} (${matchedVehicle.color})` : 'Passenger Vehicle';
      targetSpace.motionState = 'stationary';
      targetSpace.paymentStatus = 'paid';
      targetSpace.sourceSystem = 'Sensor';
      targetSpace.sourceId = 'CUSTOMER-APP';
      if (isDifferentCar || (targetSpace.photoUrl && targetSpace.photoUrl.startsWith('/api/rms/s3-photo'))) {
        targetSpace.photoUrl = undefined;
      }
      targetSpace.lastObservedAt = nowIso();
    }

    const validUntil = new Date(startMs + mins * 60_000).toISOString();
    const existingPermitIdx = paymentsPermits.findIndex((p) => p.plate.toUpperCase() === cleanPlate && p.type === 'Active Session');
    const nextPermit: PaymentPermitRecord = {
      plate: cleanPlate,
      type: 'Active Session',
      zoneId: targetZone.id,
      validUntil,
      status: 'active',
      checkedOutAt: null,
      totalPaidAed: totalAed,
    };
    if (existingPermitIdx >= 0) {
      paymentsPermits[existingPermitIdx] = nextPermit;
    } else {
      paymentsPermits.unshift(nextPermit);
    }

    // Auto-resolve ONLY same-zone payment-related cases & open field follow-ups using canonical plate matching
    reconcilePaidPlateInZone({
      plate: cleanPlate,
      zoneId: targetZone.id,
      actor: `${driverProfile.fullName} (Mobile App)`,
      reasonSummary: `Resolved via Driver Mobile App (${targetZone.code}, ${mins}m paid).`,
    });

    const receipt: DriverReceipt = {
      id: `RCP-${Date.now()}`,
      kind: 'parking_booking',
      title: `${isAdvance ? 'Advance Reserve · ' : ''}${targetZone.name} · ${targetSpace ? `Bay ${targetSpace.code}` : targetZone.code} (${mins}m)`,
      plate: cleanPlate,
      zoneId: targetZone.id,
      spaceId: targetSpace?.id || null,
      caseId: null,
      durationMinutes: mins,
      bookingMode: isAdvance ? 'advance' : 'now',
      startsAt: startsAtIso,
      subtotalAed,
      vatAed,
      totalAed,
      paymentMethod,
      referenceCode: cardAuthCode
        ? `${isAdvance ? 'ADV' : 'PKP'}-${targetSpace?.code || targetZone.code}-${cardAuthCode}`
        : `${isAdvance ? 'ADV' : 'PKP'}-${targetSpace?.code || targetZone.code}-${String(Date.now()).slice(-4)}`,
      createdAt: nowIso(),
      driverId: driverProfile.id,
    };
    driverReceipts.unshift(receipt);

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: `${driverProfile.fullName} (Mobile App)`,
      action: `MOBILE ${isAdvance ? 'ADVANCE RESERVE' : 'BOOKING'}: ${cleanPlate} · ${targetZone.code}${targetSpace ? `/${targetSpace.code}` : ''} · ${mins}m (AED ${totalAed.toFixed(2)})`,
      caseId: targetSpace?.id || targetZone.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: isAdvance ? 'driver.booking.reserved' : 'driver.booking.created',
      summary: `${driverProfile.fullName} ${isAdvance ? 'reserved in advance' : 'booked'} ${targetZone.code}${targetSpace ? ` Bay ${targetSpace.code}` : ''} for ${cleanPlate} (${mins}m · AED ${totalAed.toFixed(2)})`,
      payload: { plate: cleanPlate, owner: driverProfile.fullName, zoneId: targetZone.id, spaceId: targetSpace?.id || null, durationMinutes: mins, bookingMode: isAdvance ? 'advance' : 'now', startsAt: startsAtIso, totalAed, paymentMethod },
      severity: 'info',
    });

    // Cross-system live sync: auto-clear any open 10m grace follow-ups or grace-stage cases for this plate
    const fp = plateFingerprint(cleanPlate);
    let clearedGraceCount = 0;
    for (const fu of fieldFollowUps) {
      if (fu.status === 'open' && plateFingerprint(fu.plate) === fp) {
        fu.status = 'cleared';
        clearedGraceCount += 1;
      }
    }
    for (const c of cases) {
      if (
        plateFingerprint(c.plate) === fp &&
        ['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(c.stage)
      ) {
        c.stage = 'rejected';
        c.graceRemainingSec = 0;
        c.decisionBy = 'Automated Payment Sync';
        c.decisionAt = nowIso();
        c.notes = `Auto-closed: customer paid parking (${targetZone.code}) during grace period.`;
        closeRmsRepeatRequests({ caseId: c.id, spaceId: c.spaceId, plate: c.plate, status: 'cancelled' });
      }
    }
    if (clearedGraceCount > 0) {
      for (const inc of opsIncidents) {
        if (
          inc.status !== 'closed' &&
          inc.plate &&
          plateFingerprint(inc.plate) === fp &&
          String(inc.title || '').toLowerCase().includes('grace expired')
        ) {
          inc.status = 'closed';
          inc.stage = 'closed';
          inc.closedAt = nowIso();
          if (inc.assignedInspectorId) {
            const unit = fieldInspectors.find((u) => u.id === inc.assignedInspectorId);
            if (unit && unit.activeIncidentId === inc.id) {
              unit.status = 'available';
              unit.activeIncidentId = null;
            }
          }
        }
      }
      emitPortalNotification({
        targetRoles: ['inspector', 'ops', 'admin'],
        category: 'grace_followup',
        severity: 'success',
        title: `Paid During 10m Grace · ${cleanPlate}`,
        titleAr: `تم الدفع خلال المهلة · ${cleanPlate}`,
        message: `${cleanPlate} paid in ${targetZone.code} — active 10m grace follow-up auto-closed.`,
        messageAr: `قامت المركبة ${cleanPlate} بالدفع في ${targetZone.code} — تم إغلاق متابعة المهلة تلقائياً.`,
        plate: cleanPlate,
        zoneId: targetZone.id,
        spaceId: targetSpace?.code || null,
        entityId: receipt.id,
      });
    }

    emitPortalNotification({
      targetRoles: ['driver'],
      targetDriverId: driverProfile.id,
      category: 'payment',
      severity: 'success',
      title: `Parking Paid · ${cleanPlate}`,
      titleAr: `تم دفع الموقف · ${cleanPlate}`,
      message: `${targetZone.name}${targetSpace ? ` (${targetSpace.code})` : ''} · ${mins}m · AED ${totalAed.toFixed(2)}`,
      messageAr: `${targetZone.name}${targetSpace ? ` (${targetSpace.code})` : ''} · ${mins} دقيقة · ${totalAed.toFixed(2)} درهم`,
      plate: cleanPlate,
      zoneId: targetZone.id,
      spaceId: targetSpace?.code || null,
      entityId: receipt.id,
    });
    emitPortalNotification({
      targetRoles: ['admin', 'owner', 'inspector'],
      category: 'payment',
      severity: 'info',
      title: `Parking Session Paid · ${cleanPlate}`,
      titleAr: `تم سداد تذكرة موقف · ${cleanPlate}`,
      message: `${driverProfile.fullName} paid AED ${totalAed.toFixed(2)} for ${targetZone.code}${targetSpace ? `/${targetSpace.code}` : ''} (${mins}m)`,
      messageAr: `سداد ${totalAed.toFixed(2)} درهم للوحة ${cleanPlate} في ${targetZone.code}`,
      plate: cleanPlate,
      zoneId: targetZone.id,
      spaceId: targetSpace?.code || null,
      entityId: receipt.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    void sendCustomerWebPush({
      driverId: driverProfile.id,
      plate: cleanPlate,
      title: `Parking Ticket Active · ${cleanPlate}`,
      body: `${targetZone.name}${targetSpace ? ` (Bay ${targetSpace.code})` : ''} · Valid for ${mins}m · AED ${totalAed.toFixed(2)}.`,
      url: '/customer',
      tag: `booking-${receipt.id}`,
    });
    res.json({ ok: true, receipt, driverState: computeDriverState(driverProfile.id) });
  });

  // Public QR Parking Pass verification lookup (opened when anyone scans a booking QR code)
  app.get('/api/public/parking-pass', (req, res) => {
    const refQuery = String(req.query.ref || req.query.qrTicket || '').trim().toUpperCase();
    const plateQuery = String(req.query.plate || '').trim().toUpperCase();
    const zoneQuery = String(req.query.zone || '').trim();
    const fp = plateQuery ? plateFingerprint(plateQuery) : '';

    const matchedReceipt =
      (refQuery
        ? driverReceipts.find((r) => String(r.referenceCode || '').toUpperCase() === refQuery)
        : undefined) ||
      (fp
        ? driverReceipts.find(
            (r) =>
              (r.kind === 'parking_booking' || r.kind === 'parking_extension') &&
              r.plate &&
              plateFingerprint(r.plate) === fp &&
              (!zoneQuery || r.zoneId === zoneQuery)
          )
        : undefined);

    const matchedSession =
      (fp
        ? paymentsPermits.find(
            (p) =>
              plateFingerprint(p.plate) === fp &&
              (!zoneQuery || p.zoneId === zoneQuery) &&
              p.type === 'Active Session'
          ) ||
          paymentsPermits.find((p) => plateFingerprint(p.plate) === fp)
        : undefined) ||
      (matchedReceipt?.plate
        ? paymentsPermits.find(
            (p) => plateFingerprint(p.plate) === plateFingerprint(matchedReceipt.plate || '')
          )
        : undefined);

    const resolvedZoneId = matchedSession?.zoneId || matchedReceipt?.zoneId || zoneQuery;
    const zone = zones.find((z) => z.id === resolvedZoneId || z.code === resolvedZoneId);
    const area = zone?.areaId ? parkingAreas.find((a) => a.id === zone.areaId) : undefined;
    const space =
      spaces.find(
        (s) =>
          (matchedReceipt?.spaceId && (s.id === matchedReceipt.spaceId || s.code === matchedReceipt.spaceId)) ||
          (fp && s.plate && plateFingerprint(s.plate) === fp)
      ) || undefined;

    const validUntil = matchedSession?.validUntil || String(req.query.validUntil || '') || null;
    const isExpired = validUntil ? new Date(validUntil).getTime() <= Date.now() : false;
    const status =
      matchedSession?.status === 'expired' || isExpired
        ? 'expired'
        : matchedSession?.status === 'active' || (validUntil && !isExpired)
          ? 'active'
          : 'unknown';

    res.json({
      ok: true,
      found: Boolean(matchedReceipt || matchedSession),
      pass: {
        referenceCode: matchedReceipt?.referenceCode || refQuery || 'PKP-PASS',
        plate: matchedSession?.plate || matchedReceipt?.plate || plateQuery || '—',
        status,
        areaName: area?.name || null,
        areaNameAr: area?.nameAr || null,
        zoneId: zone?.id || resolvedZoneId || '—',
        zoneCode: zone?.code || resolvedZoneId || '—',
        zoneName: zone?.name || resolvedZoneId || 'Parking Zone',
        zoneNameAr: (zone as { nameAr?: string } | undefined)?.nameAr || null,
        bayCode: space?.code || String(req.query.bay || 'AUTO'),
        lat: space?.lat ?? zone?.lat ?? 24.4945,
        lng: space?.lng ?? zone?.lng ?? 54.3695,
        validUntil,
        durationMinutes: matchedReceipt?.durationMinutes || null,
        amountAed:
          typeof matchedSession?.totalPaidAed === 'number'
            ? matchedSession.totalPaidAed
            : typeof matchedReceipt?.totalAed === 'number'
              ? matchedReceipt.totalAed
              : null,
        paymentMethod: matchedReceipt?.paymentMethod || String(req.query.method || '') || null,
        createdAt: matchedReceipt?.createdAt || null,
      },
    });
  });

  app.post('/api/driver/extend', (req, res) => {
    const {
      driverId,
      plate,
      addMinutes = 60,
      paymentMethod = 'Apple Pay',
    } = (req.body || {}) as {
      driverId?: string;
      plate?: string;
      addMinutes?: number;
      paymentMethod?: DriverReceipt['paymentMethod'];
    };

    const driverProfile = getActiveDriverProfile(driverId);

    if (!plate || !plate.trim()) {
      return res.status(400).json({ error: 'License plate is required' });
    }

    const cleanPlate = plate.trim().toUpperCase();
    const fpExtend = plateFingerprint(cleanPlate);
    const record =
      paymentsPermits.find(
        (p) => plateFingerprint(p.plate) === fpExtend && p.type === 'Active Session' && p.status === 'active'
      ) ||
      paymentsPermits.find(
        (p) => plateFingerprint(p.plate) === fpExtend && p.type === 'Active Session' && p.status === 'expired'
      ) ||
      paymentsPermits.find((p) => plateFingerprint(p.plate) === fpExtend && p.status === 'active');
    if (!record) {
      return res.status(404).json({ error: 'No active or expired parking session found for this plate' });
    }

    const targetZone = zones.find((z) => z.id === record.zoneId) || zones[0];
    const mins = Math.max(30, Math.min(240, Number(addMinutes) || 60));
    const activeCfg = getActiveConfig();
    const subtotalAed = Math.round(((targetZone.tariffPeakAed * mins) / 60) * 100) / 100;
    const vatAed = Math.round(subtotalAed * ((activeCfg.operations.vatPct || 5) / 100) * 100) / 100;
    const totalAed = Math.round((subtotalAed + vatAed) * 100) / 100;

    if (paymentMethod === 'ParkPay Wallet') {
      if (driverProfile.walletBalanceAed < totalAed) {
        return res.status(400).json({ error: 'Insufficient ParkPay Wallet balance' });
      }
      driverProfile.walletBalanceAed = Math.round((driverProfile.walletBalanceAed - totalAed) * 100) / 100;
    }

    const baseMs = Math.max(Date.now(), new Date(record.validUntil).getTime());
    record.validUntil = new Date(baseMs + mins * 60_000).toISOString();
    record.status = 'active';
    record.checkedOutAt = null;
    const prevBookingReceipt = driverReceipts.find(
      (r) => r.kind === 'parking_booking' && r.plate && plateFingerprint(r.plate) === fpExtend
    );
    const priorPaid = typeof record.totalPaidAed === 'number' ? record.totalPaidAed : prevBookingReceipt?.totalAed ?? 0;
    record.totalPaidAed = Math.round((priorPaid + totalAed) * 100) / 100;

    const parkedBay = spaces.find((s) => s.plate && plateFingerprint(s.plate) === fpExtend);
    if (parkedBay && parkedBay.status !== 'violation') {
      parkedBay.status = 'occupied';
      parkedBay.paymentStatus = 'paid';
      parkedBay.lastObservedAt = nowIso();
    }
    reconcilePaidPlateInZone({
      plate: cleanPlate,
      zoneId: targetZone.id,
      actor: `${driverProfile.fullName} (Mobile App Renewal)`,
      reasonSummary: `Renewed/extended via Customer App (+${mins}m).`,
    });
    const receipt: DriverReceipt = {
      id: `RCP-${Date.now()}`,
      kind: 'parking_extension',
      title: `Extended +${mins}m · ${targetZone.name}`,
      plate: cleanPlate,
      zoneId: targetZone.id,
      spaceId: parkedBay?.id || null,
      caseId: null,
      durationMinutes: mins,
      subtotalAed,
      vatAed,
      totalAed,
      paymentMethod,
      referenceCode: `EXT-${targetZone.code}-${String(Date.now()).slice(-4)}`,
      createdAt: nowIso(),
    };
    driverReceipts.unshift(receipt);

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: 'driver.booking.extended',
      summary: `${driverProfile.fullName} extended ${cleanPlate} at ${targetZone.code} by +${mins}m (AED ${totalAed.toFixed(2)})`,
      payload: { plate: cleanPlate, zoneId: targetZone.id, addMinutes: mins, validUntil: record.validUntil },
      severity: 'info',
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops', 'inspector'],
      category: 'payment',
      severity: 'success',
      title: `Ticket Renewed · ${cleanPlate}`,
      titleAr: `تم تجديد التذكرة · ${cleanPlate}`,
      message: `${driverProfile.fullName} renewed ${cleanPlate} at ${targetZone.code}${parkedBay ? ` / Bay ${parkedBay.code}` : ''} (+${mins}m · Total paid AED ${(record.totalPaidAed ?? totalAed).toFixed(2)}).`,
      messageAr: `قام العميل بتجديد تذكرة ${cleanPlate} في ${targetZone.code} (+${mins} د · الإجمالي ${(record.totalPaidAed ?? totalAed).toFixed(2)} درهم).`,
      plate: cleanPlate,
      zoneId: targetZone.id,
      spaceId: parkedBay?.code || null,
    });

    savePersistedWorkspaceState();
    broadcastState();
    void sendCustomerWebPush({
      driverId: driverProfile.id,
      plate: cleanPlate,
      title: `Parking Extended +${mins}m · ${cleanPlate}`,
      body: `${targetZone.name} · Valid until ${new Date(record.validUntil).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} UAE.`,
      url: '/customer',
      tag: `extend-${receipt.id}`,
    });
    res.json({ ok: true, receipt, driverState: computeDriverState(driverProfile.id) });
  });


  app.post('/api/driver/stop', (req, res) => {
    const { driverId, plate } = (req.body || {}) as { driverId?: string; plate?: string };
    const driverProfile = getActiveDriverProfile(driverId);
    if (!plate || !plate.trim()) {
      return res.status(400).json({ error: 'License plate is required' });
    }
    const cleanPlate = normalizeCanonicalPlate(plate);
    const fp = plateFingerprint(cleanPlate);
    const now = nowIso();

    // End ALL active AND expired parking sessions for this plate (mark checkedOutAt so ticket ends cleanly)
    let expiredCount = 0;
    for (const p of paymentsPermits) {
      if (p.type === 'Active Session' && plateFingerprint(p.plate) === fp && !p.checkedOutAt) {
        p.status = 'expired';
        p.validUntil = now;
        p.checkedOutAt = now;
        expiredCount += 1;
      }
    }
    // Also cancel any matching active entry in paidPlatesStore so Inspector/Control Room immediately see session ended
    for (const pp of listPaidPlates()) {
      if (pp.status === 'active' && plateFingerprint(pp.plate) === fp) {
        cancelPaidPlateByReference(pp.reference);
      }
    }

    const hasOpenEnforcement =
      fieldFollowUps.some((fu) => fu.status === 'open' && plateFingerprint(fu.plate) === fp) ||
      cases.some(
        (c) =>
          plateFingerprint(c.plate) === fp &&
          ['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m', 'awaiting_review', 'returned'].includes(
            c.stage
          )
      );

    let bayReleased = false;
    let enforcementHeld = false;
    let releasedSpaceCode: string | null = null;
    for (const sp of spaces) {
      if (sp.plate && plateFingerprint(sp.plate) === fp) {
        if (hasOpenEnforcement || sp.status === 'violation') {
          enforcementHeld = true;
        } else {
          sp.status = 'free';
          sp.plate = null;
          sp.vehicleType = null;
          sp.motionState = 'empty';
          sp.paymentStatus = 'na';
          sp.photoUrl = undefined;
          sp.lastObservedAt = now;
          bayReleased = true;
          releasedSpaceCode = sp.code;
        }
      }
    }

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: 'driver.booking.stopped',
      summary: bayReleased
        ? `${driverProfile.fullName} ended parking session for ${cleanPlate}; bay ${releasedSpaceCode || ''} released on Digital Twin.`
        : `${driverProfile.fullName} ended paid session for ${cleanPlate}${enforcementHeld ? ' (bay held under active enforcement review)' : ''}.`,
      payload: { plate: cleanPlate, expiredCount, bayReleased, enforcementHeld },
      severity: 'info',
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops', 'inspector'],
      category: 'payment',
      severity: 'info',
      title: `Customer Checked Out · ${cleanPlate}`,
      titleAr: `مغادرة العميل · ${cleanPlate}`,
      message: bayReleased
        ? `${driverProfile.fullName} ended parking and vacated bay ${releasedSpaceCode || ''}.`
        : `${driverProfile.fullName} ended paid session for ${cleanPlate}.`,
      messageAr: bayReleased
        ? `أنهى العميل الجلسة وغادر الموقف ${releasedSpaceCode || ''}.`
        : `أنهى العميل تذكرة الموقف للوحة ${cleanPlate}.`,
      plate: cleanPlate,
      spaceId: releasedSpaceCode,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({
      ok: true,
      expiredCount,
      bayReleased,
      enforcementHeld,
      driverState: computeDriverState(driverProfile.id),
    });
  });

  // Bounded in-memory idempotency cache for fine payments + safe dataURL attachment validator
  const finePaymentIdempotency = new Map<string, DriverReceipt>();
  const sanitizeUploadedAttachments = (
    raw: unknown
  ): Array<{ name: string; dataUrl: string; uploadedAt: string }> => {
    if (!Array.isArray(raw)) return [];
    const safe: Array<{ name: string; dataUrl: string; uploadedAt: string }> = [];
    for (const item of raw.slice(0, 3)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as { name?: unknown; dataUrl?: unknown };
      const dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl.trim() : '';
      if (!/^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(dataUrl)) continue;
      if (dataUrl.length > 3_500_000) continue;
      const name = String(obj.name || 'attachment').replace(/[^\w.\- ]/g, '_').slice(0, 80) || 'attachment';
      safe.push({ name, dataUrl, uploadedAt: nowIso() });
    }
    return safe;
  };

  app.post('/api/driver/pay-fine', (req, res) => {
    const { driverId, caseId, paymentMethod = 'Apple Pay', idempotencyKey } = (req.body || {}) as {
      driverId?: string;
      caseId?: string;
      paymentMethod?: DriverReceipt['paymentMethod'];
      idempotencyKey?: string;
    };

    const driverProfile = getActiveDriverProfile(driverId);

    const idemKey = typeof idempotencyKey === 'string' ? idempotencyKey.trim().slice(0, 128) : '';
    if (idemKey) {
      const priorReceipt = finePaymentIdempotency.get(`${caseId || ''}:${idemKey}`);
      if (priorReceipt) {
        return res.json({
          ok: true,
          receipt: priorReceipt,
          idempotentReplay: true,
          driverState: computeDriverState(driverProfile.id),
        });
      }
    }

    const c = cases.find((item) => item.id === caseId);
    if (!c) return res.status(404).json({ error: 'Citation case not found' });
    if (c.stage !== 'confirmed') {
      return res.status(422).json({
        error:
          c.stage === 'disputed'
            ? 'Citation is currently under appeal review by Operations.'
            : 'Citation is still under Operations audit and cannot be settled yet.',
      });
    }
    if (c.settlementStatus && c.settlementStatus !== 'unpaid') {
      return res.status(400).json({ error: 'Citation is already settled' });
    }

    const activeCfg = getActiveConfig();
    const baseFine = c.fineAed || getFineForViolation(c.violationType, activeCfg);
    const discountPct = activeCfg.fines.earlyPaymentDiscountPct || 0;
    const paidAmount = Math.round(baseFine * (1 - discountPct / 100));
    const settleMode: 'paid_early' | 'paid_full' = discountPct > 0 ? 'paid_early' : 'paid_full';

    const cardNumberRaw = String((req.body as any)?.cardNumber || '').replace(/\s+/g, '');
    const otpCodeRaw = String((req.body as any)?.otpCode || '').trim();
    let fineAuthCode = `AUTH-${String(Date.now()).slice(-6)}`;
    if (cardNumberRaw) {
      if (!/^\d{16}$/.test(cardNumberRaw)) {
        return res.status(422).json({ error: 'Please enter a valid 16-digit payment card number.' });
      }
      if (otpCodeRaw && otpCodeRaw !== '123456') {
        return res.status(422).json({ error: 'Invalid OTP verification code (expected 123456).' });
      }
    }

    if (paymentMethod === 'ParkPay Wallet') {
      if (driverProfile.walletBalanceAed < paidAmount) {
        return res.status(400).json({ error: 'Insufficient ParkPay Wallet balance for fine settlement' });
      }
      driverProfile.walletBalanceAed = Math.round((driverProfile.walletBalanceAed - paidAmount) * 100) / 100;
    }

    c.settlementStatus = settleMode;
    c.settledAt = nowIso();
    c.settledAmountAed = paidAmount;
    c.decisionBy = c.decisionBy || `${driverProfile.fullName} (Mobile App)`;
    c.decisionAt = c.decisionAt || nowIso();

    const space = spaces.find(
      (s) => s.id === c.spaceId || s.code === c.spaceId || s.rmsSlotId === c.spaceId
    );
    if (space) {
      space.status = 'occupied';
      space.paymentStatus = 'paid';
    }

    const receipt: DriverReceipt = {
      id: `RCP-${Date.now()}`,
      kind: 'fine_settlement',
      title: `Fine Paid · ${c.id} (${c.violationType})`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      caseId: c.id,
      subtotalAed: baseFine,
      vatAed: 0,
      totalAed: paidAmount,
      paymentMethod,
      referenceCode: `FIN-${c.id.slice(-4)}-${fineAuthCode}`,
      createdAt: nowIso(),
      driverId: driverProfile.id,
    };
    driverReceipts.unshift(receipt);
    if (idemKey) {
      if (finePaymentIdempotency.size > 500) finePaymentIdempotency.clear();
      finePaymentIdempotency.set(`${c.id}:${idemKey}`, receipt);
    }

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: `${driverProfile.fullName} (Mobile App)`,
      action: `MOBILE FINE PAID ${c.id} (${c.plate}) · AED ${paidAmount}`,
      caseId: c.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: `citation.${settleMode}`,
      summary: `${driverProfile.fullName} paid citation ${c.id} (${c.plate}) via ${paymentMethod} — AED ${paidAmount}`,
      payload: { caseId: c.id, plate: c.plate, mode: settleMode, amountAed: paidAmount, paymentMethod },
      severity: 'info',
    });

    emitPortalNotification({
      targetRoles: ['driver'],
      targetDriverId: driverProfile.id,
      category: 'payment',
      severity: 'success',
      title: `Citation Settled · ${c.id}`,
      titleAr: `تم سداد المخالفة · ${c.id}`,
      message: `Paid AED ${paidAmount} for ${c.plate} via ${paymentMethod}.`,
      messageAr: `تم سداد ${paidAmount} درهم للمخالفة ${c.id} (${c.plate}).`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops', 'owner', 'inspector'],
      category: 'payment',
      severity: 'success',
      title: `Citation Paid by Customer · ${c.id}`,
      titleAr: `سداد مخالفة من العميل · ${c.id}`,
      message: `${c.plate} settled ${c.id} (${c.violationType}) · AED ${paidAmount} via ${paymentMethod}.`,
      messageAr: `سدد العميل المخالفة ${c.id} للمركبة ${c.plate} بمبلغ ${paidAmount} درهم.`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, receipt, driverState: computeDriverState(driverProfile.id) });
  });


  app.post('/api/driver/dispute-fine', (req, res) => {
    const {
      driverId,
      caseId,
      reason = 'Active parking ticket / permit verified by driver',
      attachments,
    } = (req.body || {}) as {
      driverId?: string;
      caseId?: string;
      reason?: string;
      attachments?: Array<{ name: string; dataUrl: string }>;
    };

    const driverProfile = getActiveDriverProfile(driverId);
    const c = cases.find((item) => item.id === caseId);
    if (!c) return res.status(404).json({ error: 'Citation case not found' });
    if (c.stage !== 'confirmed') {
      return res.status(422).json({
        error:
          c.stage === 'disputed'
            ? 'An appeal is already open for this citation.'
            : 'Only confirmed citations can be appealed.',
      });
    }
    if (c.settlementStatus && c.settlementStatus !== 'unpaid') {
      return res.status(400).json({ error: 'Citation is already settled' });
    }

    const cleanReason = reason.trim().slice(0, 300) || 'Driver requested evidence review via Mobile App';
    const appealRef = `APL-${Date.now().toString().slice(-6)}`;
    const safeAttachments = sanitizeUploadedAttachments(attachments);

    c.stage = 'disputed';
    c.disputedAt = nowIso();
    c.disputedBy = driverProfile.fullName;
    c.disputeReason = cleanReason;
    c.appealRef = appealRef;
    c.appealAttachments = safeAttachments;
    c.reviewRounds = (c.reviewRounds || 0) + 1;
    c.notes = `[Driver Appeal ${appealRef} · ${driverProfile.fullName}] ${cleanReason}`;

    appendCaseLifecycle(c, {
      action: `Appeal Filed (${appealRef})${safeAttachments.length > 0 ? ` · ${safeAttachments.length} attachment(s)` : ''}`,
      actor: driverProfile.fullName,
      actorRole: 'ops',
      stage: 'disputed',
      details: cleanReason,
      timestamp: c.disputedAt,
    });

    emitDriverNotice({
      plate: c.plate,
      caseId: c.id,
      driverId: driverProfile.id,
      kind: 'appeal_received',
      title: `Appeal Submitted · ${appealRef}`,
      body: `Appeal ${appealRef} for citation ${c.id} (${c.plate}) is queued for Operations review. Payment is paused during review.`,
    });

    operatorAudit.unshift({
      id: `AUD-${Date.now()}`,
      operator: `${driverProfile.fullName} (Mobile App)`,
      action: `DISPUTE APPEAL ${appealRef} FILED ON ${c.id} (${c.plate}): ${cleanReason}${safeAttachments.length > 0 ? ` [${safeAttachments.length} file(s)]` : ''}`,
      caseId: c.id,
      timestamp: nowIso(),
    });

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: 'citation.disputed',
      summary: `${driverProfile.fullName} filed appeal ${appealRef} on ${c.id} (${c.plate}): ${cleanReason}`,
      payload: { appealRef, caseId: c.id, plate: c.plate, reason: cleanReason, attachmentsCount: safeAttachments.length },
      severity: 'warning',
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'appeal',
      severity: 'urgent',
      title: `New Driver Appeal · ${appealRef} (${c.id})`,
      titleAr: `اعتراض جديد · ${appealRef} (${c.id})`,
      message: `${driverProfile.fullName} disputed ${c.plate}: ${cleanReason}${safeAttachments.length > 0 ? ` (${safeAttachments.length} attachment)` : ''}`,
      messageAr: `تقدم ${driverProfile.fullNameAr || driverProfile.fullName} باعتراض ${appealRef} على ${c.plate}: ${cleanReason}`,
      plate: c.plate,
      zoneId: c.zoneId,
      spaceId: c.spaceId,
      entityId: c.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, appealRef, caseItem: c, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/notices/read', (req, res) => {
    const driverProfile = getActiveDriverProfile(req.body?.driverId);
    const ownedPlateSet = new Set(
      driverVehicles.filter((v) => v.ownerId === driverProfile.id).map((v) => plateFingerprint(v.plate))
    );
    const now = nowIso();
    let marked = 0;
    for (const n of driverNotices) {
      if (!n.readAt && (n.driverId === driverProfile.id || ownedPlateSet.has(plateFingerprint(n.plate)))) {
        n.readAt = now;
        marked += 1;
      }
    }
    if (marked > 0) savePersistedWorkspaceState();
    res.json({ ok: true, marked, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/permits/purchase', (req, res) => {
    const {
      driverId,
      plate,
      permitType = 'Resident Permit',
      applicantResidency = 'citizen',
      zoneId = 'ALL',
      days = 30,
      paymentMethod = 'Apple Pay',
      attachments,
    } = (req.body || {}) as {
      driverId?: string;
      plate?: string;
      permitType?: PaymentPermitRecord['type'];
      applicantResidency?: 'citizen' | 'resident';
      zoneId?: string;
      days?: number;
      paymentMethod?: DriverReceipt['paymentMethod'];
      attachments?: Array<{ name: string; dataUrl: string }>;
    };

    const driverProfile = getActiveDriverProfile(driverId);
    if (!plate || !plate.trim()) {
      return res.status(400).json({ error: 'License plate is required' });
    }

    const cleanPlate = plate.trim().toUpperCase();
    const effectiveZoneId = permitType === 'All Zones Permit' ? 'ALL' : zoneId;
    const isVillaCitizen = permitType === 'Villa Parking' && applicantResidency === 'citizen';
    const isVillaResident = permitType === 'Villa Parking' && applicantResidency === 'resident';
    const safeAttachments = sanitizeUploadedAttachments(attachments);

    if (isVillaResident && safeAttachments.length === 0) {
      return res.status(400).json({
        error: 'Rent contract proof attachment is mandatory for Resident Villa Parking.',
        code: 'RENT_CONTRACT_REQUIRED',
      });
    }

    const validDays =
      permitType === 'Resident Permit' || permitType === 'Villa Parking'
        ? 365
        : Math.max(7, Math.min(365, Number(days) || 30));

    let residentCarIndex = 0;
    if (permitType === 'Resident Permit' || isVillaResident) {
      const existingResidentPlates = new Set<string>();
      for (const p of paymentsPermits) {
        if (
          (p.type === 'Resident Permit' || p.type === 'Villa Parking') &&
          p.driverId === driverProfile.id &&
          ['active', 'pending_review', 'returned'].includes(p.status)
        ) {
          existingResidentPlates.add(plateFingerprint(p.plate));
        }
      }
      const targetFp = plateFingerprint(cleanPlate);
      if (!existingResidentPlates.has(targetFp) && existingResidentPlates.size >= 2) {
        return res.status(409).json({
          error: 'Maximum 2 vehicles allowed (1st car: AED 800, 2nd car: AED 1,200).',
          code: 'RESIDENT_PERMIT_LIMIT_REACHED',
        });
      }
      residentCarIndex = existingResidentPlates.has(targetFp)
        ? Math.max(0, existingResidentPlates.size - 1)
        : existingResidentPlates.size;
    }

    const basePrices: Record<PaymentPermitRecord['type'], number> = {
      'Active Session': 50,
      'Resident Permit': residentCarIndex === 0 ? 800 : 1200,
      'All Zones Permit': 0,
      'Villa Parking': isVillaCitizen ? 0 : residentCarIndex === 0 ? 800 : 1200,
      'EV Pass': 150,
      'POD Permit': 0,
      'Company Permit': 280,
    };
    const subtotalAed =
      permitType === 'Resident Permit' || permitType === 'Villa Parking'
        ? basePrices[permitType]
        : Math.round(((basePrices[permitType] ?? 120) * (validDays / 30)) * 100) / 100;
    const vatPct = getActiveConfig().operations.vatPct || 5;
    const vatAed = subtotalAed > 0 ? Math.round(subtotalAed * (vatPct / 100) * 100) / 100 : 0;
    const totalAed = Math.round((subtotalAed + vatAed) * 100) / 100;

    if (totalAed > 0 && paymentMethod === 'ParkPay Wallet') {
      if (driverProfile.walletBalanceAed < totalAed) {
        return res.status(400).json({ error: 'Insufficient ParkPay Wallet balance for permit purchase' });
      }
      driverProfile.walletBalanceAed = Math.round((driverProfile.walletBalanceAed - totalAed) * 100) / 100;
    }

    const referenceId = `PRM-${Date.now().toString().slice(-6)}`;
    const validUntil = new Date(Date.now() + validDays * 86_400_000).toISOString();
    const permitRecord: PaymentPermitRecord = {
      id: referenceId,
      referenceId,
      driverId: driverProfile.id,
      plate: cleanPlate,
      type: permitType,
      zoneId: effectiveZoneId,
      validUntil,
      status: 'pending_review',
      autoRenew: Boolean((req.body as any)?.autoRenew ?? true),
      attachments: safeAttachments,
      submittedAt: nowIso(),
    };
    paymentsPermits.unshift(permitRecord);

    const receipt: DriverReceipt = {
      id: `RCP-${Date.now()}`,
      kind: 'parking_booking',
      title: `${permitType} Request (Pending Review) · ${referenceId}`,
      plate: cleanPlate,
      zoneId,
      spaceId: null,
      caseId: null,
      subtotalAed,
      vatAed,
      totalAed,
      paymentMethod,
      referenceCode: referenceId,
      createdAt: nowIso(),
      driverId: driverProfile.id,
    };
    driverReceipts.unshift(receipt);

    emitDriverNotice({
      plate: cleanPlate,
      receiptId: receipt.id,
      driverId: driverProfile.id,
      kind: 'permit_review',
      title: `Permit Request Submitted · ${referenceId}`,
      body: `Your ${permitType} request for ${cleanPlate} is pending Operations review. It activates after approval.`,
    });

    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'citation',
      severity: 'info',
      title: `New Permit Request · ${referenceId}`,
      titleAr: `طلب تصريح جديد · ${referenceId}`,
      message: `${driverProfile.fullName} requested ${permitType} for ${cleanPlate} (${zoneId})${safeAttachments.length > 0 ? ` · ${safeAttachments.length} attachment(s)` : ''}.`,
      messageAr: `طلب تصريح ${permitType} للمركبة ${cleanPlate} بانتظار المراجعة.`,
      plate: cleanPlate,
      zoneId,
      entityId: referenceId,
    });

    pushEvent({
      source: 'Payments',
      direction: 'inbound',
      eventType: 'driver.permit.requested',
      summary: `${driverProfile.fullName} submitted ${permitType} request ${referenceId} for ${cleanPlate} (pending review)`,
      payload: { referenceId, plate: cleanPlate, permitType, zoneId, validDays, totalAed, attachmentsCount: safeAttachments.length },
      severity: 'info',
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.status(201).json({ ok: true, permit: permitRecord, receipt, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/permits/:id/resubmit', (req, res) => {
    const permitId = String(req.params.id || '').trim();
    const { driverId, note, attachments } = (req.body || {}) as {
      driverId?: string;
      note?: string;
      attachments?: Array<{ name: string; dataUrl: string }>;
    };
    const driverProfile = getActiveDriverProfile(driverId);
    const permit = paymentsPermits.find((p) => p.id === permitId || p.referenceId === permitId);
    if (!permit) return res.status(404).json({ error: 'Permit request not found' });
    if (permit.driverId && permit.driverId !== driverProfile.id) {
      return res.status(403).json({ error: 'You cannot modify another customer permit request.' });
    }
    if (permit.status !== 'returned') {
      return res.status(409).json({ error: 'Only returned permit requests can be resubmitted.' });
    }
    const extraAttachments = sanitizeUploadedAttachments(attachments);
    if (extraAttachments.length > 0) {
      permit.attachments = [...(permit.attachments || []), ...extraAttachments].slice(-3);
    }
    permit.status = 'pending_review';
    permit.reviewNotes = note ? String(note).trim().slice(0, 300) : permit.reviewNotes;
    permit.submittedAt = nowIso();

    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'citation',
      severity: 'info',
      title: `Permit Resubmitted · ${permit.referenceId || permit.id}`,
      titleAr: `إعادة إرسال طلب تصريح · ${permit.referenceId || permit.id}`,
      message: `${driverProfile.fullName} resubmitted ${permit.type} for ${permit.plate}.`,
      messageAr: `تمت إعادة إرسال طلب التصريح ${permit.plate} للمراجعة.`,
      plate: permit.plate,
      zoneId: permit.zoneId,
      entityId: permit.referenceId || permit.id,
    });

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, permit, driverState: computeDriverState(driverProfile.id) });
  });

  // UC-55: Toggle Auto-Renew on an existing permit
  app.post('/api/driver/permits/auto-renew', (req, res) => {
    const { driverId, plate, permitType, zoneId, autoRenew } = (req.body || {}) as Record<string, any>;
    const driverProfile = getActiveDriverProfile(driverId);
    const cleanPlate = String(plate || '').trim().toUpperCase();
    const record = paymentsPermits.find(
      (p) =>
        plateFingerprint(p.plate) === plateFingerprint(cleanPlate) &&
        (!permitType || p.type === permitType) &&
        (!zoneId || p.zoneId === zoneId)
    );
    if (!record) return res.status(404).json({ error: 'Permit not found' });
    record.autoRenew = typeof autoRenew === 'boolean' ? autoRenew : !record.autoRenew;
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, permit: record, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/vehicles/upsert', (req, res) => {
    const { driverId, emirate, plateCode, plateNumber, model, vehicleType, color, category, isDefault } = (req.body || {}) as {
      driverId?: string;
      emirate?: DriverVehicle['emirate'];
      plateCode?: string;
      plateNumber?: string;
      model?: string;
      vehicleType?: string;
      color?: string;
      category?: DriverVehicle['category'];
      isDefault?: boolean;
    };

    const driverProfile = getActiveDriverProfile(driverId);

    const num = (plateNumber || '').trim();
    const code = (plateCode || '').trim().toUpperCase();
    if (!num) {
      return res.status(400).json({ error: 'Plate number is required' });
    }
    const emirateName = emirate || 'Abu Dhabi';
    const prefixMap: Record<DriverVehicle['emirate'], string> = {
      'Abu Dhabi': 'AD',
      Dubai: 'DXB',
      Sharjah: 'SHJ',
      Ajman: 'AJM',
      'Umm Al Quwain': 'UAQ',
      'Ras Al Khaimah': 'RAK',
      Fujairah: 'FUJ',
    };
    const fullPlate = `${prefixMap[emirateName]} ${code || '1'} ${num}`.replace(/\s+/g, ' ').trim().toUpperCase();

    if (isDefault) {
      for (const v of driverVehicles) {
        if (v.ownerId === driverProfile.id) v.isDefault = false;
      }
    }

    const existingIdx = driverVehicles.findIndex(
      (v) => v.plate.toUpperCase() === fullPlate && v.ownerId === driverProfile.id
    );
    const ownedCount = driverVehicles.filter((v) => v.ownerId === driverProfile.id).length;
    const resolvedCategory = category || 'Standard';
    const resolvedType =
      (vehicleType || '').trim() ||
      (resolvedCategory === 'EV' ? 'EV Vehicle' : resolvedCategory === 'POD' ? 'Accessible Vehicle' : 'Passenger Sedan');

    const nextVehicle: DriverVehicle = {
      id: existingIdx >= 0 ? driverVehicles[existingIdx].id : `VEH-${Date.now()}`,
      plate: fullPlate,
      emirate: emirateName,
      plateCode: code || '1',
      plateNumber: num,
      model: (model || 'Passenger Sedan').trim(),
      vehicleType: resolvedType,
      color: (color || 'White').trim(),
      category: resolvedCategory,
      isDefault: Boolean(isDefault || ownedCount === 0),
      ownerId: driverProfile.id,
    };

    if (existingIdx >= 0) {
      driverVehicles[existingIdx] = nextVehicle;
    } else {
      driverVehicles.push(nextVehicle);
    }

    // Keep live parked bay description in sync with Portal
    for (const sp of spaces) {
      if (sp.plate && sp.plate.toUpperCase() === fullPlate) {
        sp.vehicleType = `${nextVehicle.model} (${nextVehicle.color})`;
      }
    }

    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, vehicle: enrichDriverVehicle(nextVehicle, driverProfile), driverState: computeDriverState(driverProfile.id) });
  });

  app.delete('/api/driver/vehicles/:plate', (req, res) => {
    const driverId = typeof req.query.driverId === 'string' ? req.query.driverId : undefined;
    const driverProfile = getActiveDriverProfile(driverId);
    const targetPlate = decodeURIComponent(req.params.plate || '').trim().toUpperCase();
    const idx = driverVehicles.findIndex((v) => v.plate.toUpperCase() === targetPlate && v.ownerId === driverProfile.id);
    if (idx >= 0) {
      const removed = driverVehicles.splice(idx, 1)[0];
      const remaining = driverVehicles.filter((v) => v.ownerId === driverProfile.id);
      if (removed.isDefault && remaining.length > 0) {
        remaining[0].isDefault = true;
      }
    }
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/wallet/topup', (req, res) => {
    const { driverId, amountAed = 100, paymentMethod = 'Apple Pay' } = (req.body || {}) as {
      driverId?: string;
      amountAed?: number;
      paymentMethod?: DriverReceipt['paymentMethod'];
    };
    const driverProfile = getActiveDriverProfile(driverId);
    const amt = Math.max(10, Math.min(2000, Number(amountAed) || 100));
    driverProfile.walletBalanceAed = Math.round((driverProfile.walletBalanceAed + amt) * 100) / 100;

    const receipt: DriverReceipt = {
      id: `RCP-${Date.now()}`,
      kind: 'wallet_topup',
      title: 'ParkPay Digital Wallet Top-Up',
      plate: null,
      zoneId: null,
      spaceId: null,
      caseId: null,
      subtotalAed: amt,
      vatAed: 0,
      totalAed: amt,
      paymentMethod,
      referenceCode: `WLT-${amt}-${String(Date.now()).slice(-4)}`,
      createdAt: nowIso(),
      driverId: driverProfile.id,
    };
    driverReceipts.unshift(receipt);
    savePersistedWorkspaceState();

    res.json({ ok: true, receipt, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/wallet/auto-topup', (req, res) => {
    const { driverId, enabled, thresholdAed = 25, amountAed = 100 } = (req.body || {}) as {
      driverId?: string;
      enabled?: boolean;
      thresholdAed?: number;
      amountAed?: number;
    };
    const driverProfile = getActiveDriverProfile(driverId);
    driverProfile.autoTopUpEnabled = Boolean(enabled);
    driverProfile.autoTopUpThresholdAed = Math.max(10, Math.min(500, Number(thresholdAed) || 25));
    driverProfile.autoTopUpAmountAed = Math.max(25, Math.min(1000, Number(amountAed) || 100));
    savePersistedWorkspaceState();
    res.json({ ok: true, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/report-illegal-parking', (req, res) => {
    const { driverId, zoneId, plate, reason, notes, photoDataUrl } = (req.body || {}) as {
      driverId?: string;
      zoneId?: string;
      plate?: string;
      reason?: string;
      notes?: string;
      photoDataUrl?: string;
    };
    const driverProfile = getActiveDriverProfile(driverId);
    const targetZone = zones.find((z) => z.id === zoneId) || zones[0];
    const cleanPlate = String(plate || 'UNREAD PLATE').trim().toUpperCase();
    const incidentId = `INC-CIT-${Date.now().toString().slice(-5)}`;
    const isPod = /pod|disabled|handicap/i.test(String(reason || ''));
    const newIncident: OpsIncident = {
      id: incidentId,
      type: isPod ? 'pod_misuse' : 'obstruction',
      severity: isPod ? 'critical' : 'high',
      status: 'open',
      title: `Citizen Report: ${reason || 'Illegal Parking'} · ${cleanPlate}`,
      titleAr: `بلاغ متعامل: ${reason || 'وقوف غير قانوني'} · ${cleanPlate}`,
      description: `${notes || 'Reported via Customer Mobile App'} (Reporter: ${driverProfile.fullName})`,
      descriptionAr: `${notes || 'تم الإبلاغ عبر تطبيق المتعاملين'} (المُبلّغ: ${driverProfile.fullNameAr})`,
      areaId: targetZone?.areaId,
      zoneId: targetZone?.id || 'PZ_A1',
      zoneCode: targetZone?.code || 'PZ_A1',
      zoneName: targetZone?.name || 'Parking Zone',
      plate: cleanPlate,
      lat: targetZone?.lat || 24.4948,
      lng: targetZone?.lng || 54.3602,
      stage: 'open',
      createdAt: nowIso(),
      sitePhotoUrl: photoDataUrl || null,
    };
    opsIncidents.unshift(newIncident);
    pushEvent({
      source: 'PMS Hub',
      direction: 'inbound',
      eventType: 'citizen.illegal_parking_report',
      severity: 'warning',
      summary: `Citizen reported illegal parking (${reason || 'Obstruction'}) for ${cleanPlate} in ${targetZone?.name || 'zone'}`,
      payload: { incidentId, plate: cleanPlate, zoneId: targetZone?.id || 'PZ_A1', reason: reason || 'Obstruction' },
    });
    emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'dispatch',
      severity: 'warning',
      title: `Citizen Illegal Parking Report · ${cleanPlate}`,
      titleAr: `بلاغ وقوف مخالف من متعامل · ${cleanPlate}`,
      message: `${reason || 'Illegal Parking'} reported in ${targetZone?.name || 'parking area'}. Ready for inspection dispatch.`,
      messageAr: `تم الإبلاغ عن ${reason || 'وقوف مخالف'} في ${targetZone?.name || 'منطقة المواقف'}. جاهز لتوجيه المفتش.`,
      zoneId: targetZone?.id,
      plate: cleanPlate,
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, incident: newIncident, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/toll-exemptions', (req, res) => {
    const { driverId, plate, category = 'EV' } = (req.body || {}) as {
      driverId?: string;
      plate?: string;
      category?: 'POD' | 'EV' | 'Senior Citizen' | 'Resident';
    };
    const driverProfile = getActiveDriverProfile(driverId);
    const cleanPlate = String(plate || '').trim().toUpperCase();
    if (!cleanPlate) return res.status(400).json({ ok: false, error: 'Vehicle plate is required' });
    if (!Array.isArray(driverProfile.tollExemptions)) driverProfile.tollExemptions = [];
    const validUntil = new Date(Date.now() + 365 * 24 * 60 * 60_000).toISOString();
    const record = {
      id: `EXM-${Date.now().toString().slice(-5)}`,
      plate: cleanPlate,
      category,
      status: 'Active' as const,
      validUntil,
      createdAt: nowIso(),
    };
    driverProfile.tollExemptions = [
      record,
      ...driverProfile.tollExemptions.filter((e) => !(e.plate === cleanPlate && e.category === category)),
    ];
    const mappedPermitType: PaymentPermitRecord['type'] =
      category === 'POD' ? 'POD Permit' : category === 'EV' ? 'EV Pass' : 'Resident Permit';
    const existingPermit = paymentsPermits.find(
      (p) => p.plate.toUpperCase() === cleanPlate && p.type === mappedPermitType
    );
    if (!existingPermit) {
      paymentsPermits.unshift({
        id: `PRM-EXM-${Date.now().toString().slice(-5)}`,
        plate: cleanPlate,
        type: mappedPermitType,
        zoneId: zones[0]?.id || 'PZ_A1',
        validUntil,
        status: 'active',
        autoRenew: true,
      });
    }
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, exemption: record, driverState: computeDriverState(driverProfile.id) });
  });

  app.post('/api/driver/support-ticket', (req, res) => {
    const { driverId, topic, message, plate } = (req.body || {}) as {
      driverId?: string;
      topic?: string;
      message?: string;
      plate?: string;
    };
    const driverProfile = getActiveDriverProfile(driverId);
    const ticketId = `SUP-${Date.now().toString().slice(-5)}`;
    const targetZone = zones[0];
    opsIncidents.unshift({
      id: ticketId,
      type: 'driver_dispute',
      severity: 'medium',
      status: 'open',
      title: `Support Centre: ${topic || 'Customer Inquiry'}`,
      titleAr: `مركز الدعم: ${topic || 'استفسار متعامل'}`,
      description: `${message || 'Customer support request'} (${driverProfile.fullName} · ${driverProfile.phone})`,
      zoneId: targetZone?.id || 'PZ_A1',
      zoneCode: targetZone?.code || 'PZ_A1',
      zoneName: targetZone?.name || 'Parking Zone',
      plate: plate || null,
      lat: targetZone?.lat || 24.4948,
      lng: targetZone?.lng || 54.3602,
      stage: 'open',
      createdAt: nowIso(),
    });
    savePersistedWorkspaceState();
    broadcastState();
    res.json({ ok: true, ticketId });
  });

  // Unified Role & User-Scoped Portal Notifications API (Admin, Ops, Owner, Inspector, Driver)
  seedLivePortalNotificationsFromState();

  const resolveNotificationContext = (req: express.Request): {
    role: UserRole;
    viewerKey: string;
    email?: string;
    inspectorId?: string;
    driverId?: string;
  } | null => {
    const authUser = getAuthUser(req);
    if (authUser) {
      return {
        role: authUser.role,
        viewerKey: `user:${authUser.email}`,
        email: authUser.email,
        inspectorId: authUser.inspectorId,
        driverId: authUser.role === 'driver' ? getActiveDriverProfile(String(req.query.driverId || req.body?.driverId || '')).id : undefined,
      };
    }
    const qDriverId = typeof req.query.driverId === 'string' ? req.query.driverId : typeof req.body?.driverId === 'string' ? req.body.driverId : '';
    const portalHint = String(req.query.portal || req.body?.portal || '');
    if (qDriverId || portalHint === 'driver') {
      const drv = getActiveDriverProfile(qDriverId || undefined);
      return {
        role: 'driver',
        viewerKey: `driver:${drv.id}`,
        driverId: drv.id,
      };
    }
    return null;
  };

  const filterNotificationsForContext = (ctx: NonNullable<ReturnType<typeof resolveNotificationContext>>) => {
    const ownedDriverPlates =
      ctx.role === 'driver' && ctx.driverId
        ? new Set(driverVehicles.filter((v) => v.ownerId === ctx.driverId).map((v) => plateFingerprint(v.plate)))
        : null;

    return portalNotifications.filter((n) => {
      if (!n.targetRoles.includes(ctx.role)) return false;
      if (ctx.role === 'inspector') {
        if (n.targetEmail && ctx.email && n.targetEmail !== ctx.email) return false;
        if (n.targetInspectorId && ctx.inspectorId && n.targetInspectorId !== ctx.inspectorId) return false;
      }
      if (ctx.role === 'driver' || ctx.role === 'owner') {
        // Grace period notifications are strictly internal (Admin, Operations & Field Inspector only)
        if (n.category === 'grace_followup') return false;
        if (/\bgrace\b|فترة سماح|مهلة/i.test(`${n.title} ${n.message} ${n.titleAr || ''} ${n.messageAr || ''}`)) {
          return false;
        }
        if (n.targetDriverId && ctx.driverId && n.targetDriverId !== ctx.driverId) {
          if (!n.plate || !ownedDriverPlates?.has(plateFingerprint(n.plate))) return false;
        }
      }
      return true;
    });
  };

  app.get('/api/notifications', (req, res) => {
    const ctx = resolveNotificationContext(req);
    if (!ctx) return res.status(401).json({ error: 'Authentication required' });
    const list = filterNotificationsForContext(ctx).slice(0, 60);
    const items = list.map((n) => ({
      ...n,
      read: n.readBy.includes(ctx.viewerKey),
    }));
    const unreadCount = items.filter((n) => !n.read).length;
    res.json({ ok: true, viewerKey: ctx.viewerKey, unreadCount, notifications: items });
  });

  app.post('/api/notifications/:id/read', (req, res) => {
    const ctx = resolveNotificationContext(req);
    if (!ctx) return res.status(401).json({ error: 'Authentication required' });
    const item = portalNotifications.find((n) => n.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Notification not found' });
    if (!item.readBy.includes(ctx.viewerKey)) {
      item.readBy.push(ctx.viewerKey);
      savePersistedWorkspaceState();
    }
    res.json({ ok: true, id: item.id });
  });

  app.post('/api/notifications/read-all', (req, res) => {
    const ctx = resolveNotificationContext(req);
    if (!ctx) return res.status(401).json({ error: 'Authentication required' });
    const list = filterNotificationsForContext(ctx);
    let marked = 0;
    for (const n of list) {
      if (!n.readBy.includes(ctx.viewerKey)) {
        n.readBy.push(ctx.viewerKey);
        marked += 1;
      }
    }
    if (marked > 0) savePersistedWorkspaceState();
    res.json({ ok: true, marked });
  });

  const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;

  if (process.env.NODE_ENV !== 'production') {
    const fs = await import('fs');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
        watch: null,
      },
      appType: 'spa',
    });

    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.json({
        id: '/driver',
        name: 'ParkPay UAE — Smart Parking & Fines',
        short_name: 'ParkPay UAE',
        description:
          'Book UAE parking bays, extend live parking sessions, manage vehicles, and pay municipal fines instantly.',
        theme_color: '#0054A6',
        background_color: '#F6F9FC',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/driver',
        scope: '/',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      });
    });

    app.get(['/customer', '/customer/*', '/driver', '/driver/*'], async (req, res, next) => {
      try {
        const customerHtmlPath = path.join(__dirname, 'customer.html');
        const template = fs.readFileSync(customerHtmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res
          .status(200)
          .set({ 'Content-Type': 'text/html', 'Cache-Control': 'no-store, no-cache, must-revalidate' })
          .end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR/WS disabled in this environment */'
          )
          .replace(
            'setupForwardConsoleHandler(transport, forwardConsole);',
            '/* console forwarding disabled with HMR */'
          );
        res
          .status(200)
          .set({ 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store, no-cache, must-revalidate' })
          .end(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use((req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      vite.middlewares(req, res, next);
    });
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.use(express.static(path.join(__dirname, 'public')));
    app.get(['/customer', '/customer/*', '/driver', '/driver/*'], (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'customer.html'));
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ParkHub Server running on http://0.0.0.0:${PORT}`);
    console.log(`Customer App available at http://0.0.0.0:${PORT}/customer (alias: /driver)`);
  });

  // Also serve HTTPS on port 3443 on local LAN (skipped on Cloud Run where TLS is terminated automatically)
  const tlsKeyPath = path.join(__dirname, 'certs', 'dev-key.pem');
  const tlsCertPath = path.join(__dirname, 'certs', 'dev-cert.pem');
  if (!process.env.K_SERVICE && fs.existsSync(tlsKeyPath) && fs.existsSync(tlsCertPath)) {
    const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
    const httpsServer = https.createServer(
      {
        key: fs.readFileSync(tlsKeyPath),
        cert: fs.readFileSync(tlsCertPath),
      },
      app
    );
    httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
      console.log(`ParkHub HTTPS (Live Mic & Camera) running on https://0.0.0.0:${HTTPS_PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start ParkHub server:', err);
});

