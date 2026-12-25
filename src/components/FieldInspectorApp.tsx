import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  ExternalLink,
  FileSearch,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Navigation,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { InspectorAssetsModal } from './InspectorAssetsModal';
import type {
  AuthSessionUser,
  FieldFollowUp,
  FieldInspectorUnit,
  IncidentOutcome,
  InspectionCase,
  InspectorDirectChatMessage,
  InspectorLibraryItem,
  InspectorSlotScanLog,
  ObservedVehicleRecord,
  OpsIncident,
  ParkingArea,
  ParkingSpace,
  ParkingZone,
  UnitScanRoundCoverage,
  ViolationRuleConfig,
} from '../types/parkingHub';
import {
  ABU_DHABI_VIOLATIONS_2017,
  getShortProcedureBadge,
} from '../data/abuDhabiViolations2017';
import { authFetch } from '../utils/authClient';
import { compressImageFileToDataUrl, stampEvidencePhoto } from '../utils/stampEvidencePhoto';
import { SaaedLogo } from './BrandLogos';
import { LanguageDropdown } from './LanguageDropdown';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { UaeLicensePlate, parseUaePlate } from './UaePlateAndDossier';
import { InteractiveUaePlateInput } from './InteractiveUaePlateInput';
import {
  InspectorInquiryResultModal,
  InspectorVehiclesArchiveView,
  type CustomerPaidSessionItem,
  type InspectedVehicleRecord,
  type VehicleArchiveAction,
} from './InspectorVehicleArchive';
import { VehicleCameraModal } from './VehicleCameraModal';
import { YandexGeoNetworkMap } from './ZoneMapPicker';
import {
  InspectorOrganizedSlotsGrid,
  InspectorRoundCoverageStrip,
  InspectorSideDrawer,
  InspectorSlotDetailPopup,
  formatShiftTimer,
  haversineDistanceMeters,
  type GeofenceCheckState,
} from './FieldInspectorExtras';
import {
  Icon3DCameraLens,
  Icon3DClockGrace,
  Icon3DFineTicket,
  Icon3DInspectorFace,
  Icon3DParkingPin,
  Icon3DShieldCheck,
  Icon3DTasksBoard,
  Icon3DVehicleCar,
} from './Rich3DIcons';
import {
  PlatePhotoScanner,
  UAE_EMIRATE_OPTIONS,
  formatStructuredUaePlate,
  normalizeEmirateShortCode,
  type EmirateShortCode,
  type PlateScanResult,
} from './PlatePhotoScanner';
import { PortalNotificationsBell, type ClientPortalNotification } from './PortalNotificationsBell';
import { CaseHistoryAndChatPanel } from './CaseHistoryAndChatPanel';

function normalizePlateKey(plate: string): string {
  return plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function formatGraceCountdown(dueAtIso: string, nowMs: number) {
  const remainingSec = Math.max(0, Math.ceil((new Date(dueAtIso).getTime() - nowMs) / 1000));
  const mm = Math.floor(remainingSec / 60);
  const ss = remainingSec % 60;
  const label = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  const pctRemaining = Math.max(0, Math.min(100, (remainingSec / 300) * 100));
  return { label, remainingSec, pctRemaining };
}

interface FieldInspectorAppProps {
  user: AuthSessionUser;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onSignOut: () => void;
}

type FieldTab = 'check' | 'vehicles' | 'grace' | 'tasks' | 'history';

const VEHICLE_ARCHIVE_STORAGE_KEY = 'saaed_inspector_vehicle_archive_v1';

function loadStoredVehicleArchive(): InspectedVehicleRecord[] {
  try {
    const raw = window.localStorage.getItem(VEHICLE_ARCHIVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  const safeLat = Number.isFinite(lat) ? lat.toFixed(6) : '24.492600';
  const safeLng = Number.isFinite(lng) ? lng.toFixed(6) : '54.371400';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${safeLat},${safeLng}`)}`;
}

const STAGE_ORDER: Array<'dispatched' | 'accepted' | 'en_route' | 'arrived'> = [
  'dispatched',
  'accepted',
  'en_route',
  'arrived',
];

interface LiveFieldZone {
  id: string;
  code: string;
  name: string;
  nameAr?: string;
  areaName?: string;
  tariffPeakAed?: number;
  gracePeriodMinutes?: number;
}

interface LiveFieldSpace {
  id: string;
  code: string;
  rmsSlotId?: string;
  zoneId: string;
  type: 'Standard' | 'POD' | 'EV' | 'Restricted';
  status: 'free' | 'occupied' | 'violation' | 'awaiting_review';
  plate: string | null;
  paymentStatus: string;
  sourceId: string;
  confidence: number;
  lastScanAt: string;
}

interface LiveFinesConfig {
  nonPaymentAed: number;
  overstayAed: number;
  podMisuseAed: number;
  evNonChargingAed: number;
  restrictedZoneAed: number;
}

export function FieldInspectorApp({ user, lang, onChangeLang, onSignOut }: FieldInspectorAppProps) {
  const isRtl = isRtlLanguage(lang);
  const [tab, setTab] = useState<FieldTab>('check');
  const [inspector, setInspector] = useState<FieldInspectorUnit | null>(null);
  const [myTasks, setMyTasks] = useState<OpsIncident[]>([]);
  const [myHistory, setMyHistory] = useState<OpsIncident[]>([]);
  const [parkingAreas, setParkingAreas] = useState<ParkingArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('PA-04');
  const [showAreaMap, setShowAreaMap] = useState<boolean>(true);
  const [zones, setZones] = useState<ParkingZone[]>([]);
  const [spaces, setSpaces] = useState<ParkingSpace[]>([]);
  const [followUps, setFollowUps] = useState<FieldFollowUp[]>([]);
  const [returnedCases, setReturnedCases] = useState<InspectionCase[]>([]);
  const [areaCases, setAreaCases] = useState<InspectionCase[]>([]);
  const [observedVehicles, setObservedVehicles] = useState<ObservedVehicleRecord[]>([]);
  const [customerPaidSessions, setCustomerPaidSessions] = useState<CustomerPaidSessionItem[]>([]);
  const [inspectorNotifications, setInspectorNotifications] = useState<ClientPortalNotification[]>([]);
  const [resubmitNotes, setResubmitNotes] = useState<Record<string, string>>({});
  const [resubmitPhotos, setResubmitPhotos] = useState<Record<string, string>>({});
  const [recentCitations, setRecentCitations] = useState<InspectionCase[]>([]);
  const [finesConfig, setFinesConfig] = useState<LiveFinesConfig>({
    nonPaymentAed: 150,
    overstayAed: 100,
    podMisuseAed: 1000,
    evNonChargingAed: 500,
    restrictedZoneAed: 200,
  });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Animated Left-Side Drawer (Profile, My Library, Ops Room Chat, Support Chat)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState<'profile' | 'library' | 'ops_chat' | 'support_chat'>('profile');
  const [scanPopupOpen, setScanPopupOpen] = useState(false);
  const [assetsModalOpen, setAssetsModalOpen] = useState(false);
  const [scanTaskMode, setScanTaskMode] = useState<'inquiry' | 'direct_violation'>('inquiry');
  const [scanLogPage, setScanLogPage] = useState(0);
  const [approvedModifiedPlateKey, setApprovedModifiedPlateKey] = useState<string>('');
  const [areaViewMode, setAreaViewMode] = useState<'map' | 'slots'>('map');
  const [locatedSpaceId, setLocatedSpaceId] = useState<string | null>(null);
  const [slotPopupSpace, setSlotPopupSpace] = useState<ParkingSpace | null>(null);
  const [libraryItems, setLibraryItems] = useState<InspectorLibraryItem[]>([]);
  const [opsChatMessages, setOpsChatMessages] = useState<InspectorDirectChatMessage[]>([]);
  const [supportChatMessages, setSupportChatMessages] = useState<InspectorDirectChatMessage[]>([]);
  const [roundCoverage, setRoundCoverage] = useState<UnitScanRoundCoverage[]>([]);
  const [slotScanLogs, setSlotScanLogs] = useState<InspectorSlotScanLog[]>([]);

  // Live On-Duty Shift Timer (counts from login until Off Duty)
  const [shiftStartMs, setShiftStartMs] = useState<number>(() => {
    const key = `saaed_shift_start_${user.email}`;
    const existing = window.localStorage.getItem(key);
    if (existing && Number.isFinite(Number(existing))) return Number(existing);
    const now = Date.now();
    window.localStorage.setItem(key, String(now));
    return now;
  });
  const [shiftElapsedSec, setShiftElapsedSec] = useState<number>(0);

  // GPS Geofence State (10m radius around assigned parking area; Moscow Pilot exempted)
  const [userGpsCoords, setUserGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'checking' | 'located' | 'denied' | 'exempt'>('checking');

  // Close-task modal state
  const [closingTask, setClosingTask] = useState<OpsIncident | null>(null);
  const [closeOutcome, setCloseOutcome] = useState<IncidentOutcome>('resolved');
  const [closeNote, setCloseNote] = useState('');
  const [closePhoto, setClosePhoto] = useState<string>('');
  const [closePhotos, setClosePhotos] = useState<string[]>([]);

  // Structured UAE plate check & ANPR scan state (starts clean — zero dummy plate data)
  const [plateEmirate, setPlateEmirate] = useState<EmirateShortCode>(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem('saaed_inspector_draft_v1') || '{}');
      return saved.plateEmirate || 'AD';
    } catch {
      return 'AD';
    }
  });
  const [plateCode, setPlateCode] = useState<string>('');
  const [plateNumber, setPlateNumber] = useState<string>('');
  const [plateCategory, setPlateCategory] = useState('Private');
  const [checkZoneId, setCheckZoneId] = useState<string>(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem('saaed_inspector_draft_v1') || '{}');
      return typeof saved.checkZoneId === 'string' ? saved.checkZoneId : '';
    } catch {
      return '';
    }
  });
  const [checkSpaceId, setCheckSpaceId] = useState<string>(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem('saaed_inspector_draft_v1') || '{}');
      return typeof saved.checkSpaceId === 'string' ? saved.checkSpaceId : '';
    } catch {
      return '';
    }
  });
  const [checkSpaceType, setCheckSpaceType] = useState<'Standard' | 'POD' | 'EV' | 'Restricted'>('Standard');
  const [scanDetails, setScanDetails] = useState<PlateScanResult | null>(null);
  const [checkResult, setCheckResult] = useState<any | null>(null);
  const [fineType, setFineType] = useState('Non-payment');
  const [violationCatalog, setViolationCatalog] = useState<ViolationRuleConfig[]>(ABU_DHABI_VIOLATIONS_2017);
  const [selectedRuleCode, setSelectedRuleCode] = useState<string>('AD-01');
  const [holderRequestConfirmed, setHolderRequestConfirmed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/hub/violations/catalog')
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.catalog) && d.catalog.length > 0) {
          setViolationCatalog(d.catalog);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const enabledRules = useMemo(
    () => violationCatalog.filter((r) => r.enabled),
    [violationCatalog]
  );
  const activeSelectedRule = useMemo(
    () => enabledRules.find((r) => r.code === selectedRuleCode),
    [enabledRules, selectedRuleCode]
  );
  const [rawFinePhoto, setRawFinePhoto] = useState<string>('');
  const [finePhotoCapturedAt, setFinePhotoCapturedAt] = useState<string>('');
  const [finePhoto, setFinePhoto] = useState<string>('');
  const [extractingPlateFromPhoto, setExtractingPlateFromPhoto] = useState<boolean>(false);
  const [vehicleCamOpen, setVehicleCamOpen] = useState<boolean>(false);
  const vehicleCamOpenRef = React.useRef<boolean>(false);
  const lastServerAssignedZoneRef = React.useRef<string | null>(null);
  vehicleCamOpenRef.current = vehicleCamOpen;
  const nativeCameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const clearObsCamModeRef = React.useRef<boolean>(false);

  const openDeviceCamera = useCallback((forClearObs = false) => {
    setClearObsCamMode(forClearObs);
    clearObsCamModeRef.current = forClearObs;
    const isMobileOrTablet =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
        (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1));
    if (isMobileOrTablet && nativeCameraInputRef.current) {
      vehicleCamOpenRef.current = true;
      nativeCameraInputRef.current.value = '';
      nativeCameraInputRef.current.click();
      const releaseGuard = () => {
        window.setTimeout(() => {
          if (!vehicleCamOpen) vehicleCamOpenRef.current = false;
        }, 600);
        window.removeEventListener('focus', releaseGuard);
      };
      window.addEventListener('focus', releaseGuard, { once: true });
      return;
    }
    setVehicleCamOpen(true);
  }, [vehicleCamOpen]);
  const [reinspectFollowUpId, setReinspectFollowUpId] = useState<string | null>(null);
  const [reinspectPresence, setReinspectPresence] = useState<'' | 'present' | 'left'>('');
  const [fineNote, setFineNote] = useState('');
  const [proposePanelOpen, setProposePanelOpen] = useState(false);
  const [violationMenuOpen, setViolationMenuOpen] = useState(false);
  const [lastVerifiedKey, setLastVerifiedKey] = useState<string>('');
  const [checkedCaseId, setCheckedCaseId] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [vehicleArchive, setVehicleArchive] = useState<InspectedVehicleRecord[]>(() =>
    typeof window !== 'undefined' ? loadStoredVehicleArchive() : []
  );
  const [inquiryModalOpen, setInquiryModalOpen] = useState<boolean>(false);
  const [archiveSearchPrefill, setArchiveSearchPrefill] = useState<string>('');
  const [scannerResetKey, setScannerResetKey] = useState<number>(0);
  const [logFilter, setLogFilter] = useState<'all' | 'approved' | 'rejected' | 'pending' | 'tasks' | 'scans'>('all');
  const [logViolationTypeFilter, setLogViolationTypeFilter] = useState<'ALL' | InspectionCase['violationType']>('ALL');
  const [selectedLogCase, setSelectedLogCase] = useState<InspectionCase | null>(null);
  const [incomingTaskPopup, setIncomingTaskPopup] = useState<OpsIncident | null>(null);
  const [taskChoiceTarget, setTaskChoiceTarget] = useState<OpsIncident | null>(null);
  const [patrolWizardTask, setPatrolWizardTask] = useState<OpsIncident | null>(null);
  const [patrolWizardIdx, setPatrolWizardIdx] = useState<number>(0);
  const [patrolScannedByTask, setPatrolScannedByTask] = useState<
    Record<string, Record<string, { status: 'empty' | 'occupied'; at: string }>>
  >(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('saaed_patrol_scanned_v1') : null;
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      const out: Record<string, Record<string, { status: 'empty' | 'occupied'; at: string }>> = {};
      for (const [tid, val] of Object.entries(parsed || {})) {
        if (Array.isArray(val)) {
          out[tid] = Object.fromEntries(val.map((c) => [String(c), { status: 'empty' as const, at: new Date().toISOString() }]));
        } else if (val && typeof val === 'object') {
          out[tid] = val as Record<string, { status: 'empty' | 'occupied'; at: string }>;
        }
      }
      return out;
    } catch {
      return {};
    }
  });
  const [wizardIsEmpty, setWizardIsEmpty] = useState<boolean>(true);
  const [wizardStatusPickerOpen, setWizardStatusPickerOpen] = useState<boolean>(false);
  const markPatrolSlotScanned = useCallback((taskId: string, slotCode: string, status: 'empty' | 'occupied') => {
    setPatrolScannedByTask((prev) => {
      const taskMap = prev[taskId] || {};
      const next = {
        ...prev,
        [taskId]: { ...taskMap, [slotCode]: { status, at: new Date().toISOString() } },
      };
      try {
        window.localStorage.setItem('saaed_patrol_scanned_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  const seenDispatchedTaskIdsRef = React.useRef<Set<string>>(new Set());

  // Unified "Clear Observation" modal state (Grace Period & Active Observations)
  const CLEAR_OBSERVATION_REASONS = useMemo(
    () => [
      {
        code: 'vehicle_departed',
        vehiclePresent: false,
        en: 'Vehicle Departed / Bay Vacated',
        ar: 'غادرت المركبة — الموقف شاغر',
      },
      {
        code: 'valid_payment_verified',
        vehiclePresent: true,
        en: 'Valid Payment / Active Ticket Verified',
        ar: 'تم التحقق من وجود تذكرة دفع سارية',
      },
      {
        code: 'authorized_exemption',
        vehiclePresent: true,
        en: 'Authorized Permit / Exemption (POD, Gov, Emergency)',
        ar: 'تصريح أو إعفاء معتمد (أصحاب الهمم / حكومي / طوارئ)',
      },
      {
        code: 'plate_misread_compliant',
        vehiclePresent: true,
        en: 'ANPR / Plate Misread — Verified Compliant',
        ar: 'خطأ في قراءة اللوحة — المركبة ملتزمة',
      },
      {
        code: 'operational_clearance',
        vehiclePresent: true,
        en: 'Operational / Supervisor Clearance',
        ar: 'توجيه تشغيلي / اعتماد المشرف',
      },
      {
        code: 'other_business_reason',
        vehiclePresent: true,
        en: 'Other Operational Reason (Specify in Comment)',
        ar: 'سبب تشغيلي آخر (يُذكر في الملاحظة)',
      },
    ],
    []
  );
  const [clearObsTarget, setClearObsTarget] = useState<FieldFollowUp | null>(null);
  const [clearObsReason, setClearObsReason] = useState<string>('vehicle_departed');
  const [clearObsComment, setClearObsComment] = useState<string>('');
  const [clearObsPhoto, setClearObsPhoto] = useState<string>('');
  const [clearObsCamMode, setClearObsCamMode] = useState<boolean>(false);

  const openClearObservationModal = useCallback(
    (target: FieldFollowUp | string) => {
      const resolved =
        typeof target === 'string' ? followUps.find((f) => f.id === target) || null : target;
      if (!resolved) return;
      setClearObsTarget(resolved);
      setClearObsReason('vehicle_departed');
      setClearObsComment('');
      setClearObsPhoto('');
      setClearObsCamMode(false);
    },
    [followUps]
  );

  const clearCapturedPhoto = useCallback(() => {
    setRawFinePhoto('');
    setFinePhoto('');
    setFinePhotoCapturedAt('');
    setScanDetails(null);
    try {
      window.sessionStorage.removeItem('saaed_inspector_draft_photo_v1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveVehicleArchiveRecord = useCallback(
    (entry: Omit<InspectedVehicleRecord, 'id' | 'inspectedAt'> & { id?: string; inspectedAt?: string }) => {
      const nextRec: InspectedVehicleRecord = {
        ...entry,
        id: entry.id || `VEH-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        inspectedAt: entry.inspectedAt || new Date().toISOString(),
      };
      setVehicleArchive((prev) => {
        const key = normalizePlateKey(nextRec.plate);
        // Merge into the most recent record for the same plate/slot if within 2 minutes (e.g. inquiry -> grace -> violation)
        const recentIdx = prev.findIndex(
          (r) =>
            normalizePlateKey(r.plate) === key &&
            r.spaceId === nextRec.spaceId &&
            Date.now() - new Date(r.inspectedAt).getTime() < 120_000
        );
        let updated: InspectedVehicleRecord[];
        if (recentIdx >= 0) {
          const existing = prev[recentIdx];
          const merged: InspectedVehicleRecord = {
            ...existing,
            ...nextRec,
            id: existing.id,
            photoUrl: nextRec.photoUrl || existing.photoUrl,
            reinspectPhotoUrl: nextRec.reinspectPhotoUrl || existing.reinspectPhotoUrl,
            vehicleMakeModel: nextRec.vehicleMakeModel || existing.vehicleMakeModel,
            vehicleColor: nextRec.vehicleColor || existing.vehicleColor,
          };
          updated = [merged, ...prev.filter((_, i) => i !== recentIdx)];
        } else {
          updated = [nextRec, ...prev].slice(0, 80);
        }
        try {
          window.localStorage.setItem(VEHICLE_ARCHIVE_STORAGE_KEY, JSON.stringify(updated.slice(0, 40)));
        } catch {
          // If localStorage quota is tight with large photos, persist compact subset
          try {
            window.localStorage.setItem(VEHICLE_ARCHIVE_STORAGE_KEY, JSON.stringify(updated.slice(0, 12)));
          } catch {
            // ignore storage quota errors
          }
        }
        return updated;
      });
    },
    []
  );

  const resetForNextVehicle = useCallback(() => {
    setInquiryModalOpen(false);
    setPlateCode('');
    setPlateNumber('');
    setScanDetails(null);
    setCheckResult(null);
    setRawFinePhoto('');
    setFinePhotoCapturedAt('');
    setFinePhoto('');
    setFineNote('');
    setLastVerifiedKey('');
    setCheckedCaseId('');
    setProposePanelOpen(false);
    setViolationMenuOpen(false);
    setReinspectFollowUpId(null);
    setReinspectPresence('');
    setApprovedModifiedPlateKey('');
    setScannerResetKey((k) => k + 1);
    try {
      window.sessionStorage.removeItem('saaed_inspector_draft_photo_v1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const formattedCheckPlate = useMemo(
    () => (plateNumber.trim() ? formatStructuredUaePlate(plateEmirate, plateCode, plateNumber) : ''),
    [plateEmirate, plateCode, plateNumber]
  );

  const zonesInSelectedArea = useMemo(() => {
    if (!selectedAreaId || selectedAreaId === 'ALL' || parkingAreas.length === 0) return zones;
    const filtered = zones.filter((z) => z.areaId === selectedAreaId);
    return filtered.length > 0 ? filtered : zones;
  }, [zones, selectedAreaId, parkingAreas.length]);

  const spacesInSelectedArea = useMemo(() => {
    const zIds = new Set(zonesInSelectedArea.map((z) => z.id));
    return spaces.filter((s) => zIds.has(s.zoneId));
  }, [spaces, zonesInSelectedArea]);

  const spacesInSelectedZone = useMemo(
    () => spacesInSelectedArea.filter((s) => !checkZoneId || s.zoneId === checkZoneId),
    [spacesInSelectedArea, checkZoneId]
  );

  const activeFollowUpForCheckedPlate = useMemo(() => {
    const targetPlate = checkResult?.plate || formattedCheckPlate;
    if (!targetPlate) return null;
    const key = normalizePlateKey(targetPlate);
    return (
      followUps.find(
        (fu) =>
          (fu.status === 'open' || fu.status === 'expired') &&
          normalizePlateKey(fu.plate) === key &&
          (!checkZoneId || fu.zoneId === checkZoneId)
      ) || null
    );
  }, [followUps, checkResult, formattedCheckPlate, checkZoneId]);

  const activeReinspectFollowUp = useMemo(
    () => (reinspectFollowUpId ? followUps.find((f) => f.id === reinspectFollowUpId) || null : null),
    [reinspectFollowUpId, followUps]
  );

  const effectiveCurrentZoneId = checkZoneId || zones[0]?.id || '';
  const currentCheckKey = `${normalizePlateKey(formattedCheckPlate)}|${effectiveCurrentZoneId}|${checkSpaceId}|${checkSpaceType}`;
  const isAlreadyVerified = Boolean(checkResult && lastVerifiedKey && lastVerifiedKey === currentCheckKey);

  useEffect(() => {
    if (checkResult?.compliant) {
      setProposePanelOpen(false);
    }
  }, [checkResult]);

  useEffect(() => {
    if (followUps.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [followUps.length]);

  const showToast = useCallback((tone: 'ok' | 'err', text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const loadFieldState = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (selectedAreaId && selectedAreaId !== 'ALL') qs.set('areaId', selectedAreaId);
      if (checkZoneId) qs.set('zoneId', checkZoneId);
      const fieldStateUrl = qs.toString() ? `/api/field/state?${qs.toString()}` : '/api/field/state';
      const [res, notifRes] = await Promise.all([
        authFetch(fieldStateUrl),
        authFetch('/api/notifications').catch(() => null),
      ]);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (notifRes && notifRes.ok) {
        try {
          const notifData = await notifRes.json();
          if (Array.isArray(notifData?.notifications)) {
            setInspectorNotifications(notifData.notifications);
          }
        } catch {
          // ignore notification JSON errors
        }
      }
      setInspector(data.inspector || null);
      const nextMyTasks: OpsIncident[] = Array.isArray(data.myTasks) ? data.myTasks : [];
      setMyTasks(nextMyTasks);
      // Trigger live Incoming Task Popup Alert for any newly dispatched (unaccepted) task
      const freshDispatched = nextMyTasks.find(
        (t) =>
          t.stage === 'dispatched' &&
          t.status !== 'closed' &&
          !seenDispatchedTaskIdsRef.current.has(t.id)
      );
      if (freshDispatched) {
        seenDispatchedTaskIdsRef.current.add(freshDispatched.id);
        // Never stack incoming task popup on top of an active inspection/scan/fine modal
        if (!inquiryModalOpen && !scanPopupOpen && !proposePanelOpen && !closingTask) {
          setIncomingTaskPopup(freshDispatched);
        }
      }
      setMyHistory(Array.isArray(data.myHistory) ? data.myHistory : []);
      const nextAreas: ParkingArea[] = Array.isArray(data.parkingAreas) ? data.parkingAreas : [];
      const nextZones: ParkingZone[] = Array.isArray(data.zones) ? data.zones : [];
      const nextSpaces: ParkingSpace[] = Array.isArray(data.spaces) ? data.spaces : [];
      setParkingAreas(nextAreas);
      setZones(nextZones);
      setSpaces(nextSpaces);
      const nextFollowUps: FieldFollowUp[] = Array.isArray(data.followUps) ? data.followUps : [];
      const nextPaidSessions = Array.isArray(data.customerPaidSessions) ? data.customerPaidSessions : [];
      setFollowUps(nextFollowUps);
      setReturnedCases(Array.isArray(data.returnedCases) ? data.returnedCases : []);
      setRecentCitations(Array.isArray(data.recentCitations) ? data.recentCitations : []);
      setAreaCases(Array.isArray(data.areaCases) ? data.areaCases : []);
      setObservedVehicles(Array.isArray(data.observedVehicles) ? data.observedVehicles : []);
      setCustomerPaidSessions(nextPaidSessions);
      if (data.finesConfig) {
        setFinesConfig(data.finesConfig);
      }
      const serverAssignedZoneId: string | undefined = data.inspector?.zoneId || undefined;
      const serverAssignedZoneObj = serverAssignedZoneId
        ? nextZones.find((z) => z.id === serverAssignedZoneId || z.code === serverAssignedZoneId)
        : undefined;
      const serverAssignedAreaId: string | undefined =
        data.inspector?.areaId || serverAssignedZoneObj?.areaId || undefined;
      const assignmentChanged = Boolean(
        serverAssignedZoneId && serverAssignedZoneId !== lastServerAssignedZoneRef.current
      );
      if (assignmentChanged) {
        lastServerAssignedZoneRef.current = serverAssignedZoneId!;
      }

      setSelectedAreaId((prev) => {
        if (assignmentChanged && serverAssignedAreaId && nextAreas.some((a) => a.id === serverAssignedAreaId)) {
          return serverAssignedAreaId;
        }
        if (prev === 'ALL') return 'ALL';
        if (prev && nextAreas.some((a) => a.id === prev)) return prev;
        if (serverAssignedAreaId && nextAreas.some((a) => a.id === serverAssignedAreaId)) {
          return serverAssignedAreaId;
        }
        const pilot = nextAreas.find((a) => a.id === 'PA-04' || /pilot/i.test(a.name));
        return pilot?.id || nextAreas[0]?.id || 'ALL';
      });
      setCheckZoneId((prev) => {
        if (assignmentChanged && serverAssignedZoneObj) {
          return serverAssignedZoneObj.id;
        }
        if (prev && nextZones.some((z) => z.id === prev)) return prev;
        if (serverAssignedZoneObj) return serverAssignedZoneObj.id;
        const preferred =
          nextZones.find((z) => nextSpaces.some((s) => s.zoneId === z.id && s.status !== 'free')) ||
          nextZones[0];
        return preferred?.id || '';
      });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load field tasks');
    }
  }, [showToast]);

  // Reactively dismiss open grace period popup the moment a customer pays for that plate
  useEffect(() => {
    if (!inquiryModalOpen || !checkResult || checkResult.compliant || checkResult.zeroGrace) return;
    const activePlate = checkResult.plate || formattedCheckPlate;
    const activeKey = normalizePlateKey(activePlate);
    if (!activeKey) return;
    const isNowPaid = customerPaidSessions.some(
      (s: any) =>
        normalizePlateKey(s.plate) === activeKey &&
        (!checkZoneId || !s.zoneId || s.zoneId === checkZoneId)
    );
    if (isNowPaid) {
      setInquiryModalOpen(false);
      setReinspectFollowUpId(null);
      setCheckResult(null);
      showToast(
        'ok',
        pickLang(lang, {
          en: `Customer paid for ${activePlate} — Grace period popup closed automatically.`,
          ar: `قام العميل بالدفع للمركبة ${activePlate} — تم إغلاق نافذة مهلة السماح تلقائياً.`,
        })
      );
    }
  }, [inquiryModalOpen, checkResult, formattedCheckPlate, checkZoneId, customerPaidSessions, lang, showToast]);

  // Automatically burn official evidence stamp (Parking ID, Slot ID, Inspector ID, Plate, Date & Time) onto vehicle photo
  useEffect(() => {
    if (!rawFinePhoto) {
      setFinePhoto('');
      return;
    }
    let cancelled = false;
    const origAnpr = scanDetails?.detected ? scanDetails.formattedPlate || '' : '';
    const wasModified =
      Boolean(origAnpr) &&
      Boolean(formattedCheckPlate) &&
      normalizePlateKey(origAnpr) !== normalizePlateKey(formattedCheckPlate);
    void stampEvidencePhoto(rawFinePhoto, {
      areaId: selectedAreaId,
      zoneId: checkZoneId,
      slotId: checkSpaceId,
      inspectorId: inspector?.id || user.inspectorId || user.id,
      plate: formattedCheckPlate,
      originalPlate: wasModified ? origAnpr : undefined,
      modifiedBy: wasModified ? `${user.fullName} (${inspector?.id || user.inspectorId || 'INS'})` : undefined,
      timestampIso: finePhotoCapturedAt || new Date().toISOString(),
    }).then((stamped) => {
      if (!cancelled) setFinePhoto(stamped);
    });
    return () => {
      cancelled = true;
    };
  }, [
    rawFinePhoto,
    finePhotoCapturedAt,
    selectedAreaId,
    checkZoneId,
    checkSpaceId,
    inspector?.id,
    user.inspectorId,
    user.id,
    user.fullName,
    formattedCheckPlate,
    scanDetails,
  ]);

  // Keep selected zone aligned when inspector switches Parking Area
  useEffect(() => {
    if (zonesInSelectedArea.length === 0) return;
    setCheckZoneId((prev) => {
      if (prev && zonesInSelectedArea.some((z) => z.id === prev)) return prev;
      return zonesInSelectedArea[0].id;
    });
  }, [zonesInSelectedArea]);

  // Auto-sync bay regulation to matching violation type
  useEffect(() => {
    if (checkSpaceType === 'POD') {
      setFineType('POD misuse');
    } else if (checkSpaceType === 'EV') {
      setFineType('EV non-charging');
    } else if (checkSpaceType === 'Restricted') {
      setFineType('Restricted zone');
    } else if (['POD misuse', 'EV non-charging', 'Restricted zone'].includes(fineType)) {
      setFineType('Non-payment');
    }
  }, [checkSpaceType]);

  // Persist only selected zone/bay in sessionStorage; never persist evidence photos or plate values across page refreshes
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        'saaed_inspector_draft_v1',
        JSON.stringify({ checkZoneId, checkSpaceId })
      );
    } catch {
      // ignore storage errors
    }
  }, [checkZoneId, checkSpaceId]);

  // Single debounced SSE sync + 20s fallback poll (NEVER reconnects or reloads when camera modal opens/closes!)
  const loadInspectorComms = useCallback(async () => {
    try {
      const q = checkZoneId ? `?zoneId=${encodeURIComponent(checkZoneId)}` : '';
      const res = await authFetch(`/api/field/comms${q}`);
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.library)) setLibraryItems(json.library);
      if (Array.isArray(json.opsChat)) setOpsChatMessages(json.opsChat);
      if (Array.isArray(json.supportChat)) setSupportChatMessages(json.supportChat);
      if (Array.isArray(json.roundCoverage)) setRoundCoverage(json.roundCoverage);
      if (Array.isArray(json.slotScanLogs)) setSlotScanLogs(json.slotScanLogs);
    } catch {
      // non-fatal
    }
  }, [checkZoneId]);

  const requestGpsLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }
    setGpsStatus('checking');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('located');
      },
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  }, []);

  useEffect(() => {
    requestGpsLocation();
  }, [requestGpsLocation]);

  // Live 1-second shift timer (pauses when Off Duty)
  useEffect(() => {
    const tick = () => {
      if (inspector?.status === 'off_duty') return;
      setShiftElapsedSec(Math.max(0, Math.floor((Date.now() - shiftStartMs) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [shiftStartMs, inspector?.status]);

  // Compute geofence compliance (2 km radius around assigned area/slots; Moscow Pilot PA-04/PZ_A1 exempted)
  const activeAssignedArea = useMemo(
    () => parkingAreas.find((a) => a.id === selectedAreaId) || parkingAreas[0],
    [parkingAreas, selectedAreaId]
  );

  const geofence: GeofenceCheckState = useMemo(() => {
    const areaName = `${activeAssignedArea?.id || ''} ${activeAssignedArea?.code || ''} ${activeAssignedArea?.name || ''}`;
    const isExemptMoscow = /PA-04|PZ_A1|moscow|pilot/i.test(areaName) || selectedAreaId === 'PA-04';
    if (isExemptMoscow) {
      return {
        isExemptMoscow: true,
        isWithinRadius: true,
        distanceMeters: 0,
        gpsStatus: 'exempt',
        userCoords: userGpsCoords,
      };
    }
    if (!userGpsCoords || !activeAssignedArea) {
      return {
        isExemptMoscow: false,
        isWithinRadius: false,
        distanceMeters: null,
        gpsStatus,
        userCoords: userGpsCoords,
      };
    }
    let minDist = haversineDistanceMeters(userGpsCoords, {
      lat: activeAssignedArea.lat,
      lng: activeAssignedArea.lng,
    });
    spacesInSelectedArea.forEach((sp) => {
      if (typeof sp.lat === 'number' && typeof sp.lng === 'number') {
        const d = haversineDistanceMeters(userGpsCoords, { lat: sp.lat, lng: sp.lng });
        if (d < minDist) minDist = d;
      }
    });
    const rounded = Math.round(minDist);
    return {
      isExemptMoscow: false,
      isWithinRadius: rounded <= 2000,
      distanceMeters: rounded,
      gpsStatus: 'located',
      userCoords: userGpsCoords,
    };
  }, [activeAssignedArea, selectedAreaId, userGpsCoords, gpsStatus, spacesInSelectedArea]);

  const isViewOnlyMode = !geofence.isExemptMoscow && !geofence.isWithinRadius;

  useEffect(() => {
    void loadFieldState();
    void loadInspectorComms();
    const pollTimer = window.setInterval(() => {
      if (!vehicleCamOpenRef.current) {
        void loadFieldState();
        void loadInspectorComms();
      }
    }, 15000);
    if (typeof EventSource === 'undefined') {
      return () => window.clearInterval(pollTimer);
    }
    let debounceTimer: number | null = null;
    const es = new EventSource('/api/hub/stream');
    es.onmessage = () => {
      if (vehicleCamOpenRef.current) return;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void loadFieldState();
        void loadInspectorComms();
      }, 900);
    };
    return () => {
      window.clearInterval(pollTimer);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      es.close();
    };
  }, [loadFieldState, loadInspectorComms]);

  // Keep selected bay aligned with the real spaces inside the active zone
  useEffect(() => {
    if (!checkZoneId || spacesInSelectedZone.length === 0) return;
    setCheckSpaceId((prev) => {
      if (prev && spacesInSelectedZone.some((s) => s.code === prev || s.id === prev)) {
        return prev;
      }
      const firstBay =
        spacesInSelectedZone.find((s) => s.status === 'violation' || s.status === 'awaiting_review') ||
        spacesInSelectedZone[0];
      if (firstBay) {
        setCheckSpaceType(firstBay.type === 'POD' || firstBay.type === 'EV' || firstBay.type === 'Restricted' ? firstBay.type : 'Standard');
        return firstBay.code;
      }
      return '';
    });
  }, [checkZoneId, spacesInSelectedZone]);

  const runPlateComplianceCheck = useCallback(
    async (
      plateToVerify: string,
      opts?: { zoneId?: string; spaceId?: string; spaceType?: string; openFollowUp?: boolean; photoUrlOverride?: string }
    ) => {
      const cleanPlate = plateToVerify.trim().toUpperCase();
      if (!cleanPlate) return;
      setBusy(true);
      try {
        const shouldAutoGrace = opts?.openFollowUp ?? true;
        const effectivePhoto = opts?.photoUrlOverride || finePhoto || undefined;
        const res = await authFetch('/api/hub/field/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plate: cleanPlate,
            zoneId: opts?.zoneId || checkZoneId || zones[0]?.id,
            spaceId: opts?.spaceId || checkSpaceId,
            spaceType: opts?.spaceType || checkSpaceType,
            inspector: user.fullName,
            openFollowUp: shouldAutoGrace,
            initialPhotoUrl: effectivePhoto || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Check failed');
        const effectiveZoneId = opts?.zoneId || checkZoneId || zones[0]?.id || '';
        const effectiveSpaceId = opts?.spaceId || checkSpaceId || '';
        const effectiveSpaceType = (opts?.spaceType || checkSpaceType || 'Standard') as
          | 'Standard'
          | 'POD'
          | 'EV'
          | 'Restricted';
        setCheckResult(data.status);
        setLastVerifiedKey(`${normalizePlateKey(cleanPlate)}|${effectiveZoneId}|${effectiveSpaceId}|${effectiveSpaceType}`);
        if (data.status?.fineType) {
          setFineType(data.status.fineType);
        }
        const actionTaken: VehicleArchiveAction =
          opts?.openFollowUp || data.graceAutoStarted
            ? 'grace_started'
            : data.status?.compliant
              ? 'verified_compliant'
              : 'inquired';
        if (data.caseItem?.id) {
          setCheckedCaseId(data.caseItem.id);
          setAreaCases((prev) => [data.caseItem, ...prev.filter((c) => c.id !== data.caseItem.id)]);
        } else if (data.followUp?.caseId) {
          setCheckedCaseId(data.followUp.caseId);
        }
        if (data.followUp) {
          setFollowUps((prev) => [data.followUp, ...prev.filter((f) => f.id !== data.followUp.id)]);
          const dueMs = new Date(data.followUp.dueAt).getTime();
          const actuallyExpired = Number.isFinite(dueMs) && dueMs <= Date.now();
          if (data.postGraceViolationSuggested && actuallyExpired) {
            setReinspectFollowUpId(data.followUp.id);
          } else {
            setReinspectFollowUpId(null);
          }
        }
        saveVehicleArchiveRecord({
          plate: data.status?.plate || cleanPlate,
          emirate: plateEmirate,
          areaId: selectedAreaId,
          zoneId: effectiveZoneId,
          spaceId: effectiveSpaceId,
          spaceType: effectiveSpaceType,
          inspectorName: inspector?.name || user.fullName,
          compliant: Boolean(data.status?.compliant),
          zeroGrace: Boolean(data.status?.zeroGrace),
          summary: data.status?.summary || '',
          fineType: data.status?.fineType,
          caseId: data.caseItem?.id || data.followUp?.caseId,
          photoUrl: effectivePhoto,
          actionTaken,
          vehicleMakeModel: scanDetails?.vehicleMakeModel,
          vehicleColor: scanDetails?.vehicleColor,
        });
        if (opts?.openFollowUp) {
          setNowMs(Date.now());
          setInquiryModalOpen(false);
          if (data.followUp && !data.postGraceViolationSuggested) {
            resetForNextVehicle();
            void loadFieldState();
            showToast(
              'ok',
              pickLang(lang, {
                en: `Grace countdown started · Case ${data.caseItem?.id || data.followUp.caseId || data.followUp.id}`,
                ar: `تم بدء عدّاد مهلة السماح · الحالة ${data.caseItem?.id || data.followUp.caseId || data.followUp.id}`,
              })
            );
            return;
          }
          if (data.postGraceViolationSuggested && data.followUp) {
            // Do NOT bounce between amber and red popups — send inspector straight to the expired item card in queue
            setReinspectFollowUpId(data.followUp.id);
            void loadFieldState();
            showToast(
              'ok',
              pickLang(lang, {
                en: `Grace already expired for ${cleanPlate} — review it in your Re-Inspect Queue.`,
                ar: `انتهت المهلة بالفعل للمركبة ${cleanPlate} — راجعها في قائمة إعادة التفتيش.`,
              })
            );
            return;
          }
        }
        if (
          (data.status?.zeroGrace ||
            effectiveSpaceType === 'Restricted' ||
            data.status?.fineType === 'Restricted zone') &&
          effectivePhoto &&
          data.status?.fineType === 'Restricted zone'
        ) {
          showToast(
            'ok',
            pickLang(lang, {
              en: 'Restricted zone violation detected — Immediate fine sent to Admin & Operations.',
              ar: 'تم رصد وقوف في منطقة محظورة — تم إرسال مخالفة فورية للإدارة والعمليات.',
            })
          );
          await handleIssueFine(effectivePhoto, 'Restricted zone');
          return;
        }
        if (data.status?.zeroGrace && effectivePhoto) {
          showToast(
            'ok',
            pickLang(lang, {
              en: `${data.status.fineType || 'Rule violation'} detected — Review details before submitting a violation.`,
              ar: `تم رصد ${data.status.fineType || 'مخالفة'} — راجع التفاصيل قبل إصدار المخالفة.`,
            })
          );
        }
        setNowMs(Date.now());
        // Single-modal guard: close any other open popup so two modals never stack
        setIncomingTaskPopup(null);
        setTaskChoiceTarget(null);
        setScanPopupOpen(false);
        setClosingTask(null);
        setProposePanelOpen(false);
        setInquiryModalOpen(true);
        void loadFieldState();
        if (data.graceAutoStarted && data.followUp) {
          showToast(
            'ok',
            pickLang(lang, {
              en: `Unpaid — Grace period automatically started (Case ${data.caseItem?.id || data.followUp.caseId || data.followUp.id}). A re-inspection task will be sent when it expires.`,
              ar: `غير مدفوع — تم بدء مهلة السماح تلقائياً (الحالة ${data.caseItem?.id || data.followUp.caseId || data.followUp.id}). سيتم إرسال مهمة إعادة تفتيش عند انتهائها.`,
            })
          );
        } else if (data.postGraceViolationSuggested) {
          showToast(
            'ok',
            pickLang(lang, {
              en: `Grace expired — Take photo if still parked to auto-submit violation, or empty-slot photo to clear bay.`,
              ar: `انتهت المهلة — التقط صورة للمركبة لإصدار مخالفة تلقائياً أو صورة للموقف الفارغ لإخلائه.`,
            })
          );
        }
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Unable to check plate');
      } finally {
        setBusy(false);
      }
    },
    [
      checkZoneId,
      checkSpaceId,
      checkSpaceType,
      zones,
      user.fullName,
      inspector?.name,
      finePhoto,
      plateEmirate,
      selectedAreaId,
      scanDetails?.vehicleMakeModel,
      scanDetails?.vehicleColor,
      saveVehicleArchiveRecord,
      lang,
      showToast,
      loadFieldState,
    ]
  );

  const handleSelectLiveSpace = (space: ParkingSpace, runCheck = false) => {
    // Always clear previous vehicle evidence photos & verification state when starting a new slot scan
    setRawFinePhoto('');
    setFinePhoto('');
    setFinePhotoCapturedAt('');
    setScanDetails(null);
    setCheckResult(null);
    setLastVerifiedKey('');
    setReinspectFollowUpId(null);
    setReinspectPresence('');
    try {
      window.sessionStorage.removeItem('saaed_inspector_draft_photo_v1');
    } catch {
      // ignore storage errors
    }

    setCheckZoneId(space.zoneId);
    setCheckSpaceId(space.code);
    setCheckSpaceType(
      space.type === 'POD' || space.type === 'EV' || space.type === 'Restricted' ? space.type : 'Standard'
    );
    if (space.plate) {
      const parsed = parseUaePlate(space.plate);
      setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
      setPlateCode(parsed.categoryOrCode || '');
      setPlateNumber(parsed.number !== '—' ? parsed.number : '');
      if (runCheck) {
        void runPlateComplianceCheck(space.plate, {
          zoneId: space.zoneId,
          spaceId: space.code,
          spaceType: space.type,
        });
      }
    } else {
      setPlateCode('');
      setPlateNumber('');
    }
  };

  const handleClearFollowUp = async (
    id: string,
    opts?: {
      reinspectPhotoUrl?: string;
      vehiclePresent?: boolean;
      closeReason?: string;
      reasonLabel?: string;
      note?: string;
    }
  ) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/field/followups/${encodeURIComponent(id)}/clear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reinspectPhotoUrl: opts?.reinspectPhotoUrl,
          vehiclePresent: opts?.vehiclePresent,
          closeReason: opts?.closeReason,
          reasonLabel: opts?.reasonLabel,
          note: opts?.note,
        }),
      });
      if (!res.ok) throw new Error('Unable to clear observation');
      if (reinspectFollowUpId === id || activeFollowUpForCheckedPlate?.id === id) {
        resetForNextVehicle();
      }
      await loadFieldState();
      showToast(
        'ok',
        opts?.closeReason === 'vehicle_not_found' ||
          opts?.closeReason === 'vehicle_departed' ||
          opts?.vehiclePresent === false
          ? pickLang(lang, {
            en: 'Observation cleared — Vehicle departed. Bay released & synced to Operations.',
            ar: 'تم إغلاق الملاحظة — غادرت المركبة. تم تحرير الموقف ومزامنة العمليات.',
          })
          : pickLang(lang, {
            en: 'Observation cleared with reason, comment & evidence photo.',
            ar: 'تم إغلاق الملاحظة مع السبب والملاحظة وصورة الإثبات.',
          })
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Clear failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePlatePhotoScanComplete = (result: PlateScanResult) => {
    setCheckResult(null);
    setLastVerifiedKey('');
    setScanDetails(result);
    const capturedAt = new Date().toISOString();
    if (result.photoDataUrl) {
      setRawFinePhoto(result.photoDataUrl);
      setFinePhotoCapturedAt(capturedAt);
    } else {
      setRawFinePhoto('');
      setFinePhoto('');
    }
    if (result.detected) {
      setPlateEmirate(result.emirateCode);
      setPlateCode(result.plateCode);
      setPlateNumber(result.plateNumber);
      setPlateCategory(result.plateCategory || 'Private');
      showToast(
        'ok',
        pickLang(lang, {
          en: `Plate captured: ${result.formattedPlate} (${result.emirateName}) — checking payment & permits...`,
          ar: `تمت قراءة اللوحة: ${result.formattedPlate} — جارٍ التحقق من الدفع والتصاريح...`,
        })
      );
      if (result.photoDataUrl) {
        void stampEvidencePhoto(result.photoDataUrl, {
          areaId: selectedAreaId,
          zoneId: checkZoneId,
          slotId: checkSpaceId,
          inspectorId: inspector?.id || user.inspectorId || user.id,
          plate: result.formattedPlate,
          timestampIso: capturedAt,
        }).then((stamped) => {
          setFinePhoto(stamped);
          void runPlateComplianceCheck(result.formattedPlate, { photoUrlOverride: stamped });
        });
      } else {
        void runPlateComplianceCheck(result.formattedPlate);
      }
    } else {
      showToast(
        'err',
        pickLang(lang, {
          en: 'Photo attached. Plate text was unclear — edit fields below to run check.',
          ar: 'تم إرفاق الصورة. الأرقام غير واضحة بالكامل — عدّل الحقول أدناه لإجراء الفحص.',
        })
      );
    }
  };

  const handleJumpToInspectTask = (task: OpsIncident) => {
    // Single-modal guard & reset stale state before starting inspection
    seenDispatchedTaskIdsRef.current.add(task.id);
    setIncomingTaskPopup(null);
    setTaskChoiceTarget(null);
    setScanPopupOpen(false);
    setClosingTask(null);
    setProposePanelOpen(false);
    setInquiryModalOpen(false);
    setReinspectFollowUpId(null);
    setReinspectPresence('');
    setCheckResult(null);
    if (task.zoneId) setCheckZoneId(task.zoneId);
    if (task.spaceId) setCheckSpaceId(task.spaceId);
    if (task.plate) {
      const parsed = parseUaePlate(task.plate);
      setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
      setPlateCode(parsed.categoryOrCode || '');
      setPlateNumber(parsed.number !== '—' ? parsed.number : '');
      setScanDetails(null);
      setTab('check');
      void runPlateComplianceCheck(task.plate, {
        zoneId: task.zoneId ?? undefined,
        spaceId: task.spaceId ?? undefined,
        openFollowUp: false,
      });
    } else {
      setTab('check');
    }
  };

  const handleStatusChange = async (nextStatus: FieldInspectorUnit['status']) => {
    setBusy(true);
    try {
      const res = await authFetch('/api/field/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      setInspector(data.inspector);
      showToast(
        'ok',
        pickLang(lang, {
          en: `Duty status updated to ${nextStatus.replace('_', ' ')}`,
          ar: 'تم تحديث حالة المناوبة بنجاح',
        })
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceStage = async (taskId: string, stage: 'accepted' | 'en_route' | 'arrived') => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/field/tasks/${encodeURIComponent(taskId)}/stage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to advance stage');
      await loadFieldState();
      showToast(
        'ok',
        pickLang(lang, {
          en: `Task stage updated: ${stage.replace('_', ' ')}`,
          ar: 'تم تحديث مرحلة المهمة ومزامنتها مع غرفة العمليات',
        })
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Stage update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFileToDataUrl = (file: File | undefined, setter: (v: string) => void) => {
    if (!file) return;
    const isImageMime = !file.type || file.type.startsWith('image/');
    const isImageExt = /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name || '');
    if (!isImageMime && !isImageExt) {
      showToast(
        'err',
        pickLang(lang, {
          en: 'Please upload a valid image photo.',
          ar: 'يرجى رفع صورة صالحة.',
        })
      );
      return;
    }
    void compressImageFileToDataUrl(file, 1024, 0.8).then((compressedUrl) => {
      if (!compressedUrl) return;
      void stampEvidencePhoto(compressedUrl, {
        areaId: selectedAreaId,
        zoneId: checkZoneId,
        slotId: checkSpaceId,
        inspectorId: inspector?.id || user.inspectorId || user.id,
        plate: formattedCheckPlate,
        timestampIso: new Date().toISOString(),
      }).then((stamped) => setter(stamped));
    });
  };

  const handleCloseTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingTask) return;
    setBusy(true);
    try {
      const res = await authFetch(`/api/field/tasks/${encodeURIComponent(closingTask.id)}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: closeOutcome,
          note: closeNote,
          photoUrl: closePhotos[0] || closePhoto,
          photoUrls: closePhotos.length > 0 ? closePhotos : closePhoto ? [closePhoto] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to close task');
      setClosingTask(null);
      setCloseNote('');
      setClosePhoto('');
      setClosePhotos([]);
      await loadFieldState();
      showToast(
        'ok',
        pickLang(lang, {
          en: 'Task closed with site photo and synced to Operations.',
          ar: 'تم إغلاق المهمة مع صورة الموقع ومزامنتها مع غرفة العمليات.',
        })
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Close failed');
    } finally {
      setBusy(false);
    }
  };

  const extractPlateFromPhoto = useCallback(
    async (photoDataUrl: string, opts?: { preserveCheckResult?: boolean }) => {
      if (!photoDataUrl) return;
      const preserveCheckResult = Boolean(opts?.preserveCheckResult);
      setExtractingPlateFromPhoto(true);
      if (!preserveCheckResult) {
        setCheckResult(null);
        setLastVerifiedKey('');
      }
      let autoValidated = false;
      try {
        const mimeMatch = /^data:([^;]+);base64,/i.exec(photoDataUrl);
        const detectedMime = mimeMatch?.[1] || 'image/jpeg';
        const cleanBase64 = photoDataUrl.includes(',') ? photoDataUrl.split(',')[1] : photoDataUrl;
        const res = await authFetch('/api/anpr/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: cleanBase64,
            mimeType: detectedMime,
            zoneId: checkZoneId || undefined,
            spaceId: checkSpaceId || undefined,
            sourceType: 'Camera',
            sourceId: inspector?.id || user.inspectorId || 'FIELD-INSPECTOR-CAM',
            persistPhoto: true,
            ingestIntoHub: false,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const rec = data.recognition || data;
          if (rec?.detected && (rec.plateNumber || rec.formattedPlate)) {
            const parsed = rec.formattedPlate ? parseUaePlate(rec.formattedPlate) : null;
            const nextEmirate = normalizeEmirateShortCode(
              rec.emirateCode && rec.emirateCode !== 'UNKNOWN' ? rec.emirateCode : parsed?.shortCode || 'AD'
            );
            const nextCode =
              typeof rec.plateCode === 'string' && rec.plateCode.trim()
                ? rec.plateCode.trim().toUpperCase()
                : parsed?.categoryOrCode || '';
            const nextNumber =
              typeof rec.plateNumber === 'string' && rec.plateNumber.trim()
                ? rec.plateNumber.trim()
                : parsed?.number && parsed.number !== '—'
                  ? parsed.number
                  : '';

            if (nextNumber) {
              // Always format using formatStructuredUaePlate so normalizePlateKey matches formattedCheckPlate identically
              const detectedFullPlate = formatStructuredUaePlate(nextEmirate, nextCode, nextNumber);
              if (!preserveCheckResult) {
                setPlateEmirate(nextEmirate);
                setPlateCode(nextCode);
                setPlateNumber(nextNumber);
                if (rec.plateCategory) setPlateCategory(rec.plateCategory);
              }
              setScanDetails({
                detected: true,
                country: rec.country || 'UAE',
                emirateCode: nextEmirate,
                emirateName: rec.emirateName || nextEmirate,
                plateCategory: rec.plateCategory || 'Private',
                plateCode: nextCode,
                plateNumber: nextNumber,
                formattedPlate: detectedFullPlate,
                confidence: typeof rec.confidence === 'number' ? rec.confidence : 0.94,
                vehicleMakeModel: rec.vehicleMakeModel || 'Unknown',
                vehicleBodyType: rec.vehicleBodyType || 'Vehicle',
                vehicleColor: rec.vehicleColor || 'Unknown',
                latencyMs: typeof rec.latencyMs === 'number' ? rec.latencyMs : 0,
                engineType: rec.engineType || 'local_anpr',
                reasoning: rec.reasoning || 'Auto-extracted from vehicle evidence photo',
                photoDataUrl,
              });
              // Stamp the photo with the extracted plate — DO NOT auto-log or auto-inquire until inspector confirms/modifies & clicks Inquiry
              const stampedForPreview = await stampEvidencePhoto(photoDataUrl, {
                areaId: selectedAreaId,
                zoneId: checkZoneId,
                slotId: checkSpaceId,
                inspectorId: inspector?.id || user.inspectorId || user.id,
                plate: preserveCheckResult ? (formattedCheckPlate || detectedFullPlate) : detectedFullPlate,
                timestampIso: new Date().toISOString(),
              });
              setFinePhoto(stampedForPreview);
              autoValidated = true;
              showToast(
                'ok',
                pickLang(lang, {
                  en: preserveCheckResult
                    ? `ANPR verified plate: ${detectedFullPlate}`
                    : `ANPR read ${detectedFullPlate} — review or modify if needed, then click Inquiry to create & log the case.`,
                  ar: preserveCheckResult
                    ? `تمت قراءة اللوحة بالذكاء الاصطناعي: ${detectedFullPlate}`
                    : `قرأ النظام ${detectedFullPlate} — راجع أو عدّل اللوحة ثم اضغط استعلام للتسجيل.`,
                })
              );
            }
          }
        }
        if (!autoValidated) {
          showToast(
            'err',
            pickLang(lang, {
              en: 'Photo attached — plate unclear, please enter or edit the plate number.',
              ar: 'تم إرفاق الصورة — الأرقام غير واضحة، يرجى إدخال رقم اللوحة أو تعديله.',
            })
          );
        }
      } catch (err) {
        showToast(
          'err',
          err instanceof Error
            ? err.message
            : pickLang(lang, {
              en: 'ANPR scan error — please enter the plate number manually.',
              ar: 'تعذر فحص اللوحة تلقائياً — يرجى إدخال رقم اللوحة يدوياً.',
            })
        );
      } finally {
        setExtractingPlateFromPhoto(false);
      }
    },
    [
      lang,
      showToast,
      checkZoneId,
      checkSpaceId,
      checkSpaceType,
      selectedAreaId,
      inspector?.id,
      user.inspectorId,
      user.id,
      zones,
      formattedCheckPlate,
      plateNumber,
      runPlateComplianceCheck,
    ]
  );

  const handleVehicleEvidenceUpload = (file: File | undefined) => {
    if (!file) return;
    const isImageMime = !file.type || file.type.startsWith('image/');
    const isImageExt = /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name || '');
    if (!isImageMime && !isImageExt) {
      showToast(
        'err',
        pickLang(lang, {
          en: 'Please upload a valid image photo.',
          ar: 'يرجى رفع صورة صالحة.',
        })
      );
      return;
    }
    void compressImageFileToDataUrl(file, 1024, 0.8).then((compressedUrl) => {
      if (compressedUrl) {
        setRawFinePhoto(compressedUrl);
        setFinePhotoCapturedAt(new Date().toISOString());
        void extractPlateFromPhoto(compressedUrl);
      } else {
        showToast(
          'err',
          pickLang(lang, {
            en: 'Could not read image photo. Please try again.',
            ar: 'تعذرت قراءة الصورة. يرجى المحاولة مرة أخرى.',
          })
        );
      }
    });
  };

  const anprOriginalPlate = scanDetails?.detected ? scanDetails.formattedPlate || '' : '';
  const isPlateModifiedFromAnpr =
    Boolean(anprOriginalPlate) &&
    Boolean(formattedCheckPlate) &&
    normalizePlateKey(anprOriginalPlate) !== normalizePlateKey(formattedCheckPlate);
  const currentModifiedApprovalKey = `${anprOriginalPlate}=>${formattedCheckPlate}`;
  const needsPlateModificationApproval =
    isPlateModifiedFromAnpr && approvedModifiedPlateKey !== currentModifiedApprovalKey;

  const handlePlateCheckSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finePhoto) {
      showToast(
        'err',
        pickLang(lang, {
          en: 'Vehicle evidence photo is required before running plate inquiry.',
          ar: 'صورة المركبة كدليل إلزامية قبل الاستعلام عن اللوحة.',
        })
      );
      return;
    }
    if (needsPlateModificationApproval) {
      showToast(
        'err',
        pickLang(lang, {
          en: 'Please approve the modified plate reading first before logging the inquiry.',
          ar: 'يرجى اعتماد قراءة اللوحة المعدّلة أولاً قبل تسجيل الاستعلام في السجل.',
        })
      );
      return;
    }
    await runPlateComplianceCheck(formattedCheckPlate);
  };

  const handleIssueFine = async (overridePhotoUrl?: string, overrideViolationType?: string) => {
    if (!formattedCheckPlate) return;
    const effectiveImageUrl = overridePhotoUrl || finePhoto || activeReinspectFollowUp?.initialPhotoUrl || '';
    const effectiveViolationType = overrideViolationType || fineType;
    setBusy(true);
    try {
      const res = await authFetch('/api/field/fine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: formattedCheckPlate,
          zoneId: checkZoneId,
          spaceId: checkSpaceId,
          violationType: activeSelectedRule ? activeSelectedRule.linkedViolationType : effectiveViolationType,
          violationCode: activeSelectedRule?.code,
          holderRequestConfirmed: activeSelectedRule?.requiresHolderRequest ? holderRequestConfirmed : undefined,
          note: fineNote,
          imageUrl: effectiveImageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Fine issuance rejected');
      saveVehicleArchiveRecord({
        plate: formattedCheckPlate,
        emirate: plateEmirate,
        areaId: selectedAreaId,
        zoneId: checkZoneId,
        spaceId: checkSpaceId,
        spaceType: checkSpaceType,
        inspectorName: inspector?.name || user.fullName,
        compliant: false,
        zeroGrace: true,
        summary: `${fineType}${fineNote ? ` — ${fineNote}` : ''}`,
        fineType,
        fineAed: data.caseItem?.fineAed,
        caseId: data.caseItem?.id,
        photoUrl: activeReinspectFollowUp?.initialPhotoUrl || finePhoto || undefined,
        reinspectPhotoUrl: activeReinspectFollowUp ? finePhoto || undefined : undefined,
        actionTaken: 'violation_submitted',
        vehicleMakeModel: scanDetails?.vehicleMakeModel,
        vehicleColor: scanDetails?.vehicleColor,
      });
      resetForNextVehicle();
      await loadFieldState();
      showToast(
        'ok',
        pickLang(lang, {
          en: `Proposed violation ${data.caseItem?.id} (AED ${data.caseItem?.fineAed}) submitted & archived in Vehicles.`,
          ar: `تم إرسال المخالفة المقترحة ${data.caseItem?.id} (${data.caseItem?.fineAed} درهم) وأرشفتها في قسم المركبات.`,
        })
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Photo evidence is mandatory');
    } finally {
      setBusy(false);
    }
  };

  const handleResubmitReturnedCase = async (caseId: string) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/cases/${encodeURIComponent(caseId)}/resubmit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          note: resubmitNotes[caseId] || 'Updated field verification evidence attached',
          operatorName: inspector?.name || user.fullName,
          evidencePhotoUrl: resubmitPhotos[caseId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Resubmit failed');
      setResubmitNotes((prev) => {
        const next = { ...prev };
        delete next[caseId];
        return next;
      });
      setResubmitPhotos((prev) => {
        const next = { ...prev };
        delete next[caseId];
        return next;
      });
      await loadFieldState();
      showToast(
        'ok',
        pickLang(lang, {
          en: `Case ${caseId} resubmitted to Control Room for audit.`,
          ar: `تمت إعادة إرسال الحالة ${caseId} إلى غرفة العمليات للتدقيق.`,
        })
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to resubmit case');
    } finally {
      setBusy(false);
    }
  };

  const statusMeta: Record<FieldInspectorUnit['status'], { en: string; ar: string; textCls: string }> = {
    available: { en: 'Available', ar: 'متاح', textCls: 'text-emerald-700 dark:text-emerald-400' },
    busy: { en: 'On Task', ar: 'في مهمة', textCls: 'text-[#0054A6] dark:text-sky-400' },
    break: { en: 'On Break', ar: 'استراحة', textCls: 'text-amber-700 dark:text-amber-400' },
    off_duty: { en: 'Off Duty', ar: 'خارج الخدمة', textCls: 'text-slate-600 dark:text-slate-400' },
  };

  const stageLabel = (stage: string) => {
    if (stage === 'dispatched') return pickLang(lang, { en: 'Dispatched', ar: 'موجّه' });
    if (stage === 'accepted') return pickLang(lang, { en: 'Accepted', ar: 'مقبول' });
    if (stage === 'en_route') return pickLang(lang, { en: 'En Route', ar: 'في الطريق' });
    if (stage === 'arrived') return pickLang(lang, { en: 'On Site', ar: 'في الموقع' });
    return pickLang(lang, { en: 'Closed', ar: 'مغلق' });
  };

  const sortedFollowUps = useMemo(() => {
    // Only show active (unexpired) grace timers in the Grace Period tab.
    // Expired vehicles are promoted to Tasks (opsIncidents) automatically.
    return [...followUps]
      .filter((fu) => new Date(fu.dueAt).getTime() > nowMs)
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [followUps, nowMs]);

  const expiredFollowUpsCount = useMemo(() => {
    return followUps.filter((fu) => new Date(fu.dueAt).getTime() <= nowMs).length;
  }, [followUps, nowMs]);

  const violationChips = useMemo(
    () => [
      {
        value: 'Non-payment',
        labelEn: 'Non-payment',
        labelAr: 'عدم الدفع',
        aed: finesConfig.nonPaymentAed,
        zeroGrace: false,
      },
      {
        value: 'Overstay',
        labelEn: 'Overstay',
        labelAr: 'تجاوز المدة',
        aed: finesConfig.overstayAed,
        zeroGrace: false,
      },
      {
        value: 'POD misuse',
        labelEn: 'POD Misuse',
        labelAr: 'أصحاب الهمم',
        aed: finesConfig.podMisuseAed,
        zeroGrace: true,
      },
      {
        value: 'Restricted zone',
        labelEn: 'No Parking',
        labelAr: 'وقوف ممنوع',
        aed: finesConfig.restrictedZoneAed,
        zeroGrace: true,
      },
      {
        value: 'Double parking',
        labelEn: '2 Bays / Double',
        labelAr: 'إشغال موقفين',
        aed: finesConfig.restrictedZoneAed,
        zeroGrace: true,
      },
      {
        value: 'EV non-charging',
        labelEn: 'EV Non-Charging',
        labelAr: 'موقف شحن EV',
        aed: finesConfig.evNonChargingAed,
        zeroGrace: true,
      },
    ],
    [finesConfig]
  );

  const quickNotes = useMemo(
    () => [
      { en: 'No active ticket after 5m grace', ar: 'لا توجد تذكرة سارية بعد مهلة 5 دقائق' },
      { en: 'No POD permit displayed on dashboard', ar: 'لا يوجد تصريح أصحاب همم ظاهر' },
      { en: 'Vehicle occupying two marked bays', ar: 'المركبة تشغل موقفين مخططين' },
      { en: 'Parked in No-Parking / yellow curb', ar: 'وقوف في منطقة ممنوعة / رصيف أصفر' },
    ],
    []
  );

  const navItems: Array<{
    id: FieldTab;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    count?: number;
    urgent?: boolean;
  }> = [
      { id: 'check', icon: Icon3DCameraLens, label: pickLang(lang, { en: 'Scan', ar: 'فحص' }) },
      {
        id: 'vehicles',
        icon: Icon3DVehicleCar,
        label: pickLang(lang, { en: 'Vehicles', ar: 'المركبات' }),
        count: (() => {
          const zIds = new Set(zonesInSelectedArea.map((z) => z.id));
          const inArea = (zId?: string) => !selectedAreaId || selectedAreaId === 'ALL' || !zId || zIds.has(zId);
          const plates = new Set<string>();
          customerPaidSessions.forEach((s) => {
            if (inArea(s.zoneId)) plates.add(normalizePlateKey(s.plate));
          });
          followUps.forEach((f) => {
            if (f.status === 'open' && inArea(f.zoneId)) plates.add(normalizePlateKey(f.plate));
          });
          areaCases.forEach((c) => {
            if (inArea(c.zoneId)) plates.add(normalizePlateKey(c.plate));
          });
          return plates.size;
        })(),
        urgent: expiredFollowUpsCount > 0 || returnedCases.length > 0,
      },
      {
        id: 'grace',
        icon: Icon3DClockGrace,
        label: pickLang(lang, { en: 'Grace', ar: 'المهلة' }),
        count: sortedFollowUps.length,
        urgent: expiredFollowUpsCount > 0,
      },
      {
        id: 'tasks',
        icon: Icon3DTasksBoard,
        label: pickLang(lang, { en: 'Tasks', ar: 'المهام' }),
        count: myTasks.length + returnedCases.length,
        urgent: returnedCases.length > 0,
      },
      {
        id: 'history',
        icon: Icon3DFineTicket,
        label: pickLang(lang, { en: 'Cases', ar: 'المخالفات' }),
        count: recentCitations.length + myHistory.length,
      },
    ];

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="h-dvh overflow-y-auto bg-[#F4F7FA] dark:bg-[#080C14] text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Compact Sticky App Bar (<= 56px height) */}
      <header className="sticky top-0 z-30 shrink-0 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F2942] dark:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
              aria-label={pickLang(lang, { en: 'Open inspector menu', ar: 'فتح قائمة المفتش' })}
            >
              <Menu className="w-5 h-5" />
              {libraryItems.some((item) => !item.readBy.includes(user.email)) && (
                <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
            <SaaedLogo className="h-6 sm:h-7 shrink-0 hidden sm:block" tone="brand" />
            <Icon3DInspectorFace className="w-8 h-8 shrink-0 drop-shadow-xs" />
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-extrabold text-[#0F2942] dark:text-white truncate">
                {isRtl ? user.fullNameAr : user.fullName}
              </div>
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {isRtl ? user.roleTitleAr || 'مفتش ميداني' : user.roleTitle || 'Field Inspector'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Live On-Duty Shift Timer Pill */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-extrabold cursor-pointer ${inspector?.status === 'off_duty'
                ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                }`}
              title={pickLang(lang, { en: 'On-Duty Shift Timer', ar: 'مؤقت المناوبة' })}
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="tabular-nums">{formatShiftTimer(shiftElapsedSec)}</span>
            </button>

            <button
              type="button"
              onClick={() => setAssetsModalOpen(true)}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-950/70 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title={pickLang(lang, { en: 'Parking Assets Lifecycle', ar: 'أصول المواقف' })}
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{pickLang(lang, { en: 'Assets', ar: 'الأصول' })}</span>
            </button>
            <button
              type="button"
              disabled={isViewOnlyMode}
              onClick={() => {
                resetForNextVehicle();
                setTab('check');
                setScanPopupOpen(true);
              }}
              className="hidden sm:inline-flex min-h-[40px] px-3.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-xs font-bold items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isViewOnlyMode ? <Lock className="w-3.5 h-3.5 shrink-0" /> : <Camera className="w-3.5 h-3.5 shrink-0" />}
              <span>{isViewOnlyMode ? pickLang(lang, { en: 'View Only', ar: 'عرض فقط' }) : pickLang(lang, { en: 'Scan Plate', ar: 'تصوير لوحة' })}</span>
            </button>
            <PortalNotificationsBell
              lang={lang}
              viewerRole="inspector"
              variant="inspector"
              onSelectNotification={(n: ClientPortalNotification) => {
                const combinedText = `${n.title || ''} ${n.titleAr || ''} ${n.message || ''} ${n.messageAr || ''}`;
                const isChatOrVoice =
                  n.category === 'system' ||
                  /(voice|audio|walkie|radio|message|chat|operations room|support|نداء|صوتي|رسالة|محادثة|الدعم)/i.test(
                    combinedText
                  );
                if (isChatOrVoice) {
                  const isSupport = /(support|الدعم)/i.test(combinedText);
                  setDrawerSection(isSupport ? 'support_chat' : 'ops_chat');
                  setDrawerOpen(true);
                  void loadInspectorComms();
                } else if (n.category === 'dispatch') {
                  setTab('tasks');
                } else if (n.category === 'grace_followup' && n.plate) {
                  const parsed = parseUaePlate(n.plate);
                  setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
                  setPlateCode(parsed.categoryOrCode || '');
                  setPlateNumber(parsed.number !== '—' ? parsed.number : '');
                  if (n.zoneId) setCheckZoneId(n.zoneId);
                  if (n.spaceId) setCheckSpaceId(n.spaceId);
                  const matchedFu =
                    (n.entityId ? followUps.find((f) => f.id === n.entityId) : undefined) ||
                    followUps.find(
                      (f) => f.status === 'open' && normalizePlateKey(f.plate) === normalizePlateKey(n.plate || '')
                    );
                  if (matchedFu) {
                    setReinspectFollowUpId(matchedFu.id);
                    setReinspectPresence('');
                    setRawFinePhoto('');
                    setFinePhotoCapturedAt('');
                    setFinePhoto('');
                  }
                  setTab('check');
                  void runPlateComplianceCheck(n.plate, {
                    zoneId: n.zoneId || undefined,
                    spaceId: n.spaceId || undefined,
                  });
                } else {
                  setTab('history');
                }
              }}
            />
            <LanguageDropdown lang={lang} onChangeLang={onChangeLang} variant="sidebar" align="end" />
            <button
              type="button"
              onClick={onSignOut}
              className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center cursor-pointer transition-colors"
              title={pickLang(lang, { en: 'Sign out', ar: 'تسجيل الخروج' })}
              aria-label={pickLang(lang, { en: 'Sign out', ar: 'تسجيل الخروج' })}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Tablet/Desktop Two-Column & Mobile Focused Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 py-3 sm:py-4 pb-24 lg:pb-8 lg:grid lg:grid-cols-[260px_1fr] lg:gap-5 items-start">
        {/* Left Sticky Rail (Tablet Landscape / Desktop Only — Profile & Duty Controls live in Left-Side Menu!) */}
        <aside className="hidden lg:block space-y-4 lg:sticky lg:top-18">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            {/* 3D Glossy Shift KPI Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-sky-50/90 to-white dark:from-slate-800/80 dark:to-slate-900 border border-sky-100/80 dark:border-slate-700/70 flex items-center gap-2.5 shadow-2xs">
                <Icon3DCameraLens className="w-8 h-8 shrink-0 drop-shadow-sm" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {pickLang(lang, { en: 'Active Tasks', ar: 'المهام النشطة' })}
                  </div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-white leading-tight">
                    {myTasks.length}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-50/90 to-white dark:from-emerald-950/30 dark:to-slate-900 border border-emerald-100/80 dark:border-emerald-900/50 flex items-center gap-2.5 shadow-2xs">
                <Icon3DShieldCheck className="w-8 h-8 shrink-0 drop-shadow-sm" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {pickLang(lang, { en: 'Closed Today', ar: 'أُغلقت اليوم' })}
                  </div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 leading-tight">
                    {myHistory.length}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-50/90 to-white dark:from-amber-950/30 dark:to-slate-900 border border-amber-100/80 dark:border-amber-900/50 flex items-center gap-2.5 shadow-2xs">
                <Icon3DClockGrace className="w-8 h-8 shrink-0 drop-shadow-sm" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {pickLang(lang, { en: 'Grace', ar: 'المهلة' })}
                  </div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-400 leading-tight">
                    {sortedFollowUps.length}
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-rose-50/90 to-white dark:from-rose-950/30 dark:to-slate-900 border border-rose-100/80 dark:border-rose-900/50 flex items-center gap-2.5 shadow-2xs">
                <Icon3DFineTicket className="w-8 h-8 shrink-0 drop-shadow-sm" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {pickLang(lang, { en: 'Returned', ar: 'مُعاد للتدقيق' })}
                  </div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-rose-700 dark:text-rose-400 leading-tight">
                    {returnedCases.length}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <div className="hidden lg:flex flex-col gap-1.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl p-2 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${active
                    ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-sm shadow-sky-600/20'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-white/15 text-white' : 'bg-slate-100 dark:bg-slate-800 text-[#0054A6] dark:text-sky-400'
                        }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                    </span>
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-extrabold tabular-nums ${active
                        ? 'bg-white/20 text-white'
                        : item.urgent
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Primary Content Column */}
        <section className="space-y-3.5 min-w-0">
          {/* Sticky Smart Alert Pill when any 10m Grace Timer Expires */}
          {expiredFollowUpsCount > 0 && tab !== 'grace' && (
            <button
              type="button"
              onClick={() => setTab('grace')}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 text-white shadow-md shadow-rose-600/20 cursor-pointer hover:brightness-105 transition-all"
            >
              <span className="flex items-center gap-2 text-xs font-extrabold">
                <Clock className="w-4 h-4 animate-pulse shrink-0" />
                <span>
                  {pickLang(lang, {
                    en: `${expiredFollowUpsCount} vehicle(s) finished grace period — Tap to re-inspect`,
                    ar: `${expiredFollowUpsCount} مركبة انتهت مهلة السماح لها — اضغط لإعادة الفحص`,
                  })}
                </span>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/20 text-[11px] font-bold shrink-0">
                {pickLang(lang, { en: 'Open Radar', ar: 'فتح القائمة' })}
              </span>
            </button>
          )}

          {toast && (
            <div
              className={`px-4 py-3 rounded-2xl text-xs font-semibold border flex items-center gap-2.5 ${toast.tone === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
            >
              {toast.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span className="flex-1">{toast.text}</span>
            </div>
          )}

          {/* ===================== TAB 1: ASSIGNED FIELD TASKS & RETURNED CASES ===================== */}
          {tab === 'tasks' && (
            <div className="space-y-3.5">
              {/* Returned Cases from Control Room (Action Required — Pinned at Top of Tasks) */}
              {returnedCases.length > 0 && (
                <div className="bg-gradient-to-br from-amber-50/90 to-white dark:from-amber-950/30 dark:to-slate-900 rounded-2xl p-4 sm:p-5 border border-amber-300/80 dark:border-amber-800/70 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Icon3DFineTicket className="w-8 h-8 shrink-0" />
                      <div>
                        <h2 className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                          {pickLang(lang, {
                            en: 'Returned for Evidence',
                            ar: 'مخالفات مُعادة لاستكمال الأدلة',
                          })}
                        </h2>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                      {returnedCases.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {returnedCases.map((rc) => {
                      const rcThumb =
                        rc.initialObservation?.imageUrl || rc.repeatObservation?.imageUrl || '';
                      return (
                        <div
                          key={rc.id}
                          className="p-3 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-amber-200/80 dark:border-amber-800/60 space-y-2.5"
                        >
                          <div className="flex items-start gap-2.5">
                            {rcThumb ? (
                              <img
                                src={rcThumb}
                                alt={rc.plate}
                                className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-950 shrink-0"
                              />
                            ) : (
                              <div className="w-16 h-12 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                                <Camera className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400">
                                  {rc.id}
                                </span>
                                <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 font-mono">
                                  {rc.zoneId} / {rc.spaceId}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <UaeLicensePlate plate={rc.plate} size="sm" />
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                                  {rc.violationType}
                                </span>
                              </div>
                            </div>
                          </div>
                          {rc.returnReason && (
                            <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/60 rounded-lg px-2.5 py-1.5">
                              <span className="font-bold">
                                {pickLang(lang, { en: 'Auditor Reason:', ar: 'سبب الإعادة:' })}{' '}
                              </span>
                              {rc.returnReason}
                            </div>
                          )}
                          <input
                            type="text"
                            value={resubmitNotes[rc.id] || ''}
                            onChange={(e) =>
                              setResubmitNotes((prev) => ({ ...prev, [rc.id]: e.target.value }))
                            }
                            placeholder={pickLang(lang, {
                              en: 'Add clarification note...',
                              ar: 'أضف ملاحظة توضيحية...',
                            })}
                            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                          />
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setArchiveSearchPrefill(rc.plate);
                                setTab('vehicles');
                              }}
                              className="min-h-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0054A6] bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <FileSearch className="w-3.5 h-3.5 text-[#0054A6]" />
                              <span className="truncate">{pickLang(lang, { en: 'Case', ar: 'الحالة' })}</span>
                            </button>
                            <label className="min-h-[40px] px-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0054A6] bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer">
                              <Camera className="w-3.5 h-3.5 text-[#0054A6]" />
                              <span className="truncate">
                                {resubmitPhotos[rc.id]
                                  ? pickLang(lang, { en: 'Ready ✓', ar: 'جاهزة ✓' })
                                  : pickLang(lang, { en: 'Photo', ar: 'صورة' })}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleFileToDataUrl(e.target.files?.[0], (url) =>
                                    setResubmitPhotos((prev) => ({ ...prev, [rc.id]: url }))
                                  )
                                }
                              />
                            </label>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleResubmitReturnedCase(rc.id)}
                              className="min-h-[40px] px-2 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-extrabold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {pickLang(lang, { en: 'Resubmit', ar: 'إرسال' })}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-extrabold text-[#0F2942] dark:text-white">
                    {pickLang(lang, { en: 'Dispatched Tasks', ar: 'المهام الموجهة' })}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={loadFieldState}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0054A6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, { en: 'Refresh', ar: 'تحديث' })}</span>
                </button>
              </div>

              {myTasks.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <ClipboardList className="w-9 h-9 text-slate-400 mx-auto" />
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {pickLang(lang, { en: 'No active dispatched tasks', ar: 'لا توجد مهام موجهة حالياً' })}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {pickLang(lang, {
                      en: 'Dispatches from Operations appear immediately. You can inspect any vehicle case directly in Scan or Vehicles.',
                      ar: 'ستظهر بلاغات غرفة العمليات هنا فور توجيهها. يمكنك فحص أي مركبة مباشرة من الفحص أو المركبات.',
                    })}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('check')}
                    className="min-h-[44px] px-5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Start Plate Photo Check', ar: 'بدء فحص لوحة بالكاميرا' })}</span>
                  </button>
                </div>
              ) : (
                myTasks.map((task) => {
                  const curStageIdx = STAGE_ORDER.indexOf(task.stage as any);
                  const nextStage =
                    task.stage === 'dispatched'
                      ? ('accepted' as const)
                      : task.stage === 'accepted'
                        ? ('en_route' as const)
                        : task.stage === 'en_route'
                          ? ('arrived' as const)
                          : null;

                  const normTaskPlate = (task.plate || '').replace(/[^A-Z0-9\u0600-\u06FF]/gi, '').toUpperCase();
                  const linkedCase = normTaskPlate
                    ? areaCases.find(
                        (c) =>
                          c.zoneId === task.zoneId &&
                          c.plate.replace(/[^A-Z0-9\u0600-\u06FF]/gi, '').toUpperCase() === normTaskPlate
                      ) ||
                      areaCases.find(
                        (c) => c.plate.replace(/[^A-Z0-9\u0600-\u06FF]/gi, '').toUpperCase() === normTaskPlate
                      )
                    : undefined;
                  const linkedFollowUp = normTaskPlate
                    ? followUps.find(
                        (fu) =>
                          fu.status === 'open' &&
                          fu.plate.replace(/[^A-Z0-9\u0600-\u06FF]/gi, '').toUpperCase() === normTaskPlate
                      )
                    : undefined;
                  const taskThumbUrl =
                    linkedCase?.initialObservation?.imageUrl ||
                    linkedCase?.repeatObservation?.imageUrl ||
                    linkedFollowUp?.initialPhotoUrl ||
                    '';
                  const isZeroGraceCase =
                    linkedCase &&
                    (linkedCase.violationType === 'Restricted zone' ||
                      linkedCase.violationType === 'POD misuse' ||
                      linkedCase.violationType === 'Double parking' ||
                      linkedCase.violationType === 'EV non-charging');
                  const followUpCd = linkedFollowUp ? formatGraceCountdown(linkedFollowUp.dueAt, nowMs) : null;
                  const isTaskGraceActive =
                    !isZeroGraceCase &&
                    Boolean(
                      (followUpCd && followUpCd.remainingSec > 0) ||
                        (linkedCase &&
                          ['initial_capture', 'system_recheck_5m'].includes(linkedCase.stage) &&
                          (linkedCase.graceRemainingSec || 0) > 0)
                    );
                  const graceBadgeLabel = followUpCd && followUpCd.remainingSec > 0
                    ? followUpCd.label
                    : linkedCase && (linkedCase.graceRemainingSec || 0) > 0
                      ? `${Math.ceil((linkedCase.graceRemainingSec || 0) / 60)}m`
                      : '';

                  const cardMetaText = `${task.type || ''} ${task.taskActionType || ''} ${task.title || ''} ${task.description || ''}`;
                  const isCardAssetTask = /registered asset|inspect asset|kiosk|camera_sensor|camera_fault|camera sensor|solar|meter|barrier|signage|charger|operational\s*\/\s*damaged/i.test(cardMetaText);
                  const openCardAssetSheet = () => {
                    setClosingTask(task);
                    setCloseOutcome('resolved');
                    setCloseNote('');
                    setClosePhoto('');
                    setClosePhotos([]);
                  };

                  return (
                    <article
                      key={task.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border space-y-3.5 shadow-2xs ${
                        !isCardAssetTask && isTaskGraceActive
                          ? 'border-amber-300/80 dark:border-amber-800/70'
                          : isCardAssetTask
                            ? 'border-indigo-200/80 dark:border-indigo-900/60'
                            : task.severity === 'high'
                              ? 'border-rose-200/80 dark:border-rose-900/60'
                              : 'border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      {/* Unified Task Card Header: Asset Icon (Asset Tasks) vs Evidence Photo + Plate (Vehicle Tasks) */}
                      <div className="flex items-start gap-3">
                        {isCardAssetTask ? (
                          <button
                            type="button"
                            onClick={openCardAssetSheet}
                            className="w-16 h-16 sm:w-20 sm:h-[72px] rounded-xl bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-indigo-950/50 dark:to-slate-800 border border-indigo-200/80 dark:border-indigo-800/70 flex flex-col items-center justify-center gap-1 text-indigo-700 dark:text-indigo-300 hover:border-indigo-500 shrink-0 cursor-pointer transition-colors"
                            title={pickLang(lang, { en: 'Inspect Asset', ar: 'فحص الأصل' })}
                          >
                            <Wrench className="w-5 h-5" />
                            <span className="text-[9.5px] font-extrabold">
                              {pickLang(lang, { en: 'Asset', ar: 'أصل' })}
                            </span>
                          </button>
                        ) : taskThumbUrl ? (
                          <button
                            type="button"
                            onClick={() => handleJumpToInspectTask(task)}
                            className="w-20 h-16 sm:w-24 sm:h-[72px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 shrink-0 cursor-pointer group"
                            title={pickLang(lang, { en: 'Inspect Vehicle', ar: 'فحص المركبة' })}
                          >
                            <img
                              src={taskThumbUrl}
                              alt={task.plate || task.id}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJumpToInspectTask(task)}
                            className="w-20 h-16 sm:w-24 sm:h-[72px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-[#0054A6] hover:border-[#0054A6] shrink-0 cursor-pointer transition-colors"
                          >
                            <Camera className="w-4.5 h-4.5" />
                            <span className="text-[9.5px] font-bold">
                              {pickLang(lang, { en: 'Inspect', ar: 'فحص' })}
                            </span>
                          </button>
                        )}

                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                              <span className="px-1.5 py-0.5 rounded bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 font-extrabold">
                                {task.id}
                              </span>
                              {!isCardAssetTask && linkedCase && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                                  {linkedCase.id}
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded font-sans font-bold text-[10px] ${
                                  isCardAssetTask
                                    ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                                    : task.severity === 'high'
                                      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                      : task.severity === 'medium'
                                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {isCardAssetTask
                                  ? pickLang(lang, { en: 'Asset Check', ar: 'فحص أصل' })
                                  : linkedCase
                                    ? linkedCase.violationType
                                    : task.severity === 'high'
                                      ? pickLang(lang, { en: 'High Priority', ar: 'أولوية عالية' })
                                      : task.severity === 'medium'
                                        ? pickLang(lang, { en: 'Standard', ar: 'متوسطة' })
                                        : pickLang(lang, { en: 'Routine', ar: 'اعتيادي' })}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                              {stageLabel(task.stage)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white truncate">
                              {isRtl ? task.titleAr : task.title}
                            </h2>
                            {!isCardAssetTask && task.plate && <UaeLicensePlate plate={task.plate} size="sm" />}
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                            {isRtl ? task.descriptionAr : task.description}
                          </p>
                        </div>
                      </div>

                      {/* Live Grace Lock Banner (Vehicle Tasks Only) */}
                      {!isCardAssetTask && isTaskGraceActive && (
                        <div className="px-3 py-2 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            <span>
                              {pickLang(lang, {
                                en: 'Grace period active — wait until timer expires before enforcement',
                                ar: 'مهلة السماح نشطة — انتظر انتهاء المهلة قبل اتخاذ إجراء مخالفة',
                              })}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                            {graceBadgeLabel}
                          </span>
                        </div>
                      )}

                      {/* Task-Specific Checklist */}
                      {task.taskChecklist && task.taskChecklist.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-sky-50/75 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/70">
                          <div className="flex flex-wrap gap-1.5">
                            {task.taskChecklist.map((step, sIdx) => (
                              <span
                                key={sIdx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-sky-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200"
                              >
                                <span className="w-3.5 h-3.5 rounded-full bg-[#0054A6] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                  {sIdx + 1}
                                </span>
                                <span>{step}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Location & Quick Navigation Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                          <MapPin className="w-4 h-4 text-[#0054A6] shrink-0" />
                          <span>
                            {task.zoneName} · {task.spaceId}
                          </span>
                        </span>

                        <div className="flex items-center gap-3">
                          {!isCardAssetTask && task.plate && (
                            <button
                              type="button"
                              onClick={() => {
                                setArchiveSearchPrefill(task.plate || '');
                                setTab('vehicles');
                              }}
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-bold hover:text-[#0054A6] hover:underline cursor-pointer"
                            >
                              <FileSearch className="w-3.5 h-3.5" />
                              <span>{pickLang(lang, { en: 'Full Case', ar: 'ملف الحالة' })}</span>
                            </button>
                          )}
                          <a
                            href={buildGoogleMapsDirectionsUrl(task.lat, task.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-bold hover:text-[#0054A6] hover:underline"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>{pickLang(lang, { en: 'Directions', ar: 'الاتجاهات' })}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      {/* Visual 4-Step Stage Progress Track */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {STAGE_ORDER.map((st, idx) => {
                          const completed = curStageIdx >= idx;
                          return (
                            <div key={st} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${completed ? 'bg-[#0054A6]' : 'bg-slate-200 dark:bg-slate-800'
                                  }`}
                              />
                              <div
                                className={`text-[10.5px] font-semibold truncate ${completed
                                  ? 'text-[#0054A6] dark:text-sky-400'
                                  : 'text-slate-400 dark:text-slate-500'
                                  }`}
                              >
                                {stageLabel(st)}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Smart Context-Aware Direct Task Action — Checks Asset/Camera/Obstruction BEFORE Vehicle */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {(() => {
                          const metaText = `${task.type || ''} ${task.taskActionType || ''} ${task.title || ''} ${task.description || ''}`;
                          const isAssetTask = /registered asset|inspect asset|kiosk|camera_sensor|camera_fault|camera sensor|solar|meter|barrier|signage|charger|operational\s*\/\s*damaged/i.test(metaText);
                          const isObstructionTask = !isAssetTask && /obstruction|clear obstruction|block/i.test(metaText);
                          const isPatrolTask =
                            !isAssetTask &&
                            !isObstructionTask &&
                            /site_patrol|patrol_sweep|patrol\s*&\s*slot\s*scan|slot\s*scan\s*reminder|AUTO-I-|PATROL-APPR-|PATROL-OVR-/i.test(
                              `${metaText} ${task.id || ''}`
                            ) &&
                            !task.plate;
                          const isGraceReinspect = !isAssetTask && !isObstructionTask && /grace|re-inspect/i.test(`${task.title || ''} ${task.id || ''}`);
                          const isVehicleTask =
                            !isAssetTask &&
                            !isObstructionTask &&
                            !isPatrolTask &&
                            Boolean(task.plate || /unpaid|pod|vehicle|overstay/i.test(metaText));

                          const buttonLabel = isAssetTask
                            ? pickLang(lang, { en: 'Inspect Asset', ar: 'فحص الأصل' })
                            : isObstructionTask
                              ? pickLang(lang, { en: 'Clear Obstruction', ar: 'إزالة العائق' })
                              : isPatrolTask
                                ? pickLang(lang, { en: 'Start Patrol Sweep', ar: 'بدء جولة التفتيش' })
                                : isPatrolTask
                                  ? task.stage === 'arrived'
                                    ? pickLang(lang, { en: 'Start Patrol Survey', ar: 'بدء مسح الدورية' })
                                    : pickLang(lang, { en: 'Start Patrol Survey (Arrive First)', ar: 'بدء مسح الدورية (اضغط وصول أولاً)' })
                                  : isGraceReinspect
                                  ? pickLang(lang, { en: 'Inspect Vehicle / Grace', ar: 'فحص المركبة / المهلة' })
                                  : isVehicleTask
                                    ? pickLang(lang, { en: 'Inspect Vehicle', ar: 'فحص المركبة' })
                                    : pickLang(lang, { en: 'Field Action', ar: 'إجراء ميداني' });

                          const buttonCls = isAssetTask
                            ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-105'
                            : isObstructionTask
                              ? 'bg-gradient-to-r from-amber-600 to-orange-600 hover:brightness-105'
                              : isVehicleTask
                                ? 'bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-105'
                                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105';

                          return (
                            <>
                              <button
                                type="button"
                                disabled={isPatrolTask && task.stage !== 'arrived'}
                                onClick={() => {
                                  if (isVehicleTask) {
                                    handleJumpToInspectTask(task);
                                  } else if (isPatrolTask) {
                                    if (task.stage !== 'arrived') {
                                      showToast(
                                        'err',
                                        pickLang(lang, {
                                          en: 'Please tap Accept → En Route → Arrived at location before starting slot scanning.',
                                          ar: 'يرجى الضغط على قبول ← انطلاق ← وصول للموقع قبل بدء مسح المواقف.',
                                        })
                                      );
                                      return;
                                    }
                                    const targetZone = zones.find((z) => z.id === task.zoneId);
                                    if (targetZone && targetZone.areaId) {
                                      setSelectedAreaId(targetZone.areaId);
                                    }
                                    if (targetZone) {
                                      setCheckZoneId(targetZone.id);
                                    }
                                    setWizardStatusPickerOpen(false);
                                    setPatrolWizardTask(task);
                                    setPatrolWizardIdx(0);
                                  } else {
                                    setClosingTask(task);
                                    setCloseOutcome('resolved');
                                    setCloseNote('');
                                    setClosePhoto('');
                                    setClosePhotos([]);
                                  }
                                }}
                                className={`flex-1 min-h-[44px] px-4 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shadow-xs ${
                                  isPatrolTask && task.stage !== 'arrived'
                                    ? 'bg-slate-400 dark:bg-slate-700 opacity-55 cursor-not-allowed'
                                    : `cursor-pointer ${buttonCls}`
                                }`}
                              >
                                {isVehicleTask ? (
                                  <ScanLine className="w-4 h-4" />
                                ) : isAssetTask ? (
                                  <Camera className="w-4 h-4" />
                                ) : (
                                  <Wrench className="w-4 h-4" />
                                )}
                                <span>{buttonLabel}</span>
                              </button>
                            </>
                          );
                        })()}
                        {nextStage && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceStage(task.id, nextStage)}
                            className="min-h-[44px] px-3.5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-[#0054A6] dark:text-sky-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {nextStage === 'accepted'
                              ? pickLang(lang, { en: 'Accept', ar: 'قبول' })
                              : nextStage === 'en_route'
                                ? pickLang(lang, { en: 'En Route', ar: 'انطلاق' })
                                : pickLang(lang, { en: 'Arrived', ar: 'وصول' })}
                          </button>
                        )}
                        {isTaskGraceActive && (
                          <span className="min-h-[44px] px-3.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{pickLang(lang, { en: 'Waiting Grace', ar: 'انتظار المهلة' })}</span>
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* ===================== TAB 2: SMART TABLET/MOBILE PLATE SCAN WORKSTATION (HOME) ===================== */}
          {tab === 'check' && (
            <div className="space-y-3.5">
              {/* Tablet & Field Quick-Action Command Deck (Home Screen — Patrol Driver & On-Foot Inspector) */}
              <div className="rounded-2xl bg-gradient-to-br from-[#0F2942] via-[#0B3B6B] to-[#0054A6] text-white p-4 shadow-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-sky-200">
                      {pickLang(lang, {
                        en: 'Field Command Deck · Tablet & Patrol Ready',
                        ar: 'لوحة الميدان السريعة · مناسبة للتابلت والدورية',
                      })}
                    </div>
                    <div className="text-base font-black truncate mt-0.5">
                      {activeAssignedArea?.name || selectedAreaId || (lang === 'ar' ? 'جميع المناطق' : 'Assigned Sector')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => setTab('tasks')}
                      className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 cursor-pointer"
                    >
                      {myTasks.length} {lang === 'ar' ? 'مهام' : 'Tasks'}
                    </button>
                    <span className="px-2.5 py-1 rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-100">
                      {sortedFollowUps.length} {lang === 'ar' ? 'مهلة نشطة' : 'Grace'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-rose-500/30 border border-rose-300/40 text-rose-100">
                      {returnedCases.length} {lang === 'ar' ? 'مُعادة' : 'Returned'}
                    </span>
                  </div>
                </div>

                {/* Big Glove/Tablet-Friendly Touch Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setScanPopupOpen(true)}
                    className="min-h-[54px] rounded-2xl bg-white text-[#0F2942] hover:bg-sky-50 font-black text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all active:scale-95"
                  >
                    <ScanLine className="w-4.5 h-4.5 text-[#0054A6]" />
                    <span>{lang === 'ar' ? 'مسح لوحة' : 'Scan Plate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('grace')}
                    className="min-h-[54px] rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all active:scale-95"
                  >
                    <Clock className="w-4.5 h-4.5" />
                    <span>{lang === 'ar' ? `المهلة (${followUps.length})` : `Grace (${followUps.length})`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('vehicles')}
                    className="min-h-[54px] rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95"
                  >
                    <Car className="w-4.5 h-4.5 text-sky-200" />
                    <span>{lang === 'ar' ? 'المركبات' : 'Area Vehicles'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('history')}
                    className="min-h-[54px] rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95"
                  >
                    <ClipboardList className="w-4.5 h-4.5 text-emerald-300" />
                    <span>{lang === 'ar' ? 'سجل الوردية' : 'Shift Log'}</span>
                  </button>
                </div>
              </div>

              {/* Geofence View-Only Banner (Shown when outside 2 km of non-Moscow assigned area) */}
              {isViewOnlyMode && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Lock className="w-4.5 h-4.5 text-amber-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                        {pickLang(lang, {
                          en: 'View-Only Mode — Outside Assigned Parking Area (2 km Geofence)',
                          ar: 'وضع العرض فقط — خارج نطاق 2 كم من منطقة المواقف المخصصة',
                        })}
                      </div>
                      <div className="text-[11px] text-amber-800 dark:text-amber-300">
                        {pickLang(lang, {
                          en: `You can view tasks, map & instructions, but inspection/inquiry is locked until you are within 2 km of ${activeAssignedArea?.name || 'the area'}${geofence.distanceMeters !== null ? ` (currently ${(geofence.distanceMeters / 1000).toFixed(2)} km away)` : ''}.`,
                          ar: `يمكنك استعراض المهام والخريطة فقط؛ التفتيش والاستعلام مغلق حتى تتواجد ضمن 2 كم من ${activeAssignedArea?.nameAr || activeAssignedArea?.name || 'المنطقة'}.`,
                        })}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={requestGpsLocation}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'Re-Check GPS', ar: 'تحديث الموقع' })}</span>
                  </button>
                </div>
              )}

              {/* Parking Area Selector + Compact Live Map / Organized Slots Switcher */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
                <div className="px-3.5 py-2.5 space-y-1.5 bg-gradient-to-r from-sky-50/80 via-white to-white dark:from-slate-800/70 dark:via-slate-900 dark:to-slate-900">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0054A6] dark:text-sky-400">
                    {pickLang(lang, { en: 'Assigned Parking Area', ar: 'منطقة المواقف الميدانية' })}
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0 flex-1 max-w-md">
                      <Icon3DParkingPin className="w-7 h-7 shrink-0 drop-shadow-xs" />
                      <div className="relative group flex-1 min-w-0">
                        <select
                          value={selectedAreaId}
                          onChange={(e) => setSelectedAreaId(e.target.value)}
                          className="w-full h-[38px] appearance-none ps-3 pe-8 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-[#0054A6]/60 focus:border-[#0054A6] text-xs font-extrabold text-slate-900 dark:text-white transition-all cursor-pointer outline-none truncate"
                        >
                          {parkingAreas.map((area) => (
                            <option key={area.id} value={area.id}>
                              {area.code} — {isRtl && area.nameAr ? area.nameAr : area.name}
                            </option>
                          ))}
                          <option value="ALL">
                            {pickLang(lang, { en: 'All Parking Areas', ar: 'جميع مناطق المواقف' })}
                          </option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5 w-4 h-4 text-slate-400 group-hover:text-[#0054A6]" />
                      </div>
                    </div>

                    {/* Smooth Switcher: Live Map <-> Organized Slots Boxes (Pixel-aligned h-[38px]) */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center h-[38px] p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => {
                            setAreaViewMode('map');
                            setShowAreaMap(true);
                          }}
                          className={`h-full px-3 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${showAreaMap && areaViewMode === 'map'
                            ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-400 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                            }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{pickLang(lang, { en: 'Map', ar: 'الخريطة' })}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAreaViewMode('slots');
                            setShowAreaMap(true);
                          }}
                          className={`h-full px-3 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${showAreaMap && areaViewMode === 'slots'
                            ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-400 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                            }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span>{pickLang(lang, { en: 'Slots Grid', ar: 'شبكة المواقف' })}</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAreaMap((v) => !v)}
                        className="h-[38px] w-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                        aria-label="Toggle map container"
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform ${showAreaMap ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>
                </div>

                {showAreaMap && zonesInSelectedArea.length > 0 && (
                  <div id="inspector-area-map-card" className="border-t border-slate-100 dark:border-slate-800">
                    {areaViewMode === 'map' ? (
                      <div className="relative h-[215px] sm:h-[250px] w-full overflow-hidden">
                        <YandexGeoNetworkMap
                          key={`${selectedAreaId}-${zonesInSelectedArea.length}`}
                          zones={zonesInSelectedArea}
                          spaces={spacesInSelectedArea}
                          entities={[]}
                          focusedZoneId={checkZoneId || 'ALL'}
                          highlightedSpaceId={locatedSpaceId}
                          layersTopOffsetPx={10}
                          onSelectZone={(zId) => setCheckZoneId(zId)}
                          onSelectSpace={(spId) => {
                            const matched = spacesInSelectedArea.find((s) => s.id === spId || s.code === spId);
                            if (matched) {
                              setLocatedSpaceId(matched.id);
                              setSlotPopupSpace(matched);
                            }
                          }}
                          lang={lang}
                          className="w-full h-full"
                        />
                      </div>
                    ) : (
                      <InspectorOrganizedSlotsGrid
                        spaces={spacesInSelectedArea}
                        selectedSpaceId={checkSpaceId}
                        lang={lang}
                        onSelectSlot={(sp) => setSlotPopupSpace(sp)}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Pre-Scan Task Mode Selector + Clean Centered Smart Scan Launcher */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    {pickLang(lang, {
                      en: 'Select Scan Mode Before Scanning',
                      ar: 'حدد نوع المهمة قبل المسح (Scan)',
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScanTaskMode('inquiry')}
                      className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                        scanTaskMode === 'inquiry'
                          ? 'bg-sky-50 dark:bg-sky-950/40 border-[#0054A6] ring-2 ring-[#0054A6]/20'
                          : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F2942] dark:text-white">
                        <Search className="w-3.5 h-3.5 text-[#0054A6] shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, { en: 'Parking Inquiry', ar: 'تفتيش واستعلام' })}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {pickLang(lang, {
                          en: 'Check payment/permit & auto-grace',
                          ar: 'التحقق من الدفع وفترة السماح',
                        })}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanTaskMode('direct_violation')}
                      className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                        scanTaskMode === 'direct_violation'
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-600 ring-2 ring-rose-500/20'
                          : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-rose-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, { en: 'Direct Violation', ar: 'مخالفات مباشرة' })}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {pickLang(lang, {
                          en: 'Scan & issue violation directly',
                          ar: 'تصوير المركبة ومخالفتها مباشرة',
                        })}
                      </div>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isViewOnlyMode}
                  onClick={() => {
                    resetForNextVehicle();
                    setScanPopupOpen(true);
                  }}
                  className={`group relative overflow-hidden w-full p-4 rounded-2xl hover:brightness-110 active:scale-[0.99] text-white shadow-lg ring-2 focus:outline-none focus:ring-4 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all ${
                    scanTaskMode === 'direct_violation'
                      ? 'bg-gradient-to-r from-rose-700 via-red-600 to-rose-600 shadow-rose-600/25 ring-rose-500/20 hover:ring-rose-400/50 focus:ring-rose-400/40'
                      : 'bg-gradient-to-r from-[#0B2239] via-[#0054A6] to-[#0E7490] shadow-[#0054A6]/25 ring-[#0054A6]/20 hover:ring-sky-400/50 focus:ring-sky-400/40'
                  }`}
                >
                  <div className="pointer-events-none absolute -end-8 -top-8 w-28 h-28 rounded-full bg-emerald-400/20 blur-2xl group-hover:bg-emerald-300/30 transition-colors" />
                  <div className="relative flex items-center gap-3.5 min-w-0 text-start">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs flex items-center justify-center shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                      <Icon3DCameraLens className="w-8 h-8 drop-shadow-sm" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2">
                        <span>
                          {scanTaskMode === 'direct_violation'
                            ? pickLang(lang, { en: 'Scan for Direct Violation', ar: 'مسح لمخالفة مباشرة' })
                            : pickLang(lang, { en: 'Scan Vehicle & Plate', ar: 'مسح المركبة واللوحة' })}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/20 border border-white/30 text-white text-[9.5px] font-mono font-extrabold uppercase">
                          ANPR
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-white/85 truncate">
                        {scanTaskMode === 'direct_violation'
                          ? pickLang(lang, {
                              en: 'Capture evidence photo, auto-read plate & issue violation directly',
                              ar: 'تصوير المخالفة، قراءة اللوحة وإصدار المخالفة مباشرة',
                            })
                          : pickLang(lang, {
                              en: 'Open smart popup · Photo, auto-read UAE plate & verify',
                              ar: 'فتح النافذة الذكية · الصورة والقراءة التلقائية والتحقق',
                            })}
                      </div>
                    </div>
                  </div>
                  <span className="relative px-3.5 py-2 rounded-xl bg-white text-[#0F2942] text-xs font-extrabold shadow-xs shrink-0 group-hover:bg-emerald-300 transition-colors">
                    {pickLang(lang, { en: 'Scan', ar: 'مسح' })}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ===================== TAB 2: AREA-SCOPED REAL VEHICLES GRID ===================== */}
          {tab === 'vehicles' && (
            <InspectorVehiclesArchiveView
              key={archiveSearchPrefill}
              lang={lang}
              records={vehicleArchive}
              customerPaidSessions={customerPaidSessions}
              areaCases={areaCases}
              spaces={spaces}
              zones={zones}
              parkingAreas={parkingAreas}
              selectedAreaId={selectedAreaId}
              onChangeAreaId={setSelectedAreaId}
              followUps={followUps}
              recentCitations={recentCitations}
              returnedCases={returnedCases}
              observedVehicles={observedVehicles}
              myTasks={myTasks}
              notifications={inspectorNotifications}
              nowMs={nowMs}
              busy={busy}
              initialSearch={archiveSearchPrefill}
              onRefresh={() => {
                void loadFieldState();
              }}
              onClearFollowUp={(id) => {
                openClearObservationModal(id);
              }}
              onReinspectVehicle={(rec) => {
                if (rec.plate) {
                  const parsed = parseUaePlate(rec.plate);
                  setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
                  setPlateCode(parsed.categoryOrCode || '');
                  setPlateNumber(parsed.number !== '—' ? parsed.number : '');
                }
                if (rec.zoneId) setCheckZoneId(rec.zoneId);
                if (rec.spaceId) setCheckSpaceId(rec.spaceId);
                if (
                  rec.spaceType === 'Standard' ||
                  rec.spaceType === 'POD' ||
                  rec.spaceType === 'EV' ||
                  rec.spaceType === 'Restricted'
                ) {
                  setCheckSpaceType(rec.spaceType);
                }
                setRawFinePhoto('');
                setFinePhotoCapturedAt('');
                setFinePhoto('');
                if (rec.followUpId) {
                  setReinspectFollowUpId(rec.followUpId);
                  setReinspectPresence('');
                } else {
                  setReinspectFollowUpId(null);
                  setReinspectPresence('');
                }
                if (rec.openViolationPanel) {
                  setProposePanelOpen(true);
                  setCheckResult(null);
                  setLastVerifiedKey('');
                  setTab('check');
                  return;
                }
                setProposePanelOpen(false);
                if (rec.plate) {
                  void runPlateComplianceCheck(rec.plate, {
                    zoneId: rec.zoneId,
                    spaceId: rec.spaceId,
                    spaceType: rec.spaceType,
                    openFollowUp: false,
                  });
                } else {
                  setCheckResult(null);
                  setLastVerifiedKey('');
                  setTab('check');
                }
              }}
            />
          )}

          {/* ===================== TAB 3: DEDICATED GRACE PERIOD FOLLOW-UP ===================== */}
          {tab === 'grace' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <Icon3DClockGrace className="w-9 h-9 shrink-0" />
                  <h1 className="text-base font-extrabold text-[#0F2942] dark:text-white">
                    {pickLang(lang, { en: 'Grace Period Follow-Up', ar: 'متابعة مهلة السماح' })}
                  </h1>
                </div>
                <span className="font-mono text-sm font-extrabold px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 tabular-nums">
                  {sortedFollowUps.length}
                </span>
              </div>

              {sortedFollowUps.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
                  <Icon3DShieldCheck className="w-12 h-12 mx-auto" />
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {pickLang(lang, { en: 'No active grace timers', ar: 'لا توجد مهلات متابعة نشطة حالياً' })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sortedFollowUps.map((fu) => {
                    const cd = formatGraceCountdown(fu.dueAt, nowMs);
                    const expired = cd.remainingSec <= 0;
                    const matchedSp =
                      spaces.find(
                        (s) =>
                          (s.code === fu.spaceId || s.id === fu.spaceId) &&
                          (!fu.zoneId || s.zoneId === fu.zoneId)
                      ) || spaces.find((s) => s.code === fu.spaceId);
                    const matchedZone = zones.find((z) => z.id === fu.zoneId);
                    const destLat = matchedSp?.lat ?? matchedZone?.lat ?? activeAssignedArea?.lat;
                    const destLng = matchedSp?.lng ?? matchedZone?.lng ?? activeAssignedArea?.lng;
                    return (
                      <div
                        key={fu.id}
                        className={`p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 border-s-4 shadow-2xs space-y-2.5 ${
                          expired ? 'border-s-rose-500' : 'border-s-amber-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {fu.initialPhotoUrl ? (
                              <img
                                src={fu.initialPhotoUrl}
                                alt={fu.plate}
                                className="w-12 h-10 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-950"
                              />
                            ) : (
                              <div className="w-12 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                                <Camera className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                                  {fu.plate}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[9.5px] font-bold text-slate-500 dark:text-slate-400">
                                  {fu.zoneId} · {fu.spaceId}
                                </span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 truncate">
                                {fu.caseId || fu.id}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-1 rounded-lg font-mono text-xs font-black tabular-nums shrink-0 ${
                              expired
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {expired ? pickLang(lang, { en: 'Ready', ar: 'جاهز' }) : cd.label}
                          </span>
                        </div>

                        <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-1000 ${expired ? 'bg-rose-500' : 'bg-amber-500'}`}
                            style={{ width: `${expired ? 100 : cd.pctRemaining}%` }}
                          />
                        </div>

                        {/* Single Compact Action Row */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = parseUaePlate(fu.plate);
                              setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
                              setPlateCode(parsed.categoryOrCode || '');
                              setPlateNumber(parsed.number !== '—' ? parsed.number : '');
                              setCheckZoneId(fu.zoneId);
                              setCheckSpaceId(fu.spaceId);
                              setCheckedCaseId(fu.caseId || fu.id);
                              setReinspectFollowUpId(fu.id);
                              setReinspectPresence('');
                              setRawFinePhoto('');
                              setFinePhotoCapturedAt('');
                              setFinePhoto('');
                              setCheckResult(null);
                              void runPlateComplianceCheck(fu.plate, {
                                zoneId: fu.zoneId,
                                spaceId: fu.spaceId,
                                openFollowUp: false,
                              });
                            }}
                            className="flex-1 h-9 px-3 rounded-xl bg-[#0B2239] hover:bg-[#0054A6] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <ScanLine className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{pickLang(lang, { en: 'Re-Inspect', ar: 'إعادة فحص' })}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (matchedZone?.areaId) setSelectedAreaId(matchedZone.areaId);
                              setCheckZoneId(fu.zoneId);
                              setCheckSpaceId(fu.spaceId);
                              setLocatedSpaceId(matchedSp?.id || fu.spaceId);
                              setAreaViewMode('map');
                              setShowAreaMap(true);
                              setTab('check');
                              setTimeout(() => {
                                document
                                  .getElementById('inspector-area-map-card')
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 120);
                            }}
                            title={pickLang(lang, { en: 'Locate on Map', ar: 'الموقع على الخريطة' })}
                            className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-sky-100 dark:bg-slate-800 dark:hover:bg-sky-950/60 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                            <span className="hidden sm:inline">{pickLang(lang, { en: 'Map', ar: 'خريطة' })}</span>
                          </button>

                          {typeof destLat === 'number' && typeof destLng === 'number' && (
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=walking`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={pickLang(lang, { en: 'Directions', ar: 'التوجيه' })}
                              className="w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                            </a>
                          )}

                          <button
                            type="button"
                            disabled={busy || isViewOnlyMode}
                            onClick={() => openClearObservationModal(fu)}
                            title={pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}
                            className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 text-slate-500 dark:text-slate-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40 shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{pickLang(lang, { en: 'Clear', ar: 'إغلاق' })}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 5: SHIFT LOG — APPROVED, REJECTED & PENDING VIOLATIONS ===================== */}
          {tab === 'history' && (() => {
            const approvedCitations = recentCitations.filter((c) => c.stage === 'confirmed');
            const rejectedCitations = recentCitations.filter((c) => c.stage === 'rejected');
            const pendingCitations = recentCitations.filter(
              (c) => c.stage !== 'confirmed' && c.stage !== 'rejected'
            );
            const statusFilteredCitations =
              logFilter === 'approved'
                ? approvedCitations
                : logFilter === 'rejected'
                  ? rejectedCitations
                  : logFilter === 'pending'
                    ? pendingCitations
                    : logFilter === 'tasks' || logFilter === 'scans'
                      ? []
                      : recentCitations;
            const visibleCitations =
              logViolationTypeFilter === 'ALL'
                ? statusFilteredCitations
                : statusFilteredCitations.filter((c) => c.violationType === logViolationTypeFilter);
            const showTasks = (logFilter === 'all' || logFilter === 'tasks') && logViolationTypeFilter === 'ALL';
            const showSlotScans = logFilter === 'scans';
            const scanPageSize = 10;
            const totalScanPages = Math.max(1, Math.ceil(slotScanLogs.length / scanPageSize));
            const safeScanPage = Math.min(scanLogPage, totalScanPages - 1);
            const pagedSlotScans = slotScanLogs.slice(
              safeScanPage * scanPageSize,
              (safeScanPage + 1) * scanPageSize
            );
            const violationTypeList: InspectionCase['violationType'][] = [
              'Non-payment',
              'Overstay',
              'POD misuse',
              'EV non-charging',
              'Restricted zone',
              'Double parking',
            ];

            return (
              <div className="space-y-3">
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 space-y-2.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-base font-extrabold text-[#0F2942] dark:text-white tracking-tight">
                      {pickLang(lang, {
                        en: 'Shift Log',
                        ar: 'سجل المناوبة',
                      })}
                    </h1>

                    {/* Compact 2-Pill Switcher: Cases vs Slot Scans */}
                    <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLogFilter('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${logFilter !== 'scans'
                          ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-400 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300'
                          }`}
                      >
                        {pickLang(lang, { en: 'Cases', ar: 'الحالات' })} ({recentCitations.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setLogFilter('tasks')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${logFilter === 'tasks'
                          ? 'bg-[#0F2942] text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300'
                          }`}
                      >
                        {pickLang(lang, { en: 'Tasks Log', ar: 'سجل المهام' })} ({myTasks.length + myHistory.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLogFilter('scans');
                          setScanLogPage(0);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${logFilter === 'scans'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300'
                          }`}
                      >
                        {pickLang(lang, { en: 'Scans', ar: 'المسح' })} ({slotScanLogs.length})
                      </button>
                    </div>
                  </div>

                  {/* Single-Row Compact Inline Filters */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <select
                        aria-label={pickLang(lang, { en: 'Audit Status', ar: 'حالة التدقيق' })}
                        value={logFilter}
                        onChange={(e) =>
                          setLogFilter(e.target.value as 'all' | 'approved' | 'rejected' | 'pending' | 'tasks' | 'scans')
                        }
                        className="w-full h-9 appearance-none ps-2.5 pe-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11.5px] font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
                      >
                        <option value="all">
                          {pickLang(lang, { en: 'All', ar: 'الكل' })} (
                          {recentCitations.length + slotScanLogs.length + myHistory.length})
                        </option>
                        <option value="approved">
                          {pickLang(lang, { en: 'Approved', ar: 'معتمدة' })} ({approvedCitations.length})
                        </option>
                        <option value="rejected">
                          {pickLang(lang, { en: 'Rejected', ar: 'مرفوضة' })} ({rejectedCitations.length})
                        </option>
                        <option value="pending">
                          {pickLang(lang, { en: 'Under Review', ar: 'قيد المراجعة' })} ({pendingCitations.length})
                        </option>
                        <option value="tasks">
                          {pickLang(lang, { en: 'Closed Tasks', ar: 'مهام مغلقة' })} ({myHistory.length})
                        </option>
                        <option value="scans">
                          {pickLang(lang, { en: 'Slot Scans', ar: 'مسح المواقف' })} ({slotScanLogs.length})
                        </option>
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400" />
                    </div>

                    {logFilter !== 'tasks' && (
                      <div className="relative">
                        <select
                          aria-label={pickLang(lang, { en: 'Violation Type', ar: 'نوع المخالفة' })}
                          value={logViolationTypeFilter}
                          onChange={(e) =>
                            setLogViolationTypeFilter(e.target.value as 'ALL' | InspectionCase['violationType'])
                          }
                          className="w-full h-9 appearance-none ps-2.5 pe-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11.5px] font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
                        >
                          <option value="ALL">
                            {pickLang(lang, { en: 'All Violations', ar: 'كل المخالفات' })} (
                            {statusFilteredCitations.length})
                          </option>
                          {violationTypeList.map((vt) => {
                            const vtCount = statusFilteredCitations.filter((c) => c.violationType === vt).length;
                            return (
                              <option key={vt} value={vt}>
                                {vt} ({vtCount})
                              </option>
                            );
                          })}
                        </select>
                        <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Dedicated Paginated Table Grid for Inspected Slot Scans */}
                {showSlotScans && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-[#0F2942] dark:text-white">
                        {pickLang(lang, {
                          en: `Inspected Slot Scans Log (${slotScanLogs.length})`,
                          ar: `جدول المواقف التي تم فحصها (${slotScanLogs.length})`,
                        })}
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">
                        {pickLang(lang, { en: 'Page', ar: 'صفحة' })} {safeScanPage + 1} / {totalScanPages}
                      </span>
                    </div>

                    {pagedSlotScans.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        {pickLang(lang, {
                          en: 'No slot scans recorded yet. Tap any slot on the Map or Slots Grid and click "Mark Scanned".',
                          ar: 'لم يتم تسجيل أي فحص مواقف بعد.',
                        })}
                      </div>
                    ) : (
                      <>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[10.5px] font-extrabold uppercase text-slate-500">
                                <th className="py-2.5 px-3 text-start">{pickLang(lang, { en: 'Slot', ar: 'الموقف' })}</th>
                                <th className="py-2.5 px-3 text-start">{pickLang(lang, { en: 'Type', ar: 'النوع' })}</th>
                                <th className="py-2.5 px-3 text-start">{pickLang(lang, { en: 'Status', ar: 'الحالة' })}</th>
                                <th className="py-2.5 px-3 text-start">{pickLang(lang, { en: 'Location', ar: 'الموقع' })}</th>
                                <th className="py-2.5 px-3 text-start">GPS</th>
                                <th className="py-2.5 px-3 text-start">{pickLang(lang, { en: 'Inspector', ar: 'المفتش' })}</th>
                                <th className="py-2.5 px-3 text-end">{pickLang(lang, { en: 'Date & Time', ar: 'التاريخ والوقت' })}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {pagedSlotScans.map((sc) => (
                                <tr key={sc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                  <td className="py-2.5 px-3 font-mono font-extrabold text-[#0F2942] dark:text-white">
                                    {sc.spaceId}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{sc.spaceType}</td>
                                  <td className="py-2.5 px-3">
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-extrabold uppercase">
                                      {sc.slotStatus}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 font-semibold">
                                    {sc.areaName || sc.areaId || 'Area'} · {sc.zoneCode || sc.zoneId}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-[10.5px] text-slate-500">
                                    {typeof sc.lat === 'number' && typeof sc.lng === 'number'
                                      ? `${sc.lat.toFixed(5)}, ${sc.lng.toFixed(5)}`
                                      : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                    {sc.inspectorId}
                                  </td>
                                  <td className="py-2.5 px-3 text-end font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                    {new Date(sc.scannedAt).toLocaleString()}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Clean Previous / Next Pagination Footer */}
                        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-900">
                          <span className="text-[11px] text-slate-500">
                            {pickLang(lang, {
                              en: `Showing ${safeScanPage * scanPageSize + 1}–${Math.min((safeScanPage + 1) * scanPageSize, slotScanLogs.length)} of ${slotScanLogs.length}`,
                              ar: `عرض ${safeScanPage * scanPageSize + 1}–${Math.min((safeScanPage + 1) * scanPageSize, slotScanLogs.length)} من ${slotScanLogs.length}`,
                            })}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={safeScanPage <= 0}
                              onClick={() => setScanLogPage((p) => Math.max(0, p - 1))}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {pickLang(lang, { en: 'Previous', ar: 'السابق' })}
                            </button>
                            <button
                              type="button"
                              disabled={safeScanPage >= totalScanPages - 1}
                              onClick={() => setScanLogPage((p) => Math.min(totalScanPages - 1, p + 1))}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {pickLang(lang, { en: 'Next', ar: 'التالي' })}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Field Citations Grid — Exact Match to Area Vehicles Card Style */}
                {visibleCitations.length > 0 && (
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                    {visibleCitations.map((c) => {
                      const isRejected = c.stage === 'rejected';
                      const isApproved = c.stage === 'confirmed';
                      const settled = c.settlementStatus && c.settlementStatus !== 'unpaid';
                      const photoUrl = c.initialObservation?.imageUrl || c.repeatObservation?.imageUrl;
                      const photoCount =
                        (c.initialObservation?.imageUrl ? 1 : 0) +
                        (c.repeatObservation?.imageUrl &&
                        c.repeatObservation.imageUrl !== c.initialObservation?.imageUrl
                          ? 1
                          : 0);
                      const rawTimestamp =
                        c.decisionAt || c.repeatObservation?.timestamp || c.initialObservation?.timestamp;
                      const uaeTimestamp = rawTimestamp
                        ? new Date(rawTimestamp).toLocaleString(lang === 'ar' ? 'ar-AE' : 'en-GB', {
                            timeZone: 'Asia/Dubai',
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      const borderCls = isRejected
                        ? 'border-slate-200 dark:border-slate-800'
                        : isApproved
                          ? 'border-emerald-200/90 dark:border-emerald-800/70'
                          : 'border-amber-200/90 dark:border-amber-800/70';
                      const statusPillCls = isRejected
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        : isApproved
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300';
                      const statusLabel = isRejected
                        ? pickLang(lang, { en: 'Rejected', ar: 'مرفوضة' })
                        : isApproved
                          ? settled
                            ? c.settlementStatus === 'waived'
                              ? pickLang(lang, { en: 'Waived', ar: 'معفاة' })
                              : pickLang(lang, { en: 'Paid', ar: 'مدفوعة' })
                            : pickLang(lang, { en: 'Approved', ar: 'معتمدة' })
                          : c.stage === 'disputed'
                            ? pickLang(lang, { en: 'Disputed', ar: 'معترض' })
                            : c.stage === 'returned'
                              ? pickLang(lang, { en: 'Returned', ar: 'مُعادة' })
                              : pickLang(lang, { en: 'Under Review', ar: 'مراجعة' });
                      return (
                        <div
                          key={c.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedLogCase(c)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedLogCase(c);
                            }
                          }}
                          className={`group text-start bg-white dark:bg-slate-900 rounded-2xl p-2.5 border ${borderCls} hover:border-[#0054A6] hover:shadow-md active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between gap-2`}
                        >
                          <div className="space-y-2">
                            {/* Top Row: Status Pill + Case ID / Photo Count */}
                            <div className="flex items-center justify-between gap-1.5">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold truncate ${statusPillCls}`}>
                                {statusLabel}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {photoCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-400">
                                    <Camera className="w-3 h-3" />
                                    {photoCount}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Plate + Compact Thumbnail Row (Exact Match to Area Vehicles) */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <UaeLicensePlate plate={c.plate} size="sm" />
                                <div className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                                  {c.zoneId} · {c.spaceId}
                                </div>
                              </div>
                              {photoUrl && (
                                <img
                                  src={photoUrl}
                                  alt={`Evidence ${c.id}`}
                                  className="w-14 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-950 shrink-0"
                                />
                              )}
                            </div>

                            {/* Violation Type + AED */}
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 font-extrabold text-[10px] truncate">
                                {c.violationType}
                              </span>
                              {!isRejected && (
                                <span className="shrink-0 font-mono text-[10.5px] font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                                  AED {c.fineAed}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Compact Footer: Case ID + UAE Time */}
                          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[9.5px] font-mono text-slate-400">
                            <span className="truncate font-bold text-[#0054A6] dark:text-sky-400">{c.id}</span>
                            {uaeTimestamp && <span className="shrink-0">{uaeTimestamp}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Empty State for Selected Violation Filter */}
                {logFilter !== 'tasks' && visibleCitations.length === 0 && (logFilter !== 'all' || myHistory.length === 0) && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500">
                    {logFilter === 'approved'
                      ? pickLang(lang, { en: 'No approved/confirmed violations yet.', ar: 'لا توجد مخالفات معتمدة من العمليات بعد.' })
                      : logFilter === 'rejected'
                        ? pickLang(lang, { en: 'No rejected violation proposals.', ar: 'لا توجد مخالفات مرفوضة.' })
                        : logFilter === 'pending'
                          ? pickLang(lang, { en: 'No violations currently under review.', ar: 'لا توجد مخالفات قيد المراجعة حالياً.' })
                          : pickLang(lang, { en: 'No completed tasks or field citations yet today.', ar: 'لا توجد مهام مغلقة أو مخالفات ميدانية بعد اليوم.' })}
                  </div>
                )}

                {/* Complete Tasks Log (Active + Closed Operations Tasks) */}
                {showTasks && (myTasks.length > 0 || myHistory.length > 0) && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        {pickLang(lang, { en: 'Tasks Log — Complete History', ar: 'سجل المهام — السجل الكامل' })}
                      </div>
                      <span className="text-[10.5px] font-mono font-bold text-slate-500">
                        {myTasks.length} {pickLang(lang, { en: 'active', ar: 'نشطة' })} · {myHistory.length} {pickLang(lang, { en: 'closed', ar: 'مغلقة' })}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {myTasks.map((t) => (
                        <div
                          key={`active-${t.id}`}
                          className="bg-white dark:bg-slate-900 rounded-2xl p-2.5 border border-sky-200/90 dark:border-sky-800/70 flex flex-col justify-between gap-2 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-[#0054A6] dark:text-sky-300 text-[10px] font-extrabold capitalize">
                              {(t.stage || t.status || 'dispatched').replace('_', ' ')}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-[#0054A6] dark:text-sky-400 truncate">
                              {t.id}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                              {isRtl ? t.titleAr : t.title}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              {t.zoneId} · {t.spaceId || '—'}
                            </div>
                          </div>
                          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[9.5px] font-mono text-slate-400">
                            {t.createdAt
                              ? new Date(t.createdAt).toLocaleString(lang === 'ar' ? 'ar-AE' : 'en-GB', {
                                  timeZone: 'Asia/Dubai',
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </div>
                        </div>
                      ))}
                      {myHistory.map((item) => {
                        const closedStamp = item.closedAt
                          ? new Date(item.closedAt).toLocaleString(lang === 'ar' ? 'ar-AE' : 'en-GB', {
                              timeZone: 'Asia/Dubai',
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                        return (
                          <div
                            key={item.id}
                            className="overflow-hidden bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 border-s-4 border-s-emerald-500 flex flex-col justify-between shadow-sm hover:shadow-md transition-all"
                          >
                            <div className="px-3 py-2.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 bg-emerald-50/70 dark:bg-emerald-950/30">
                              <span className="font-mono text-[10px] font-black text-[#0F2942] dark:text-sky-300 truncate">
                                {item.id}
                              </span>
                              <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-extrabold capitalize">
                                {(item.outcome || 'resolved').replace('_', ' ')}
                              </span>
                            </div>
                            <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                              <div className="space-y-1.5">
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                                  {isRtl ? item.titleAr : item.title}
                                </div>
                                {item.closeNote && (
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{item.closeNote}</p>
                                )}
                                {item.closePhotoUrl && (
                                  <img
                                    src={item.closePhotoUrl}
                                    alt="Site closure proof"
                                    className="w-full h-24 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                                  />
                                )}
                              </div>
                              {closedStamp && (
                                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[9.5px] font-mono text-slate-400">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    <span>{closedStamp}</span>
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      </main>

      {/* Close Task / Field Action Floating Bottom Sheet (Side Margins + Smooth Slide-Up Animation) */}
      {closingTask && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setClosingTask(null)}
        >
          <form
            onSubmit={handleCloseTask}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-2xl space-y-3.5 animate-in slide-in-from-bottom-10 fade-in duration-300 ease-out"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            {(() => {
              const meta = `${closingTask.type || ''} ${closingTask.taskActionType || ''} ${closingTask.title || ''} ${closingTask.description || ''}`;
              const isAssetModal = /registered asset|inspect asset|kiosk|camera_sensor|camera_fault|camera sensor|solar|meter|barrier|signage|charger|operational\s*\/\s*damaged/i.test(meta);
              const isObstructionModal = !isAssetModal && /obstruction|clear obstruction|block/i.test(meta);
              const modalHeading = isAssetModal
                ? pickLang(lang, { en: `Asset Inspection · ${closingTask.id}`, ar: `فحص الأصل · ${closingTask.id}` })
                : isObstructionModal
                  ? pickLang(lang, { en: `Obstruction Report · ${closingTask.id}`, ar: `تقرير العائق · ${closingTask.id}` })
                  : pickLang(lang, { en: `Close Task · ${closingTask.id}`, ar: `إغلاق المهمة · ${closingTask.id}` });
              const outcomeLabel = isAssetModal
                ? pickLang(lang, { en: 'Asset Condition Status', ar: 'حالة الأصل الميدانية' })
                : isObstructionModal
                  ? pickLang(lang, { en: 'Obstruction Outcome', ar: 'نتيجة معالجة العائق' })
                  : pickLang(lang, { en: 'Resolution Outcome', ar: 'نتيجة المعالجة' });

              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold text-[#0F2942] dark:text-white">
                      {modalHeading}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setClosingTask(null)}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                      aria-label="Close modal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      {outcomeLabel}
                    </label>
                    <div className="relative group">
                      <select
                        value={isAssetModal && closeOutcome === 'fine_issued' ? 'resolved' : closeOutcome}
                        onChange={(e) => setCloseOutcome(e.target.value as IncidentOutcome)}
                        className="w-full min-h-[44px] appearance-none ps-3.5 pe-9 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-[#0054A6]/60 focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 shadow-2xs text-xs font-bold text-slate-900 dark:text-white transition-all cursor-pointer outline-none"
                      >
                        {isAssetModal ? (
                          <>
                            <option value="resolved">{pickLang(lang, { en: 'Operational — Working Normally', ar: 'يعمل بشكل سليم (Operational)' })}</option>
                            <option value="escalated">{pickLang(lang, { en: 'Damaged — Needs Maintenance', ar: 'متضرر — يحتاج صيانة (Damaged)' })}</option>
                            <option value="no_violation">{pickLang(lang, { en: 'Broken / Out of Service', ar: 'معطل / خارج الخدمة (Broken)' })}</option>
                          </>
                        ) : isObstructionModal ? (
                          <>
                            <option value="resolved">{pickLang(lang, { en: 'Obstruction Cleared / Bay Free', ar: 'تمت إزالة العائق والموقف شاغر' })}</option>
                            <option value="fine_issued">{pickLang(lang, { en: 'Citation Issued to Blocking Vehicle', ar: 'صدرت مخالفة للمركبة العائقة' })}</option>
                            <option value="escalated">{pickLang(lang, { en: 'Towing / Escalated to Operations', ar: 'طلب قطر / تصعيد للعمليات' })}</option>
                            <option value="no_violation">{pickLang(lang, { en: 'No Obstruction Found', ar: 'لا يوجد عائق' })}</option>
                          </>
                        ) : (
                          <>
                            <option value="fine_issued">{pickLang(lang, { en: 'Citation Issued / Proposed', ar: 'صدرت / اقتُرحت مخالفة' })}</option>
                            <option value="no_violation">{pickLang(lang, { en: 'No Violation / Valid Payment', ar: 'لا توجد مخالفة / مدفوع' })}</option>
                            <option value="resolved">{pickLang(lang, { en: 'Vehicle Left / Resolved On-Site', ar: 'غادرت المركبة / تمت المعالجة' })}</option>
                            <option value="escalated">{pickLang(lang, { en: 'Escalated to Operations', ar: 'تصعيد لغرفة العمليات' })}</option>
                          </>
                        )}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-3 w-4 h-4 text-slate-400 group-hover:text-[#0054A6] transition-colors" />
                    </div>
                  </div>
                </>
              );
            })()}

            <div>
              <label className="block text-xs font-bold mb-1">
                {pickLang(lang, { en: 'Inspector Note', ar: 'ملاحظة الميدان' })}
              </label>
              <textarea
                rows={2}
                value={closeNote}
                onChange={(e) => setCloseNote(e.target.value)}
                placeholder={pickLang(lang, { en: 'Describe site inspection result...', ar: 'اكتب تفاصيل الإجراء الميداني...' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            {/* Multi-Photo Evidence: Direct Camera Capture + Gallery Upload (up to 5 photos) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>{pickLang(lang, { en: 'Site Evidence Photos (Required)', ar: 'صور إثبات الموقع (إلزامي)' })}</span>
                <span className="font-mono text-[11px] text-[#0054A6] dark:text-sky-400">
                  {closePhotos.length} / 5 {pickLang(lang, { en: 'photos', ar: 'صور' })}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-105 text-white cursor-pointer text-xs font-extrabold shadow-xs">
                  <Camera className="w-4 h-4" />
                  <span>{pickLang(lang, { en: 'Take Photo', ar: 'تصوير بالكاميرا' })}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      handleFileToDataUrl(f, (url) => {
                        setClosePhoto(url);
                        setClosePhotos((prev) => [...prev, url].slice(0, 5));
                      });
                    }}
                  />
                </label>
                <label className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-slate-800 dark:text-slate-100 cursor-pointer text-xs font-bold">
                  <Upload className="w-4 h-4 text-[#0054A6]" />
                  <span>{pickLang(lang, { en: 'Upload Photos', ar: 'إرفاق صور' })}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []).slice(0, 5);
                      e.target.value = '';
                      files.forEach((f) => {
                        handleFileToDataUrl(f, (url) => {
                          setClosePhoto((prev) => prev || url);
                          setClosePhotos((prev) => [...prev, url].slice(0, 5));
                        });
                      });
                    }}
                  />
                </label>
              </div>
              {closePhotos.length > 0 && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {closePhotos.map((pUrl, idx) => (
                    <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                      <img src={pUrl} alt={`Evidence ${idx + 1}`} className="w-full h-20 object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          setClosePhotos((prev) => {
                            const next = prev.filter((_, i) => i !== idx);
                            setClosePhoto(next[0] || '');
                            return next;
                          });
                        }}
                        className="absolute top-1 end-1 w-5 h-5 rounded-full bg-slate-950/80 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setClosingTask(null)}
                className="min-h-[44px] px-4 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                {pickLang(lang, { en: 'Submit & Close', ar: 'إغلاق وإرسال' })}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Smart Inquiry Result & Direct Actions Popup */}
      <InspectorInquiryResultModal
        open={inquiryModalOpen}
        lang={lang}
        checkResult={checkResult}
        plate={formattedCheckPlate}
        areaId={selectedAreaId}
        zoneId={checkZoneId}
        spaceId={checkSpaceId}
        spaceType={checkSpaceType}
        caseReferenceId={
          checkedCaseId ||
          activeReinspectFollowUp?.caseId ||
          activeFollowUpForCheckedPlate?.caseId ||
          undefined
        }
        evidencePhotoUrl={finePhoto}
        activeFollowUp={activeFollowUpForCheckedPlate}
        activeReinspectFollowUp={activeReinspectFollowUp}
        reinspectPresence={reinspectPresence}
        fineType={fineType}
        fineAed={(violationChips.find((v) => v.value === fineType) || violationChips[0]).aed}
        fineNote={fineNote}
        busy={busy}
        nowMs={nowMs}
        anprReading={scanDetails?.detected ? scanDetails.formattedPlate : null}
        anprReadingBusy={extractingPlateFromPhoto}
        previousCountForPlate={
          checkResult?.plate || formattedCheckPlate
            ? Math.max(
              0,
              vehicleArchive.filter(
                (r) => normalizePlateKey(r.plate) === normalizePlateKey(checkResult?.plate || formattedCheckPlate)
              ).length - 1
            )
            : 0
        }
        onClose={() => setInquiryModalOpen(false)}
        onStartGrace={() => {
          const targetPlate = checkResult?.plate || formattedCheckPlate;
          if (!targetPlate) return;
          void runPlateComplianceCheck(targetPlate, { openFollowUp: true });
        }}
        onClearFollowUp={(id) => {
          setInquiryModalOpen(false);
          openClearObservationModal(id);
        }}
        onChangeReinspectPresence={setReinspectPresence}
        onChangeFineNote={setFineNote}
        onTakePhotoInModal={() => openDeviceCamera(false)}
        onUploadPhotoInModal={(file) => {
          if (!file) return;
          void compressImageFileToDataUrl(file, 1024, 0.8).then(async (compressedUrl) => {
            if (!compressedUrl) return;
            setRawFinePhoto(compressedUrl);
            const ts = new Date().toISOString();
            setFinePhotoCapturedAt(ts);
            const targetFu = activeReinspectFollowUp || activeFollowUpForCheckedPlate;
            const isExpiredPostGrace = Boolean(
              targetFu && new Date(targetFu.dueAt).getTime() <= Date.now()
            );
            if (isExpiredPostGrace && reinspectPresence === 'present') {
              const stamped = await stampEvidencePhoto(compressedUrl, {
                areaId: selectedAreaId || 'AREA',
                zoneId: checkZoneId || targetFu?.zoneId || 'ZONE',
                slotId: checkSpaceId || targetFu?.spaceId || '—',
                inspectorId: inspector?.id || user.inspectorId || 'INS',
                plate: formattedCheckPlate || targetFu?.plate || undefined,
                timestampIso: ts,
              }).catch(() => compressedUrl);
              setFinePhoto(stamped || compressedUrl);
              showToast(
                'ok',
                pickLang(lang, {
                  en: 'Evidence photo attached — Review findings and choose your action.',
                  ar: 'تم إرفاق صورة التحقق — راجع النتائج واختر الإجراء المناسب.',
                })
              );
              return;
            }
            void extractPlateFromPhoto(compressedUrl, { preserveCheckResult: true });
          });
        }}
        onCloseCarNotAvailable={(id, note) => {
          setInquiryModalOpen(false);
          void handleClearFollowUp(id, {
            vehiclePresent: false,
            closeReason: 'vehicle_not_found',
            reinspectPhotoUrl: finePhoto || undefined,
            note: note?.trim() || 'Car not available during post-grace re-inspection',
          });
        }}
        onSubmitViolationNow={() => {
          void (async () => {
            await handleIssueFine(finePhoto || activeReinspectFollowUp?.initialPhotoUrl || undefined);
            setInquiryModalOpen(false);
            setReinspectFollowUpId(null);
            setReinspectPresence('');
          })();
        }}
        onOpenCustomizeViolation={() => {
          setInquiryModalOpen(false);
          if (checkResult?.compliant && !['POD misuse', 'EV non-charging', 'Restricted zone', 'Double parking'].includes(fineType)) {
            setFineType('Double parking');
          }
          setProposePanelOpen(true);
        }}
        onArchiveAndNext={resetForNextVehicle}
        onOpenVehicleArchive={(plateFilter) => {
          setInquiryModalOpen(false);
          setArchiveSearchPrefill(plateFilter || '');
          setTab('vehicles');
        }}
      />

      {/* Live Incoming Task Alert Popup (triggered when Operations/Admin assigns a task to this Inspector) */}
      {/* Task Action Mode Choice Popup: Parking Inspection vs Field Action */}
      {taskChoiceTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1320] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setTaskChoiceTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-[10.5px] font-bold text-sky-200">{taskChoiceTarget.id}</div>
                  <div className="text-sm font-extrabold truncate">
                    {isRtl ? taskChoiceTarget.titleAr || taskChoiceTarget.title : taskChoiceTarget.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTaskChoiceTarget(null)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {pickLang(lang, {
                    en: 'Choose how you want to handle this assigned task:',
                    ar: 'اختر نوع الإجراء المطلوب للتعامل مع هذه المهمة:',
                  })}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const task = taskChoiceTarget;
                      setTaskChoiceTarget(null);
                      handleJumpToInspectTask(task);
                    }}
                    className="p-4 rounded-2xl border-2 border-[#0054A6]/30 hover:border-[#0054A6] bg-sky-50/70 dark:bg-sky-950/30 text-start space-y-1.5 cursor-pointer transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#0054A6] text-white flex items-center justify-center">
                      <ScanLine className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-extrabold text-[#0F2942] dark:text-white">
                      {pickLang(lang, { en: 'Parking Inspection', ar: 'تفتيش مواقف' })}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {pickLang(lang, {
                        en: 'Investigate vehicle & check payment without assuming a fine.',
                        ar: 'فحص المركبة والتحقق من الدفع دون فرض مخالفة تلقائية.',
                      })}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const task = taskChoiceTarget;
                      setTaskChoiceTarget(null);
                      setClosingTask(task);
                      setCloseOutcome('resolved');
                      setCloseNote('');
                      setClosePhoto('');
                      setClosePhotos([]);
                    }}
                    className="p-4 rounded-2xl border-2 border-emerald-500/30 hover:border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-start space-y-1.5 cursor-pointer transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                      {pickLang(lang, { en: 'Field Action', ar: 'إجراء ميداني' })}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {pickLang(lang, {
                        en: 'Complete assigned site procedure & attach photo report.',
                        ar: 'تنفيذ الإجراء الميداني المخصص وإرفاق صور التقرير.',
                      })}
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {incomingTaskPopup && (
        <div
          className="fixed inset-0 z-[1300] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIncomingTaskPopup(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#0054A6] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="bg-gradient-to-r from-[#0054A6] via-sky-600 to-teal-600 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-300 animate-pulse" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-100">
                    {pickLang(lang, { en: 'URGENT OPERATIONS DISPATCH', ar: 'أمر توجيه فوري من العمليات' })}
                  </div>
                  <div className="text-sm font-extrabold truncate">
                    {pickLang(lang, { en: 'New Inspection Task Assigned', ar: 'لديك مهمة تفتيش جديدة الآن' })}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIncomingTaskPopup(null)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="px-2 py-0.5 rounded-md bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300 font-extrabold">
                    {incomingTaskPopup.id}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-bold">
                    {incomingTaskPopup.zoneName || incomingTaskPopup.zoneId} · {incomingTaskPopup.spaceId}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isRtl ? incomingTaskPopup.titleAr || incomingTaskPopup.title : incomingTaskPopup.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isRtl
                    ? incomingTaskPopup.descriptionAr || incomingTaskPopup.description
                    : incomingTaskPopup.description}
                </p>
              </div>

              {incomingTaskPopup.plate && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {pickLang(lang, { en: 'Target Vehicle:', ar: 'المركبة المستهدفة:' })}
                  </span>
                  <UaeLicensePlate plate={incomingTaskPopup.plate} size="sm" />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                {incomingTaskPopup.plate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const task = incomingTaskPopup;
                      setIncomingTaskPopup(null);
                      await handleAdvanceStage(task.id, 'accepted');
                      const parsed = parseUaePlate(task.plate || '');
                      setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
                      setPlateCode(parsed.categoryOrCode || '');
                      setPlateNumber(parsed.number !== '—' ? parsed.number : '');
                      if (task.zoneId) setCheckZoneId(task.zoneId);
                      if (task.spaceId) setCheckSpaceId(task.spaceId);
                      setTab('check');
                      if (task.plate) {
                        void runPlateComplianceCheck(task.plate, {
                          zoneId: task.zoneId || undefined,
                          spaceId: task.spaceId || undefined,
                        });
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#0054A6] to-teal-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <ScanLine className="w-4 h-4" />
                    <span>
                      {pickLang(lang, {
                        en: 'Accept & Inspect Vehicle Now',
                        ar: 'قبول المهمة وفحص المركبة الآن',
                      })}
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const task = incomingTaskPopup;
                      setIncomingTaskPopup(null);
                      await handleAdvanceStage(task.id, 'accepted');
                      setTab('tasks');
                    }}
                    className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Accept & Open Tasks', ar: 'قبول وفتح المهام' })}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncomingTaskPopup(null)}
                    className="min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    {pickLang(lang, { en: 'View Later', ar: 'لاحقاً' })}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Violation Case Detail Popup Modal (Compact 2-Column Layout — Minimal Scrolling) */}
      {selectedLogCase &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1340] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setSelectedLogCase(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[86dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Clean Compact Header */}
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded-md bg-[#0054A6] text-white font-mono text-[11px] font-extrabold">
                    {selectedLogCase.id}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                    {selectedLogCase.violationType}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white font-mono truncate">
                    {selectedLogCase.plate} · {selectedLogCase.zoneId} / {selectedLogCase.spaceId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLogCase(null)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact 2-Column Body (Reduces Vertical Scrolling) */}
              <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
                {/* Left Column: Status, Fine, Notes & Evidence Thumbnails */}
                <div className="md:col-span-5 space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
                      <div className="text-[10px] text-slate-500 uppercase font-bold">
                        {pickLang(lang, { en: 'Audit Status', ar: 'حالة التدقيق' })}
                      </div>
                      <div className="font-extrabold text-slate-900 dark:text-white mt-0.5 capitalize truncate">
                        {selectedLogCase.stage === 'rejected'
                          ? pickLang(lang, { en: 'Rejected', ar: 'مرفوضة' })
                          : selectedLogCase.stage.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
                      <div className="text-[10px] text-slate-500 uppercase font-bold">
                        {pickLang(lang, { en: 'Fine', ar: 'الغرامة' })}
                      </div>
                      <div className="font-mono font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                        {selectedLogCase.stage === 'rejected'
                          ? pickLang(lang, { en: 'Waived', ar: 'لا توجد' })
                          : `AED ${selectedLogCase.fineAed ?? 0}`}
                      </div>
                    </div>
                  </div>

                  {selectedLogCase.notes && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {pickLang(lang, { en: 'Notes:', ar: 'الملاحظات:' })}
                      </span>{' '}
                      {selectedLogCase.notes}
                    </div>
                  )}

                  {(selectedLogCase.initialObservation?.imageUrl || selectedLogCase.repeatObservation?.imageUrl) && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Evidence Photos', ar: 'صور الإثبات' })}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {selectedLogCase.initialObservation?.imageUrl && (
                          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                            <img
                              src={selectedLogCase.initialObservation.imageUrl}
                              alt={`First Evidence ${selectedLogCase.id}`}
                              className="w-full h-28 object-cover"
                            />
                            <span className="absolute bottom-1 start-1 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold">
                              {pickLang(lang, { en: '1st Photo', ar: 'الأولى' })}
                            </span>
                          </div>
                        )}
                        {selectedLogCase.repeatObservation?.imageUrl &&
                          selectedLogCase.repeatObservation.imageUrl !== selectedLogCase.initialObservation?.imageUrl && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                              <img
                                src={selectedLogCase.repeatObservation.imageUrl}
                                alt={`Repeat Evidence ${selectedLogCase.id}`}
                                className="w-full h-28 object-cover"
                              />
                              <span className="absolute bottom-1 start-1 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold">
                                {pickLang(lang, { en: 'Re-Inspect', ar: 'إعادة فحص' })}
                              </span>
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Case Lifecycle & Ops Communication */}
                <div className="md:col-span-7 min-w-0">
                  <CaseHistoryAndChatPanel
                    caseItem={selectedLogCase}
                    lang={lang}
                    currentRole="inspector"
                    currentUserName={inspector?.name || user.fullName}
                    onCaseUpdated={(patch) => {
                      setSelectedLogCase((prev) =>
                        prev ? { ...prev, communications: patch.communications, lifecycleLog: patch.lifecycleLog } : prev
                      );
                      void loadFieldState();
                    }}
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Direct Native Device Rear Camera Input (opens phone/tablet camera immediately on tap) */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          vehicleCamOpenRef.current = false;
          const file = e.target.files?.[0];
          e.currentTarget.value = '';
          if (!file) {
            setClearObsCamMode(false);
            clearObsCamModeRef.current = false;
            return;
          }
          const isClearObs = clearObsCamModeRef.current || clearObsCamMode;
          setClearObsCamMode(false);
          clearObsCamModeRef.current = false;
          if (isClearObs) {
            const t = clearObsTarget;
            void compressImageFileToDataUrl(file, 1024, 0.8).then((compressedUrl) => {
              if (!compressedUrl) return;
              void stampEvidencePhoto(compressedUrl, {
                areaId: selectedAreaId || 'AREA',
                zoneId: t?.zoneId || checkZoneId || 'ZONE',
                slotId: t?.spaceId || '—',
                inspectorId: inspector?.id || user.inspectorId || 'INS',
                plate: t?.plate || undefined,
                timestampIso: new Date().toISOString(),
              })
                .then((stamped) => setClearObsPhoto(stamped || compressedUrl))
                .catch(() => setClearObsPhoto(compressedUrl));
            });
            return;
          }
          if (inquiryModalOpen && (activeReinspectFollowUp || activeFollowUpForCheckedPlate)) {
            void compressImageFileToDataUrl(file, 1024, 0.8).then(async (compressedUrl) => {
              if (!compressedUrl) return;
              setRawFinePhoto(compressedUrl);
              const capTs = new Date().toISOString();
              setFinePhotoCapturedAt(capTs);
              const targetFu = activeReinspectFollowUp || activeFollowUpForCheckedPlate;
              const isExpiredPostGrace = Boolean(
                targetFu && new Date(targetFu.dueAt).getTime() <= Date.now()
              );
              if (isExpiredPostGrace && reinspectPresence === 'present') {
                const stamped = await stampEvidencePhoto(compressedUrl, {
                  areaId: selectedAreaId || 'AREA',
                  zoneId: checkZoneId || targetFu?.zoneId || 'ZONE',
                  slotId: checkSpaceId || targetFu?.spaceId || '—',
                  inspectorId: inspector?.id || user.inspectorId || 'INS',
                  plate: formattedCheckPlate || targetFu?.plate || undefined,
                  timestampIso: capTs,
                }).catch(() => compressedUrl);
                setFinePhoto(stamped || compressedUrl);
                showToast(
                  'ok',
                  pickLang(lang, {
                    en: 'Evidence photo attached — Review findings and choose your action.',
                    ar: 'تم إرفاق صورة التحقق — راجع النتائج واختر الإجراء المناسب.',
                  })
                );
                return;
              }
              void extractPlateFromPhoto(compressedUrl, { preserveCheckResult: true });
            });
          } else {
            handleVehicleEvidenceUpload(file);
          }
        }}
      />

      {/* Smart Live Desktop Camera + Gallery Modal for Stamped Vehicle Evidence */}
      <VehicleCameraModal
        open={vehicleCamOpen}
        lang={lang}
        metaSummary={
          clearObsCamMode && clearObsTarget
            ? `CLEAR OBSERVATION · ${clearObsTarget.plate} · ${clearObsTarget.zoneId}/${clearObsTarget.spaceId} · ${inspector?.id || user.inspectorId || 'INS'}`
            : `PARKING: ${selectedAreaId} (${checkZoneId || '—'}) · SLOT: ${checkSpaceId || '—'} · INSPECTOR: ${inspector?.id || user.inspectorId || 'INS'}`
        }
        onClose={() => {
          setVehicleCamOpen(false);
          setClearObsCamMode(false);
        }}
        onCaptureDataUrl={(rawUrl) => {
          if (clearObsCamMode) {
            setClearObsCamMode(false);
            const t = clearObsTarget;
            void stampEvidencePhoto(rawUrl, {
              areaId: selectedAreaId || 'AREA',
              zoneId: t?.zoneId || checkZoneId || 'ZONE',
              slotId: t?.spaceId || '—',
              inspectorId: inspector?.id || user.inspectorId || 'INS',
              plate: t?.plate || undefined,
              timestampIso: new Date().toISOString(),
            })
              .then((stamped) => setClearObsPhoto(stamped || rawUrl))
              .catch(() => setClearObsPhoto(rawUrl));
            return;
          }
          setRawFinePhoto(rawUrl);
          const capTs = new Date().toISOString();
          setFinePhotoCapturedAt(capTs);
          const targetFu = activeReinspectFollowUp || activeFollowUpForCheckedPlate;
          const isExpiredPostGrace = Boolean(
            inquiryModalOpen &&
              targetFu &&
              new Date(targetFu.dueAt).getTime() <= Date.now()
          );
          if (isExpiredPostGrace && reinspectPresence === 'present') {
            void stampEvidencePhoto(rawUrl, {
              areaId: selectedAreaId || 'AREA',
              zoneId: checkZoneId || targetFu?.zoneId || 'ZONE',
              slotId: checkSpaceId || targetFu?.spaceId || '—',
              inspectorId: inspector?.id || user.inspectorId || 'INS',
              plate: formattedCheckPlate || targetFu?.plate || undefined,
              timestampIso: capTs,
            })
              .then(async (stamped) => {
                const finalImg = stamped || rawUrl;
                setFinePhoto(finalImg);
                showToast(
                  'ok',
                  pickLang(lang, {
                    en: 'Evidence photo attached — Review findings and choose your action.',
                    ar: 'تم إرفاق صورة التحقق — راجع النتائج واختر الإجراء المناسب.',
                  })
                );
              })
              .catch(() => setFinePhoto(rawUrl));
            return;
          }
          const keepPopup = Boolean(inquiryModalOpen && targetFu);
          void extractPlateFromPhoto(rawUrl, { preserveCheckResult: keepPopup });
        }}
        onPickFromGallery={(file) => {
          if (clearObsCamMode) {
            setClearObsCamMode(false);
            const t = clearObsTarget;
            void compressImageFileToDataUrl(file, 1024, 0.8).then((compressedUrl) => {
              if (!compressedUrl) return;
              void stampEvidencePhoto(compressedUrl, {
                areaId: selectedAreaId || 'AREA',
                zoneId: t?.zoneId || checkZoneId || 'ZONE',
                slotId: t?.spaceId || '—',
                inspectorId: inspector?.id || user.inspectorId || 'INS',
                plate: t?.plate || undefined,
                timestampIso: new Date().toISOString(),
              })
                .then((stamped) => setClearObsPhoto(stamped || compressedUrl))
                .catch(() => setClearObsPhoto(compressedUrl));
            });
            return;
          }
          if (inquiryModalOpen && (activeReinspectFollowUp || activeFollowUpForCheckedPlate)) {
            void compressImageFileToDataUrl(file, 1024, 0.8).then(async (compressedUrl) => {
              if (!compressedUrl) return;
              setRawFinePhoto(compressedUrl);
              const capTs = new Date().toISOString();
              setFinePhotoCapturedAt(capTs);
              const targetFu = activeReinspectFollowUp || activeFollowUpForCheckedPlate;
              const isExpiredPostGrace = Boolean(
                targetFu && new Date(targetFu.dueAt).getTime() <= Date.now()
              );
              if (isExpiredPostGrace && reinspectPresence === 'present') {
                const stamped = await stampEvidencePhoto(compressedUrl, {
                  areaId: selectedAreaId || 'AREA',
                  zoneId: checkZoneId || targetFu?.zoneId || 'ZONE',
                  slotId: checkSpaceId || targetFu?.spaceId || '—',
                  inspectorId: inspector?.id || user.inspectorId || 'INS',
                  plate: formattedCheckPlate || targetFu?.plate || undefined,
                  timestampIso: capTs,
                }).catch(() => compressedUrl);
                setFinePhoto(stamped || compressedUrl);
                showToast(
                  'ok',
                  pickLang(lang, {
                    en: 'Evidence photo attached — Review findings and choose your action.',
                    ar: 'تم إرفاق صورة التحقق — راجع النتائج واختر الإجراء المناسب.',
                  })
                );
                return;
              }
              void extractPlateFromPhoto(compressedUrl, { preserveCheckResult: true });
            });
          } else {
            handleVehicleEvidenceUpload(file);
          }
        }}
      />

      {/* Unified "Clear Observation" Modal (Business Reason + Comment + Evidence Photo) */}
      {clearObsTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1360] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setClearObsTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[92dvh] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-5 py-3.5 bg-gradient-to-r from-[#0F2942] via-emerald-800 to-emerald-600 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-200" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-extrabold tracking-tight truncate">
                      {pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}
                    </h2>
                    <div className="text-[11px] font-mono text-emerald-100 truncate">
                      {clearObsTarget.plate} · {clearObsTarget.zoneId} / {clearObsTarget.spaceId} ·{' '}
                      {clearObsTarget.caseId || clearObsTarget.id}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setClearObsTarget(null)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!clearObsTarget || !clearObsComment.trim() || !clearObsPhoto) return;
                  const selectedReason = CLEAR_OBSERVATION_REASONS.find((r) => r.code === clearObsReason);
                  const targetId = clearObsTarget.id;
                  setClearObsTarget(null);
                  await handleClearFollowUp(targetId, {
                    closeReason: clearObsReason,
                    reasonLabel: selectedReason
                      ? pickLang(lang, { en: selectedReason.en, ar: selectedReason.ar })
                      : clearObsReason,
                    vehiclePresent: selectedReason ? selectedReason.vehiclePresent : true,
                    note: clearObsComment.trim(),
                    reinspectPhotoUrl: clearObsPhoto,
                  });
                }}
                className="p-4 sm:p-5 overflow-y-auto space-y-3.5"
              >
                {/* 1. Business Reason Dropdown */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    {pickLang(lang, { en: 'Clearance Reason *', ar: 'سبب إغلاق الملاحظة *' })}
                  </label>
                  <div className="relative">
                    <select
                      value={clearObsReason}
                      onChange={(e) => setClearObsReason(e.target.value)}
                      required
                      className="w-full h-[42px] appearance-none ps-3 pe-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-600 cursor-pointer"
                    >
                      {CLEAR_OBSERVATION_REASONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {pickLang(lang, { en: r.en, ar: r.ar })}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-3 w-4 h-4 text-slate-400" />
                  </div>
                </div>

                {/* 2. Comment / Note Explaining Why Cleared */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    {pickLang(lang, { en: 'Inspector Comment *', ar: 'ملاحظة المفتش *' })}
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={clearObsComment}
                    onChange={(e) => setClearObsComment(e.target.value)}
                    placeholder={pickLang(lang, {
                      en: 'Write a short note explaining why this observation is cleared...',
                      ar: 'اكتب ملاحظة مختصرة توضح سبب إغلاق الملاحظة...',
                    })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-600 resize-none"
                  />
                </div>

                {/* 3. Mandatory Clearance Evidence Photo */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                    {pickLang(lang, { en: 'Clearance Evidence Photo *', ar: 'صورة إثبات إغلاق الملاحظة *' })}
                  </label>
                  {clearObsPhoto ? (
                    <div className="rounded-2xl overflow-hidden border border-emerald-300 dark:border-emerald-800 bg-slate-950">
                      <div className="relative">
                        <img
                          src={clearObsPhoto}
                          alt="Clearance evidence"
                          className="w-full max-h-40 object-contain bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => setClearObsPhoto('')}
                          title={pickLang(lang, { en: 'Clear photo', ar: 'مسح الصورة' })}
                          className="absolute top-2 end-2 w-8 h-8 rounded-xl bg-slate-900/80 hover:bg-rose-600 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="px-3 py-1.5 bg-emerald-950/90 text-emerald-200 text-[10.5px] font-bold flex items-center justify-between">
                        <span>{pickLang(lang, { en: 'Clearance Evidence Ready ✓', ar: 'صورة الإثبات جاهزة ✓' })}</span>
                        <button
                          type="button"
                          onClick={() => setClearObsPhoto('')}
                          className="px-2 py-0.5 rounded bg-white/15 hover:bg-rose-500/80 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{pickLang(lang, { en: 'Clear', ar: 'مسح' })}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => openDeviceCamera(true)}
                        className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Camera className="w-4 h-4" />
                        <span>{pickLang(lang, { en: 'Take Photo', ar: 'تصوير' })}</span>
                      </button>
                      <label className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                        <Upload className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                        <span>{pickLang(lang, { en: 'Upload Photo', ar: 'رفع صورة' })}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            const t = clearObsTarget;
                            void compressImageFileToDataUrl(f, 1024, 0.8).then((compressedUrl) => {
                              if (!compressedUrl) return;
                              void stampEvidencePhoto(compressedUrl, {
                                areaId: selectedAreaId || 'AREA',
                                zoneId: t?.zoneId || checkZoneId || 'ZONE',
                                slotId: t?.spaceId || '—',
                                inspectorId: inspector?.id || user.inspectorId || 'INS',
                                plate: t?.plate || undefined,
                                timestampIso: new Date().toISOString(),
                              })
                                .then((stamped) => setClearObsPhoto(stamped || compressedUrl))
                                .catch(() => setClearObsPhoto(compressedUrl));
                            });
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setClearObsTarget(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !clearObsComment.trim() || !clearObsPhoto}
                    className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (5 Smart Field Tabs with 3D Icons) */}
      <nav
        aria-label="Field Inspector Navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 h-[68px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-5 items-center px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${active ? 'text-[#0054A6] dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
                }`}
            >
              {active && (
                <span className="absolute top-0 w-8 h-1 rounded-b-full bg-[#0054A6] dark:bg-sky-400" />
              )}
              <div className="relative">
                <Icon
                  className={`w-6 h-6 transition-transform duration-200 ${active
                    ? 'scale-110 drop-shadow-[0_4px_8px_rgba(0,84,166,0.28)]'
                    : 'opacity-75 grayscale-[20%]'
                    }`}
                />
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="absolute -top-1.5 -end-3 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold flex items-center justify-center shadow-xs">
                    {item.count}
                  </span>
                )}
              </div>
              <span className={`text-[10px] whitespace-nowrap ${active ? 'font-extrabold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Animated Left-Side Drawer (Profile, Shift Timer, My Library, Ops Room Chat, Support Chat) */}
      <InspectorSideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialSection={drawerSection}
        lang={lang}
        isRtl={isRtl}
        inspectorName={isRtl ? user.fullNameAr : user.fullName}
        inspectorTitle={isRtl ? user.roleTitleAr || 'مفتش ميداني' : user.roleTitle || 'Field Inspector'}
        inspectorBadgeId={inspector?.id || user.inspectorId || 'INS-01'}
        inspectorStatus={inspector?.status || 'available'}
        assignedArea={activeAssignedArea}
        shiftElapsedSec={shiftElapsedSec}
        geofence={geofence}
        onRefreshGps={requestGpsLocation}
        onChangeStatus={(nextStatus) => {
          if (nextStatus === 'available' && inspector?.status === 'off_duty') {
            const now = Date.now();
            window.localStorage.setItem(`saaed_shift_start_${user.email}`, String(now));
            setShiftStartMs(now);
            setShiftElapsedSec(0);
          }
          void handleStatusChange(nextStatus);
        }}
        roundCoverage={roundCoverage}
        library={libraryItems}
        opsChat={opsChatMessages}
        supportChat={supportChatMessages}
        userEmail={user.email}
        onRefreshComms={() => void loadInspectorComms()}
      />

      {/* Animated Slot Detail Popup (On Clicking Any Map Slot or Organized Slot Box) */}
      <InspectorSlotDetailPopup
        space={slotPopupSpace}
        linkedCase={
          slotPopupSpace && slotPopupSpace.plate
            ? areaCases.find(
              (c) =>
                c.stage !== 'rejected' &&
                normalizePlateKey(c.plate) === normalizePlateKey(slotPopupSpace.plate || '') &&
                (c.spaceId === slotPopupSpace.code || c.spaceId === slotPopupSpace.id || c.zoneId === slotPopupSpace.zoneId)
            ) || null
            : null
        }
        lang={lang}
        viewOnly={isViewOnlyMode}
        onClose={() => setSlotPopupSpace(null)}
        onInspectSlot={(sp) => {
          handleSelectLiveSpace(sp, false);
          void authFetch('/api/field/record-scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ zoneId: sp.zoneId, spaceId: sp.code }),
          })
            .then((r) => r.json())
            .then((j) => {
              if (Array.isArray(j.roundCoverage)) setRoundCoverage(j.roundCoverage);
            })
            .catch(() => null);
        }}
        onMarkScanned={(sp, occupancy) => {
          void authFetch('/api/field/record-scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              zoneId: sp.zoneId,
              spaceId: sp.code,
              slotOccupancy: occupancy || (sp.status === 'free' ? 'empty' : 'occupied'),
            }),
          })
            .then((r) => r.json())
            .then((j) => {
              if (Array.isArray(j.roundCoverage)) setRoundCoverage(j.roundCoverage);
              if (Array.isArray(j.slotScanLogs)) setSlotScanLogs(j.slotScanLogs);
              if (occupancy === 'empty') {
                void loadFieldState();
              }
              showToast(
                'ok',
                occupancy === 'empty'
                  ? pickLang(lang, {
                      en: `Slot ${sp.code} confirmed empty — vehicle departed & bay released to Free.`,
                      ar: `تم تأكيد خلو الموقف ${sp.code} — غادرت المركبة وتم تحرير الموقف إلى شاغر.`,
                    })
                  : pickLang(lang, {
                      en: `Slot ${sp.code} scanned & confirmed occupied (${new Date().toLocaleTimeString()} · ${sp.zoneId}).`,
                      ar: `تم مسح الموقف ${sp.code} وتأكيد أنه مشغول (${new Date().toLocaleTimeString()}).`,
                    })
              );
            })
            .catch(() => null);
        }}
        renderInspectWorkbench={(sp, onFinish) => (
          <form onSubmit={handlePlateCheckSubmit} className="space-y-4">
            {/* 1. Vehicle Evidence Photo (Camera + Gallery + Stamped Preview) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#0054A6]" />
                  <span>{pickLang(lang, { en: 'Vehicle Evidence Photo (Stamped)', ar: 'صورة المركبة كدليل (مختومة)' })}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {sp.zoneId} · {sp.code}
                </span>
              </div>

              {finePhoto ? (
                <div className="space-y-2">
                  <div className="relative max-w-xs rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                    <img src={finePhoto} alt="Stamped evidence" className="w-full h-24 object-cover" />
                    <button
                      type="button"
                      onClick={clearCapturedPhoto}
                      title={pickLang(lang, { en: 'Clear photo', ar: 'مسح الصورة' })}
                      className="absolute top-1.5 end-1.5 w-6 h-6 rounded-full bg-slate-950/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {extractingPlateFromPhoto && (
                      <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/95 text-sky-200 text-[10.5px] font-bold">
                          <ScanLine className="w-3 h-3 animate-pulse text-sky-400" />
                          <span>{pickLang(lang, { en: 'Reading plate...', ar: 'قراءة اللوحة...' })}</span>
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openDeviceCamera(false)}
                      className="min-h-[38px] rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, { en: 'Retake Photo', ar: 'إعادة التصوير' })}</span>
                    </button>
                    <label className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0054A6] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#0054A6]" />
                      <span>{pickLang(lang, { en: 'Replace Photo', ar: 'رفع صورة' })}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          handleVehicleEvidenceUpload(f);
                        }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => openDeviceCamera(false)}
                    className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Take Vehicle Photo', ar: 'تصوير المركبة' })}</span>
                  </button>
                  <label className="min-h-[46px] rounded-xl border-2 border-dashed border-amber-400/80 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#0054A6]" />
                    <span>{pickLang(lang, { en: 'Upload Gallery', ar: 'رفع من المعرض' })}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleVehicleEvidenceUpload(f);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* 2. Interactive UAE License Plate Input */}
            <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 p-3">
              <InteractiveUaePlateInput
                emirate={plateEmirate}
                code={plateCode}
                number={plateNumber}
                category={plateCategory}
                lang={lang}
                onChangeEmirate={(next) => setPlateEmirate(next)}
                onChangeCode={(next) => setPlateCode(next)}
                onChangeNumber={(next) => setPlateNumber(next)}
                onChangeCategory={(next) => setPlateCategory(next)}
                onReset={resetForNextVehicle}
              />
            </div>

            {/* 3. Plate Modification Approval Gate */}
            {isPlateModifiedFromAnpr && (
              <div
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${needsPlateModificationApproval
                  ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                  }`}
              >
                <div className="text-[11px]">
                  <div className="font-extrabold">
                    {needsPlateModificationApproval
                      ? pickLang(lang, { en: 'Approve Modified Plate Reading', ar: 'اعتماد قراءة اللوحة المعدّلة' })
                      : pickLang(lang, { en: 'Corrected Plate Approved ✓', ar: 'تم اعتماد اللوحة المعدّلة ✓' })}
                  </div>
                  <div className="font-mono text-[10.5px] text-slate-600 dark:text-slate-300">
                    {anprOriginalPlate} → <b>{formattedCheckPlate}</b>
                  </div>
                </div>
                {needsPlateModificationApproval && (
                  <button
                    type="button"
                    onClick={() => setApprovedModifiedPlateKey(currentModifiedApprovalKey)}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Approve Plate', ar: 'اعتماد اللوحة' })}
                  </button>
                )}
              </div>
            )}

            {/* 4. Verify / Inquiry CTA */}
            <button
              type="submit"
              disabled={
                isViewOnlyMode ||
                needsPlateModificationApproval ||
                busy ||
                extractingPlateFromPhoto ||
                !plateNumber.trim() ||
                !finePhoto ||
                isAlreadyVerified
              }
              className="w-full min-h-[46px] rounded-xl bg-[#0F2942] hover:bg-[#0054A6] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <ScanLine className="w-4 h-4" />
              <span>
                {extractingPlateFromPhoto
                  ? pickLang(lang, { en: 'Reading Plate...', ar: 'جاري قراءة اللوحة...' })
                  : isAlreadyVerified
                    ? pickLang(lang, { en: 'Verified ✓', ar: 'تم التحقق ✓' })
                    : pickLang(lang, { en: 'Inquiry & Verify Compliance', ar: 'استعلام والتحقق من الالتزام' })}
              </span>
            </button>

            {/* 5. Inline Compliance Verdict & Enforcement Actions */}
            {checkResult && (
              <div
                className={`rounded-2xl border p-3.5 space-y-3 ${checkResult.compliant
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                  }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  <span>
                    {checkResult.compliant
                      ? pickLang(lang, { en: 'Compliant — Valid Ticket / Permit ✓', ar: 'ملتزم — تذكرة أو تصريح ساري ✓' })
                      : pickLang(lang, { en: 'Non-Compliant — Enforcement Action Required', ar: 'غير ملتزم — يتطلب إجراء تفتيشي' })}
                  </span>
                  <span className="font-mono">{formattedCheckPlate}</span>
                </div>

                {!checkResult.compliant && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={selectedRuleCode}
                        onChange={(e) => {
                          const code = e.target.value;
                          setSelectedRuleCode(code);
                          setHolderRequestConfirmed(false);
                          const rule = enabledRules.find((r) => r.code === code);
                          if (rule) setFineType(rule.linkedViolationType);
                        }}
                        className="h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      >
                        {enabledRules.map((rule) => (
                          <option key={rule.code} value={rule.code}>
                            {rule.code} · {isRtl ? rule.titleAr.slice(0, 42) : rule.titleEn.slice(0, 42)} ({rule.fineAed} AED)
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={fineNote}
                        onChange={(e) => setFineNote(e.target.value)}
                        placeholder={pickLang(lang, { en: 'Inspector note...', ar: 'ملاحظة المفتش...' })}
                        className="h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    {activeSelectedRule && (
                      <div className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#0054A6] dark:text-sky-300">
                          {activeSelectedRule.code} · AED {activeSelectedRule.fineAed}
                        </span>
                        <span className="text-rose-700 dark:text-rose-300">
                          {getShortProcedureBadge(activeSelectedRule, isRtl)}
                        </span>
                      </div>
                    )}
                    {activeSelectedRule?.requiresHolderRequest && (
                      <label className="flex items-start gap-2 p-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 text-[11px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={holderRequestConfirmed}
                          onChange={(e) => setHolderRequestConfirmed(e.target.checked)}
                          className="mt-0.5 accent-amber-600"
                        />
                        <span>
                          {isRtl
                            ? 'أؤكد تلقي طلب من صاحب تصريح الحجز والتحقق منه قبل إصدار هذه المخالفة.'
                            : 'I confirm a request was received and verified from the reserved-permit holder.'}
                        </span>
                      </label>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          await handleIssueFine();
                          onFinish();
                        }}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {pickLang(lang, { en: 'Submit Violation for Audit', ar: 'رفع مقترح مخالفة للتدقيق' })}
                      </button>
                      <button
                        type="button"
                        onClick={onFinish}
                        className="min-h-[42px] px-3.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Close', ar: 'إغلاق' })}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      />
      {/* Smart Plate Scan & Verify Popup (Triggered by the "Scan" Button) */}
      {scanPopupOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1290] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setScanPopupOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[88dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="px-5 py-3 bg-gradient-to-r from-[#0F2942] via-[#0B3C6D] to-[#0054A6] text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <Icon3DCameraLens className="w-6 h-6" />
                  </div>
                  <h2 className="text-[15px] font-extrabold tracking-tight">
                    {pickLang(lang, { en: 'Plate Inspection', ar: 'فحص اللوحة' })}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setScanPopupOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  if (scanTaskMode === 'direct_violation') {
                    e.preventDefault();
                    if (!needsPlateModificationApproval) {
                      setScanPopupOpen(false);
                      setProposePanelOpen(true);
                    }
                    return;
                  }
                  await handlePlateCheckSubmit(e);
                  if (!needsPlateModificationApproval) {
                    setScanPopupOpen(false);
                  }
                }}
                className="p-4 sm:p-5 overflow-y-auto space-y-3"
              >
                {/* Photo Capture / Upload */}
                {finePhoto ? (
                  <div className="space-y-2">
                    <div className="relative max-w-xs mx-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 shadow-xs">
                      <img src={finePhoto} alt="Vehicle evidence" className="w-full h-28 object-cover" />
                      <button
                        type="button"
                        onClick={clearCapturedPhoto}
                        title={pickLang(lang, { en: 'Clear photo', ar: 'مسح الصورة' })}
                        className="absolute top-2 end-2 w-7 h-7 rounded-full bg-slate-950/75 hover:bg-rose-600 text-white border border-white/25 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      {extractingPlateFromPhoto && (
                        <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/95 text-sky-200 border border-sky-400/40 text-[11px] font-bold shadow">
                            <ScanLine className="w-3.5 h-3.5 animate-pulse text-sky-400" />
                            <span>{pickLang(lang, { en: 'Auto-detecting plate...', ar: 'جاري قراءة اللوحة...' })}</span>
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 max-w-xs mx-auto">
                      <button
                        type="button"
                        onClick={() => openDeviceCamera(false)}
                        className="min-h-[38px] rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Retake Photo', ar: 'إعادة التصوير' })}</span>
                      </button>
                      <label className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0054A6] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0054A6]" />
                        <span>{pickLang(lang, { en: 'Replace Photo', ar: 'تغيير الصورة' })}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) {
                              setScanPopupOpen(true);
                              handleVehicleEvidenceUpload(f);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => openDeviceCamera(false)}
                      className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{pickLang(lang, { en: 'Take Vehicle Photo', ar: 'تصوير المركبة' })}</span>
                    </button>
                    <label className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                      <span>{pickLang(lang, { en: 'Upload Photo', ar: 'رفع صورة' })}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          handleVehicleEvidenceUpload(f);
                        }}
                      />
                    </label>
                  </div>
                )}

                {/* Compact UAE License Plate Frame */}
                <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2.5">
                  <InteractiveUaePlateInput
                    compact
                    emirate={plateEmirate}
                    code={plateCode}
                    number={plateNumber}
                    category={plateCategory}
                    lang={lang}
                    onChangeEmirate={(next) => setPlateEmirate(next)}
                    onChangeCode={(next) => setPlateCode(next)}
                    onChangeNumber={(next) => setPlateNumber(next)}
                    onChangeCategory={(next) => setPlateCategory(next)}
                    onReset={resetForNextVehicle}
                  />
                </div>

                {/* Zone, Bay & Regulation Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={checkZoneId}
                    onChange={(e) => setCheckZoneId(e.target.value)}
                    className="h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  >
                    {zonesInSelectedArea.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.code} — {z.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={checkSpaceId}
                    onChange={(e) => {
                      const code = e.target.value;
                      setCheckSpaceId(code);
                      const matched = spacesInSelectedZone.find((s) => s.code === code || s.id === code);
                      if (matched) {
                        const t = matched.type as string;
                        setCheckSpaceType(
                          t === 'Restricted' || t === 'POD' || t === 'EV' ? (t as 'Restricted' | 'POD' | 'EV') : 'Standard'
                        );
                      }
                    }}
                    className="h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-extrabold"
                  >
                    {spacesInSelectedZone.map((s) => (
                      <option key={s.id} value={s.code}>
                        {s.code} ({s.type})
                      </option>
                    ))}
                  </select>
                  <select
                    value={checkSpaceType}
                    onChange={(e) => setCheckSpaceType(e.target.value as 'Standard' | 'POD' | 'EV' | 'Restricted')}
                    className="h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="Standard">{pickLang(lang, { en: 'Standard Bay', ar: 'موقف اعتيادي' })}</option>
                    <option value="POD">{pickLang(lang, { en: 'POD Accessible', ar: 'أصحاب الهمم' })}</option>
                    <option value="EV">{pickLang(lang, { en: 'EV Charging', ar: 'شحن كهربائي' })}</option>
                    <option value="Restricted">{pickLang(lang, { en: 'Restricted Zone', ar: 'منطقة محظورة' })}</option>
                  </select>
                </div>

                {/* Approve Modified Plate Gate */}
                {isPlateModifiedFromAnpr && (
                  <div
                    className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${needsPlateModificationApproval
                      ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800'
                      : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                      }`}
                  >
                    <div className="text-[11px]">
                      <div className="font-extrabold">
                        {needsPlateModificationApproval
                          ? pickLang(lang, { en: 'Approve Modified Plate Reading', ar: 'اعتماد قراءة اللوحة المعدّلة' })
                          : pickLang(lang, { en: 'Corrected Plate Approved ✓', ar: 'تم اعتماد اللوحة المعدّلة ✓' })}
                      </div>
                      <div className="font-mono text-[10.5px] text-slate-600 dark:text-slate-300">
                        {anprOriginalPlate} → <b>{formattedCheckPlate}</b>
                      </div>
                    </div>
                    {needsPlateModificationApproval && (
                      <button
                        type="button"
                        onClick={() => setApprovedModifiedPlateKey(currentModifiedApprovalKey)}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Approve Plate', ar: 'اعتماد اللوحة' })}
                      </button>
                    )}
                  </div>
                )}

                {/* Single Clear Primary Action Based on Mode (Zero Duplicate Approval Buttons) */}
                <div className="flex items-center gap-2 pt-0.5">
                  {scanTaskMode !== 'direct_violation' && (
                    <button
                      type="submit"
                      disabled={
                        isViewOnlyMode ||
                        needsPlateModificationApproval ||
                        busy ||
                        extractingPlateFromPhoto ||
                        !plateNumber.trim() ||
                        !finePhoto
                      }
                      className="flex-1 min-h-[48px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {extractingPlateFromPhoto
                          ? pickLang(lang, { en: 'Auto-Fetching Plate...', ar: 'جاري قراءة اللوحة...' })
                          : pickLang(lang, { en: 'Verify & Continue', ar: 'التحقق والمتابعة' })}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      isViewOnlyMode ||
                      needsPlateModificationApproval ||
                      busy ||
                      extractingPlateFromPhoto ||
                      !plateNumber.trim() ||
                      !finePhoto
                    }
                    title={pickLang(lang, {
                      en: 'Apply Violation directly for an already-violated vehicle',
                      ar: 'تسجيل مخالفة مباشرة لمركبة مخالفة بالفعل',
                    })}
                    onClick={() => {
                      setScanPopupOpen(false);
                      setProposePanelOpen(true);
                    }}
                    className={`${
                      scanTaskMode === 'direct_violation' ? 'flex-1' : 'shrink-0'
                    } min-h-[48px] px-3.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 disabled:bg-none disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:cursor-not-allowed transition-all active:scale-[0.98]`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{pickLang(lang, { en: 'Apply Violation', ar: 'تسجيل مخالفة' })}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Propose Violation for Audit Popup (Triggered from Inquiry Result or Vehicle Profile) */}
      {proposePanelOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1355] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setProposePanelOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[88dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="px-5 py-3 bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon3DFineTicket className="w-7 h-7 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold truncate">
                      {pickLang(lang, { en: 'Propose Violation for Audit', ar: 'تسجيل مخالفة مقترحة للتدقيق' })}
                    </h2>
                    <div className="text-[11px] font-mono text-rose-100 truncate">
                      {formattedCheckPlate || '—'} · {checkZoneId} / {checkSpaceId || '—'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProposePanelOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {pickLang(lang, { en: 'Violation Rule (Synced from Configurator)', ar: 'بند المخالفة (مربوط بإعدادات النظام)' })}
                  </label>
                  <select
                    value={selectedRuleCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setSelectedRuleCode(code);
                      setHolderRequestConfirmed(false);
                      const rule = enabledRules.find((r) => r.code === code);
                      if (rule) setFineType(rule.linkedViolationType);
                    }}
                    className="w-full h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {enabledRules.map((rule) => (
                      <option key={rule.code} value={rule.code}>
                        {rule.code} · {isRtl ? rule.titleAr.slice(0, 44) : rule.titleEn.slice(0, 44)} · AED {rule.fineAed}
                      </option>
                    ))}
                  </select>
                  {activeSelectedRule && (
                    <div className="text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
                      {getShortProcedureBadge(activeSelectedRule, isRtl)}
                    </div>
                  )}
                  {activeSelectedRule?.requiresHolderRequest && (
                    <label className="flex items-start gap-2 p-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 text-[11px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={holderRequestConfirmed}
                        onChange={(e) => setHolderRequestConfirmed(e.target.checked)}
                        className="mt-0.5 accent-amber-600"
                      />
                      <span>
                        {isRtl
                          ? 'أؤكد التحقق من طلب صاحب تصريح الحجز.'
                          : 'Verified request received from reserved-permit holder.'}
                      </span>
                    </label>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {quickNotes.map((qn, idx) => {
                      const text = isRtl ? qn.ar : qn.en;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFineNote(text)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${fineNote === text
                            ? 'bg-[#0054A6] text-white border-[#0054A6]'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                          + {text}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={fineNote}
                    onChange={(e) => setFineNote(e.target.value)}
                    placeholder={pickLang(lang, { en: 'Field observation note...', ar: 'ملاحظة المفتش الميدانية...' })}
                    className="w-full h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {finePhoto ? (
                  <div className="flex items-center gap-2.5 p-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50">
                    <img src={finePhoto} alt="Evidence" className="w-24 h-16 object-cover rounded-xl bg-slate-950 shrink-0" />
                    <div className="flex-1 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => openDeviceCamera(false)}
                        className="min-h-[36px] px-2.5 rounded-xl bg-[#0054A6] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Retake', ar: 'تصوير' })}</span>
                      </button>
                      <label className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0054A6]" />
                        <span>{pickLang(lang, { en: 'Upload', ar: 'رفع' })}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleVehicleEvidenceUpload(e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openDeviceCamera(false)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0F2942] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{pickLang(lang, { en: 'Take Photo', ar: 'التقاط صورة' })}</span>
                    </button>
                    <label className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#0054A6]" />
                      <span>{pickLang(lang, { en: 'Upload Photo', ar: 'رفع صورة' })}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleVehicleEvidenceUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy || !formattedCheckPlate || !finePhoto}
                  onClick={async () => {
                    await handleIssueFine();
                    setProposePanelOpen(false);
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {pickLang(lang, { en: 'Submit Violation for Audit', ar: 'إرسال المخالفة للتدقيق' })}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* ===================== SLOT-BY-SLOT PATROL SURVEY WIZARD ===================== */}
      {patrolWizardTask && (() => {
        const zoneSlots = spaces
          .filter((s) => s.zoneId === patrolWizardTask.zoneId)
          .map((s) => ({ id: s.id, code: s.code || s.id, type: s.type || 'Standard', status: s.status || 'free' }));
        const slotsList =
          zoneSlots.length > 0
            ? zoneSlots
            : [{ id: patrolWizardTask.spaceId || patrolWizardTask.zoneId, code: patrolWizardTask.spaceId || 'BAY-01', type: 'Standard', status: 'free' }];
        const taskScanMap = patrolScannedByTask[patrolWizardTask.id] || {};
        const scannedEntries = slotsList.map((s) => taskScanMap[s.code]).filter(Boolean);
        const uniqueScanned = scannedEntries.length;
        const emptyCount = scannedEntries.filter((e) => e.status === 'empty').length;
        const occupiedCount = scannedEntries.filter((e) => e.status === 'occupied').length;
        const pct = Math.min(100, Math.round((uniqueScanned / Math.max(1, slotsList.length)) * 100));
        const safeIdx = Math.min(Math.max(0, patrolWizardIdx), slotsList.length - 1);
        const currentSlot = slotsList[safeIdx];
        const currentScan = taskScanMap[currentSlot.code];
        const isCurrentDone = Boolean(currentScan);

        return (
          <div
            className="fixed inset-0 z-[1340] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPatrolWizardTask(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <div className="bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] px-5 py-4 text-white flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                    {pickLang(lang, { en: 'Patrol Survey Wizard', ar: 'معالج مسح الدورية موقفاً بموقف' })}
                  </div>
                  <div className="text-sm font-black truncate mt-0.5">
                    {patrolWizardTask.zoneName || patrolWizardTask.zoneId}
                  </div>
                  <div className="text-[11px] font-mono text-sky-100 mt-0.5">
                    {uniqueScanned}/{slotsList.length} ({pct}%) · {emptyCount} {pickLang(lang, { en: 'empty', ar: 'فارغ' })} · {occupiedCount} {pickLang(lang, { en: 'occupied', ar: 'مشغول' })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPatrolWizardTask(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0 font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-emerald-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10.5px] font-bold text-slate-500">
                    <span>{pickLang(lang, { en: `Slot ${safeIdx + 1} of ${slotsList.length}`, ar: `موقف ${safeIdx + 1} من ${slotsList.length}` })}</span>
                    <span className="text-emerald-600 font-mono">{pct}%</span>
                  </div>
                </div>

                {/* Current Slot Card with Dashed Border when Scanned */}
                <div
                  className={`p-4 rounded-2xl text-center space-y-2 transition-all ${
                    currentScan?.status === 'empty'
                      ? 'bg-emerald-50/75 dark:bg-emerald-950/30 border-2 border-dashed border-emerald-500'
                      : currentScan?.status === 'occupied'
                        ? 'bg-sky-50/75 dark:bg-sky-950/30 border-2 border-dashed border-[#0054A6]'
                        : 'bg-slate-50/80 dark:bg-slate-800/60 border-2 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="text-[10.5px] font-extrabold uppercase text-slate-500">
                    {currentSlot.type} · {currentSlot.status}
                  </div>
                  <div className="text-3xl font-black font-mono text-[#0F2942] dark:text-white tracking-tight">
                    {currentSlot.code}
                  </div>
                  <div
                    className={`text-[11px] font-extrabold ${
                      currentScan?.status === 'empty'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : currentScan?.status === 'occupied'
                          ? 'text-[#0054A6] dark:text-sky-300'
                          : 'text-slate-500'
                    }`}
                  >
                    {currentScan?.status === 'empty'
                      ? pickLang(lang, { en: '✓ Scanned — Marked Empty (No Photo Needed)', ar: '✓ تم المسح — مؤشر كموقف فارغ' })
                      : currentScan?.status === 'occupied'
                        ? pickLang(lang, { en: '✓ Scanned — Occupied (Photo / Plate Inspection)', ar: '✓ تم المسح — مشغول (فحص لوحة وصورة)' })
                        : pickLang(lang, { en: 'Confirm if empty or scan occupied vehicle', ar: 'حدد إذا كان فارغاً أو افحص المركبة' })}
                  </div>

                  {/* Empty Slot Checkbox */}
                  <label className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={wizardIsEmpty}
                      onChange={(e) => setWizardIsEmpty(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                    <span>{pickLang(lang, { en: 'Slot is empty (no vehicle)', ar: 'الموقف فارغ (لا توجد مركبة)' })}</span>
                  </label>
                </div>

                {/* Clickable Slot Pills Strip — Dashed Border on Every Scanned Slot */}
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {slotsList.map((sl, idx) => {
                    const scanRec = taskScanMap[sl.code];
                    const isCur = idx === safeIdx;
                    return (
                      <button
                        key={sl.id}
                        type="button"
                        onClick={() => {
                          setPatrolWizardIdx(idx);
                          setWizardIsEmpty(scanRec ? scanRec.status === 'empty' : sl.status === 'free');
                        }}
                        className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-extrabold cursor-pointer transition-all ${
                          scanRec?.status === 'empty'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-2 border-dashed border-emerald-500'
                            : scanRec?.status === 'occupied'
                              ? 'bg-sky-50 text-[#0054A6] dark:bg-sky-950/60 dark:text-sky-300 border-2 border-dashed border-[#0054A6]'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-transparent'
                        } ${isCur ? 'ring-2 ring-[#0054A6] scale-[1.04]' : ''}`}
                      >
                        {scanRec ? '✓ ' : ''}{sl.code}
                      </button>
                    );
                  })}
                </div>

                {/* Primary Smart Action — Green "Mark Scanned" opens Empty vs Occupied popup choice */}
                <div className="grid grid-cols-1 gap-2">
                  {wizardStatusPickerOpen ? (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="text-center text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {pickLang(lang, {
                          en: `Slot ${currentSlot.code} — Empty or Occupied?`,
                          ar: `الموقف ${currentSlot.code} — هل هو فارغ أم مشغول؟`,
                        })}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            markPatrolSlotScanned(patrolWizardTask.id, currentSlot.code, 'empty');
                            setWizardStatusPickerOpen(false);
                            if (safeIdx < slotsList.length - 1) {
                              const nextSl = slotsList[safeIdx + 1];
                              setPatrolWizardIdx(safeIdx + 1);
                              setWizardIsEmpty(taskScanMap[nextSl.code] ? taskScanMap[nextSl.code].status === 'empty' : nextSl.status === 'free');
                            }
                          }}
                          className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                        >
                          {pickLang(lang, { en: '🟢 Empty Slot', ar: '🟢 موقف فارغ' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            markPatrolSlotScanned(patrolWizardTask.id, currentSlot.code, 'occupied');
                            setWizardStatusPickerOpen(false);
                            setCheckZoneId(patrolWizardTask.zoneId);
                            setCheckSpaceId(currentSlot.code);
                            setPatrolWizardTask(null);
                            setTab('check');
                            setScanPopupOpen(true);
                          }}
                          className="h-11 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{pickLang(lang, { en: 'Occupied (Photo)', ar: 'مشغول (صورة)' })}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setWizardStatusPickerOpen(true)}
                      className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                    >
                      {pickLang(lang, { en: '✓ Mark Scanned (Choose Empty / Occupied)', ar: '✓ تسجيل المسح (اختر فارغ / مشغول)' })}
                    </button>
                  )}
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={safeIdx <= 0}
                    onClick={() => setPatrolWizardIdx((i) => Math.max(0, i - 1))}
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Prev', ar: 'السابق' })}
                  </button>
                  {pct >= 100 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPatrolWizardTask(null);
                        showToast('ok', pickLang(lang, { en: `Patrol 100% complete (${emptyCount} empty, ${occupiedCount} occupied)!`, ar: `تم إكمال مسح الدورية 100% (${emptyCount} فارغ، ${occupiedCount} مشغول)!` }));
                      }}
                      className="h-9 px-4 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {pickLang(lang, { en: 'Finish Patrol (100%)', ar: 'إنهاء الدورية (100%)' })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={safeIdx >= slotsList.length - 1}
                      onClick={() => setPatrolWizardIdx((i) => Math.min(slotsList.length - 1, i + 1))}
                      className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {pickLang(lang, { en: 'Next Slot', ar: 'الموقف التالي' })}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <InspectorAssetsModal
        open={assetsModalOpen}
        onClose={() => setAssetsModalOpen(false)}
        lang={lang}
        onToast={showToast}
      />
    </div>
  );
}
