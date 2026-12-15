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
  X,
} from 'lucide-react';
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
} from '../types/parkingHub';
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
  Icon3DParkingPin,
  Icon3DShieldCheck,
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
  const [rawFinePhoto, setRawFinePhoto] = useState<string>('');
  const [finePhotoCapturedAt, setFinePhotoCapturedAt] = useState<string>('');
  const [finePhoto, setFinePhoto] = useState<string>('');
  const [extractingPlateFromPhoto, setExtractingPlateFromPhoto] = useState<boolean>(false);
  const [vehicleCamOpen, setVehicleCamOpen] = useState<boolean>(false);
  const vehicleCamOpenRef = React.useRef<boolean>(false);
  vehicleCamOpenRef.current = vehicleCamOpen;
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
    setScannerResetKey((k) => k + 1);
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
    if (!checkResult) return;
    if (checkResult.compliant) {
      setProposePanelOpen(false);
      return;
    }
    const fu = activeFollowUpForCheckedPlate;
    const graceExpired = fu ? new Date(fu.dueAt).getTime() <= Date.now() : false;
    // Only auto-open Propose Violation when it's an immediate zero-grace rule violation OR 5m grace has already expired
    setProposePanelOpen(Boolean(checkResult.zeroGrace || graceExpired));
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
        setIncomingTaskPopup(freshDispatched);
      }
      setMyHistory(Array.isArray(data.myHistory) ? data.myHistory : []);
      const nextAreas: ParkingArea[] = Array.isArray(data.parkingAreas) ? data.parkingAreas : [];
      const nextZones: ParkingZone[] = Array.isArray(data.zones) ? data.zones : [];
      const nextSpaces: ParkingSpace[] = Array.isArray(data.spaces) ? data.spaces : [];
      setParkingAreas(nextAreas);
      setZones(nextZones);
      setSpaces(nextSpaces);
      setFollowUps(Array.isArray(data.followUps) ? data.followUps : []);
      setReturnedCases(Array.isArray(data.returnedCases) ? data.returnedCases : []);
      setRecentCitations(Array.isArray(data.recentCitations) ? data.recentCitations : []);
      setAreaCases(Array.isArray(data.areaCases) ? data.areaCases : []);
      setObservedVehicles(Array.isArray(data.observedVehicles) ? data.observedVehicles : []);
      setCustomerPaidSessions(Array.isArray(data.customerPaidSessions) ? data.customerPaidSessions : []);
      if (data.finesConfig) {
        setFinesConfig(data.finesConfig);
      }
      setSelectedAreaId((prev) => {
        if (prev === 'ALL') return 'ALL';
        if (prev && nextAreas.some((a) => a.id === prev)) return prev;
        const pilot = nextAreas.find((a) => a.id === 'PA-04' || /pilot/i.test(a.name));
        return pilot?.id || nextAreas[0]?.id || 'ALL';
      });
      setCheckZoneId((prev) => {
        if (prev && nextZones.some((z) => z.id === prev)) return prev;
        const preferred =
          nextZones.find((z) => nextSpaces.some((s) => s.zoneId === z.id && s.status !== 'free')) ||
          nextZones[0];
        return preferred?.id || '';
      });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load field tasks');
    }
  }, [showToast]);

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

  // Compute geofence compliance (10m radius around assigned area/slots; Moscow Pilot PA-04/PZ_A1 exempted)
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
      isWithinRadius: rounded <= 10,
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
            openFollowUp: Boolean(opts?.openFollowUp),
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
        const actionTaken: VehicleArchiveAction = opts?.openFollowUp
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
          if (data.postGraceViolationSuggested) {
            setReinspectFollowUpId(data.followUp.id);
            setProposePanelOpen(true);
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
        setInquiryModalOpen(true);
        void loadFieldState();
        if (data.postGraceViolationSuggested) {
          showToast(
            'ok',
            pickLang(lang, {
              en: `Grace expired — Violation suggested (Ref: ${data.caseItem?.id || data.followUp?.caseId || data.followUp?.id}). Confirm vehicle & submit or close.`,
              ar: `انتهت المهلة — مخالفة مقترحة (مرجع: ${data.caseItem?.id || data.followUp?.caseId || data.followUp?.id}). أكّد حالة المركبة للإرسال أو الإغلاق.`,
            })
          );
        } else if (opts?.openFollowUp && data.followUp) {
          setNowMs(Date.now());
          showToast(
            'ok',
            pickLang(lang, {
              en: `5-minute grace countdown started · Case ${data.caseItem?.id || data.followUp.caseId || data.followUp.id}`,
              ar: `تم بدء عدّاد مهلة 5 دقائق · الحالة ${data.caseItem?.id || data.followUp.caseId || data.followUp.id}`,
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
          photoUrl: closePhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to close task');
      setClosingTask(null);
      setCloseNote('');
      setClosePhoto('');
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
    async (photoDataUrl: string) => {
      if (!photoDataUrl) return;
      setExtractingPlateFromPhoto(true);
      setCheckResult(null);
      setLastVerifiedKey('');
      let autoValidated = false;
      try {
        const cleanBase64 = photoDataUrl.includes(',') ? photoDataUrl.split(',')[1] : photoDataUrl;
        const res = await authFetch('/api/anpr/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: cleanBase64,
            mimeType: 'image/jpeg',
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
              setPlateEmirate(nextEmirate);
              setPlateCode(nextCode);
              setPlateNumber(nextNumber);
              if (rec.plateCategory) setPlateCategory(rec.plateCategory);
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
                plate: detectedFullPlate,
                timestampIso: new Date().toISOString(),
              });
              setFinePhoto(stampedForPreview);
              autoValidated = true;
              showToast(
                'ok',
                pickLang(lang, {
                  en: `ANPR read ${detectedFullPlate} — review or modify if needed, then click Inquiry to create & log the case.`,
                  ar: `قرأ النظام ${detectedFullPlate} — راجع أو عدّل اللوحة ثم اضغط استعلام لتسجيل الحالة.`,
                })
              );
            }
          }
        }
        if (!autoValidated) {
          showToast(
            'err',
            pickLang(lang, {
              en: 'Photo attached — enter the plate number above, then click Inquiry to log.',
              ar: 'تم إرفاق الصورة — أدخل رقم اللوحة أعلاه ثم اضغط استعلام للتسجيل.',
            })
          );
        }
      } catch {
        // Keep photo attached; inspector will enter/verify plate and click Inquiry explicitly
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

  const handleIssueFine = async () => {
    if (!formattedCheckPlate) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/field/fine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: formattedCheckPlate,
          zoneId: checkZoneId,
          spaceId: checkSpaceId,
          violationType: fineType,
          note: fineNote,
          imageUrl: finePhoto,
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
    return [...followUps].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [followUps]);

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
    { id: 'check', icon: ScanLine, label: pickLang(lang, { en: 'Scan', ar: 'فحص' }) },
    {
      id: 'vehicles',
      icon: Car,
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
      icon: Clock,
      label: pickLang(lang, { en: '5m Grace', ar: 'المهلة' }),
      count: followUps.length,
      urgent: expiredFollowUpsCount > 0,
    },
    {
      id: 'tasks',
      icon: ClipboardList,
      label: pickLang(lang, { en: 'Tasks', ar: 'المهام' }),
      count: myTasks.length + returnedCases.length,
      urgent: returnedCases.length > 0,
    },
    {
      id: 'history',
      icon: History,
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
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-extrabold cursor-pointer ${
                inspector?.status === 'off_duty'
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
              disabled={isViewOnlyMode}
              onClick={() => {
                setTab('check');
                if (typeof window !== 'undefined' && window.isSecureContext && Boolean(navigator.mediaDevices)) {
                  setVehicleCamOpen(true);
                } else {
                  const el = document.getElementById('inspector-evidence-photo-section');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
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
                    {pickLang(lang, { en: '5m Grace', ar: 'مهلة 5د' })}
                  </div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-400 leading-tight">
                    {followUps.length}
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
                  className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-sm shadow-sky-600/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/15 text-white' : 'bg-slate-100 dark:bg-slate-800 text-[#0054A6] dark:text-sky-400'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                    </span>
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-extrabold tabular-nums ${
                        active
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
                    en: `${expiredFollowUpsCount} vehicle(s) finished 10-min grace — Tap to re-inspect`,
                    ar: `${expiredFollowUpsCount} مركبة انتهت مهلتها (5 دقائق) — اضغط لإعادة الفحص`,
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
              className={`px-4 py-3 rounded-2xl text-xs font-semibold border flex items-center gap-2.5 ${
                toast.tone === 'ok'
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
                            en: 'Returned by Control Room for Evidence',
                            ar: 'مخالفات مُعادة من غرفة العمليات لاستكمال الأدلة',
                          })}
                        </h2>
                        <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                          {pickLang(lang, {
                            en: 'Attach updated photo/note and resubmit for auditor approval.',
                            ar: 'أرفق صورة أو ملاحظة محدثة وأعد إرسالها للمدقق.',
                          })}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                      {returnedCases.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {returnedCases.map((rc) => (
                      <div
                        key={rc.id}
                        className="p-3 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-amber-200/80 dark:border-amber-800/60 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                            {rc.id} · {rc.plate}
                          </div>
                          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                            {rc.zoneId} / {rc.spaceId}
                          </span>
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
                        <div className="grid grid-cols-2 gap-2">
                          <label className="min-h-[40px] px-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0054A6] bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer">
                            <Camera className="w-3.5 h-3.5 text-[#0054A6]" />
                            <span className="truncate">
                              {resubmitPhotos[rc.id]
                                ? pickLang(lang, { en: 'Photo Ready ✓', ar: 'الصورة جاهزة ✓' })
                                : pickLang(lang, { en: 'New Photo', ar: 'صورة جديدة' })}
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
                            className="min-h-[40px] px-3 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {pickLang(lang, { en: 'Resubmit', ar: 'إعادة إرسال' })}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-extrabold text-[#0F2942] dark:text-white">
                    {pickLang(lang, { en: 'Dispatched Field Tasks', ar: 'المهام الميدانية الموجهة' })}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pickLang(lang, {
                      en: 'Live sync with Operations Center dispatch queue',
                      ar: 'مزامنة مباشرة مع جدول التوجيه في غرفة العمليات',
                    })}
                  </p>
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
                      en: 'Dispatches from Operations appear immediately. You can run proactive plate photo checks anytime.',
                      ar: 'ستظهر بلاغات غرفة العمليات هنا فور توجيهها. يمكنك إجراء فحص ميداني فوري للوحات في أي وقت.',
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

                  return (
                    <article
                      key={task.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                            <span className="font-bold text-[#0054A6] dark:text-sky-400">{task.id}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                task.severity === 'high'
                                  ? 'font-bold text-rose-600 dark:text-rose-400'
                                  : task.severity === 'medium'
                                    ? 'font-bold text-amber-600 dark:text-amber-400'
                                    : 'font-semibold text-slate-600 dark:text-slate-300'
                              }
                            >
                              {task.severity === 'high'
                                ? pickLang(lang, { en: 'High Priority', ar: 'أولوية عالية' })
                                : task.severity === 'medium'
                                  ? pickLang(lang, { en: 'Standard Priority', ar: 'أولوية متوسطة' })
                                  : pickLang(lang, { en: 'Routine', ar: 'اعتيادي' })}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {stageLabel(task.stage)}
                            </span>
                          </div>
                          <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {isRtl ? task.titleAr : task.title}
                          </h2>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {isRtl ? task.descriptionAr : task.description}
                          </p>
                        </div>

                        {task.plate && <UaeLicensePlate plate={task.plate} size="sm" />}
                      </div>

                      {/* Location & Quick Navigation Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                          <MapPin className="w-4 h-4 text-[#0054A6] shrink-0" />
                          <span>
                            {task.zoneName} · {task.spaceId}
                          </span>
                        </span>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleJumpToInspectTask(task)}
                            className="inline-flex items-center gap-1 text-[#0054A6] dark:text-sky-400 font-bold hover:underline cursor-pointer"
                          >
                            <ScanLine className="w-3.5 h-3.5" />
                            <span>{pickLang(lang, { en: 'Inspect Plate', ar: 'فحص اللوحة' })}</span>
                          </button>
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
                                className={`h-1.5 rounded-full transition-colors ${
                                  completed ? 'bg-[#0054A6]' : 'bg-slate-200 dark:bg-slate-800'
                                }`}
                              />
                              <div
                                className={`text-[10.5px] font-semibold truncate ${
                                  completed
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

                      {/* Clear Primary Next-Step CTA + Close Action */}
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        {nextStage && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdvanceStage(task.id, nextStage)}
                            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {nextStage === 'accepted'
                              ? pickLang(lang, { en: 'Accept Task', ar: 'قبول المهمة' })
                              : nextStage === 'en_route'
                                ? pickLang(lang, { en: 'Start En Route', ar: 'الانطلاق للموقع' })
                                : pickLang(lang, { en: 'Confirm Arrival on Site', ar: 'تأكيد الوصول للموقع' })}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setClosingTask(task);
                            setCloseOutcome('resolved');
                            setCloseNote('');
                            setClosePhoto('');
                          }}
                          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            nextStage
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-600 hover:text-white'
                              : 'flex-1 bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {pickLang(lang, { en: 'Close Task with Photo', ar: 'إغلاق المهمة بصورة' })}
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* ===================== TAB 2: SMART TABLET/MOBILE PLATE SCAN WORKSTATION ===================== */}
          {tab === 'check' && (
            <div className="space-y-3.5">
              {/* Geofence View-Only Banner (Shown when outside 10m of non-Moscow assigned area) */}
              {isViewOnlyMode && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Lock className="w-4.5 h-4.5 text-amber-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                        {pickLang(lang, {
                          en: 'View-Only Mode — Outside Assigned Parking Area (10m Geofence)',
                          ar: 'وضع العرض فقط — خارج نطاق 10 أمتار من منطقة المواقف المخصصة',
                        })}
                      </div>
                      <div className="text-[11px] text-amber-800 dark:text-amber-300">
                        {pickLang(lang, {
                          en: `You can view tasks, map & instructions, but inspection/inquiry is locked until you are within 10m of ${activeAssignedArea?.name || 'the area'}${geofence.distanceMeters !== null ? ` (currently ${geofence.distanceMeters}m away)` : ''}.`,
                          ar: `يمكنك استعراض المهام والخريطة فقط؛ التفتيش والاستعلام مغلق حتى تتواجد ضمن 10 أمتار من ${activeAssignedArea?.nameAr || activeAssignedArea?.name || 'المنطقة'}.`,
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
                          className={`h-full px-3 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                            showAreaMap && areaViewMode === 'map'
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
                          className={`h-full px-3 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                            showAreaMap && areaViewMode === 'slots'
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

              {/* Smart 3-Step Enforcement Progress Bar */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-2.5 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon3DCameraLens className="w-8 h-8 shrink-0" />
                  <div className="min-w-0">
                    <h1 className="text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white truncate">
                      {pickLang(lang, { en: 'Smart Plate Inspection', ar: 'التفتيش الذكي للوحات' })}
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {pickLang(lang, {
                        en: 'Take Photo → Auto-Fill Emirate Plate → Verify → 5m Grace or Audit',
                        ar: 'صوّر المركبة ← استخراج تلقائي للوحة ← تحقق ← مهلة 5د أو تدقيق',
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                  <span
                    className={`px-2.5 py-1 rounded-full ${
                      formattedCheckPlate
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-[#0054A6] text-white'
                    }`}
                  >
                    1. {pickLang(lang, { en: 'Plate', ar: 'اللوحة' })}
                  </span>
                  <span className="text-slate-300">→</span>
                  <span
                    className={`px-2.5 py-1 rounded-full ${
                      checkResult
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : formattedCheckPlate
                          ? 'bg-[#0054A6] text-white'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    2. {pickLang(lang, { en: 'Verify', ar: 'تحقق' })}
                  </span>
                  <span className="text-slate-300">→</span>
                  <span
                    className={`px-2.5 py-1 rounded-full ${
                      checkResult && !checkResult.compliant
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    3. {pickLang(lang, { en: 'Action', ar: 'إجراء' })}
                  </span>
                </div>
              </div>

              {/* Adaptive Tablet Split-Screen (Left: Capture & Emirate Plate | Right: Verdict & Enforcement Deck) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                {/* LEFT PANE: Unified Vehicle Photo (Above Plate) + Interactive Emirate Plate + Bay Selection */}
                <div className="md:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-4 shadow-2xs">
                {/* Live Interactive Emirate License Plate Input — Photo Shown ABOVE Plate Template */}
                <form onSubmit={handlePlateCheckSubmit} className="space-y-4">
                  {/* Vehicle Evidence Photo (Shown Directly Above the Plate Frame so Inspector Sees Photo While Editing Plate) */}
                  <div id="inspector-evidence-photo-section" className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400 shrink-0" />
                        <span>
                          {pickLang(lang, {
                            en: 'Vehicle Evidence Photo (Auto-Reads Plate · Stamped)',
                            ar: 'صورة المركبة كدليل (قراءة تلقائية للوحة · مختومة)',
                          })}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {formattedCheckPlate && (
                          <span className="px-2 py-0.5 rounded-md bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300 font-mono text-[10.5px] font-extrabold">
                            {formattedCheckPlate}
                          </span>
                        )}
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {selectedAreaId} · {checkSpaceId || '—'} · {inspector?.id || user.inspectorId || 'INS'}
                        </span>
                      </div>
                    </div>
                    {finePhoto && (
                      <div className="rounded-2xl overflow-hidden border border-emerald-300/80 dark:border-emerald-800 bg-slate-950 shadow-2xs">
                        <div className="relative">
                          <img
                            src={finePhoto}
                            alt="Stamped vehicle evidence"
                            className="w-full max-h-52 object-contain bg-slate-950"
                          />
                          <button
                            type="button"
                            onClick={clearCapturedPhoto}
                            title={pickLang(lang, { en: 'Clear captured photo', ar: 'مسح الصورة الملتقطة' })}
                            aria-label={pickLang(lang, { en: 'Clear captured photo', ar: 'مسح الصورة الملتقطة' })}
                            className="absolute top-2 end-2 w-8 h-8 rounded-xl bg-slate-900/80 hover:bg-rose-600 text-white border border-white/20 backdrop-blur-xs flex items-center justify-center shadow-md cursor-pointer transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          {extractingPlateFromPhoto && (
                            <div className="absolute top-2.5 inset-x-3 flex justify-center">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/90 text-sky-200 border border-sky-400/40 text-[11px] font-bold shadow-md">
                                <ScanLine className="w-3.5 h-3.5 animate-pulse text-sky-400" />
                                <span>
                                  {pickLang(lang, {
                                    en: 'Extracting plate number into frame...',
                                    ar: 'جاري استخراج رقم اللوحة داخل الإطار...',
                                  })}
                                </span>
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="px-3 py-1.5 bg-emerald-950/90 text-emerald-200 flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-semibold truncate">
                            {pickLang(lang, {
                              en: 'Stamped with Parking ID, Slot ID, Inspector ID & Date/Time ✓',
                              ar: 'مختومة برقم المنطقة والموقف ورقم المفتش والتاريخ والوقت ✓',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={clearCapturedPhoto}
                            className="px-2 py-0.5 rounded-md bg-white/15 hover:bg-rose-500/80 text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{pickLang(lang, { en: 'Clear', ar: 'مسح' })}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Prominent 3D-Icon Smart Scan CTA (Opens Full Plate Properties + Photo + Auto-Read + Verify Popup) */}
                    <button
                      type="button"
                      disabled={isViewOnlyMode}
                      onClick={() => setScanPopupOpen(true)}
                      className="group relative overflow-hidden w-full p-3 rounded-2xl bg-gradient-to-r from-[#0B2239] via-[#0054A6] to-[#0E7490] hover:brightness-110 active:scale-[0.99] text-white shadow-lg shadow-[#0054A6]/25 ring-2 ring-[#0054A6]/20 hover:ring-sky-400/50 focus:outline-none focus:ring-4 focus:ring-sky-400/40 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                    >
                      <div className="pointer-events-none absolute -end-8 -top-8 w-28 h-28 rounded-full bg-emerald-400/20 blur-2xl group-hover:bg-emerald-300/30 transition-colors" />
                      <div className="relative flex items-center gap-3 min-w-0 text-start">
                        <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs flex items-center justify-center shadow-inner shrink-0 group-hover:scale-105 transition-transform">
                          <Icon3DCameraLens className="w-8 h-8 drop-shadow-sm" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold tracking-tight flex items-center gap-2">
                            <span>{pickLang(lang, { en: 'Scan Vehicle & Plate', ar: 'مسح المركبة واللوحة' })}</span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/40 text-emerald-200 text-[9.5px] font-mono font-extrabold uppercase">
                              ANPR
                            </span>
                          </div>
                          <div className="text-[11px] text-sky-100/90 truncate">
                            {pickLang(lang, {
                              en: 'Open smart popup · Photo, auto-read UAE plate & verify',
                              ar: 'فتح النافذة الذكية · الصورة والقراءة التلقائية والتحقق',
                            })}
                          </div>
                        </div>
                      </div>
                      <span className="relative px-3 py-1.5 rounded-xl bg-white text-[#0F2942] text-xs font-extrabold shadow-xs shrink-0 group-hover:bg-emerald-300 transition-colors">
                        {pickLang(lang, { en: 'Scan', ar: 'مسح' })}
                      </span>
                    </button>
                  </div>
                </form>
              </div>

              {/* RIGHT PANE: Sticky Smart Verdict, Re-Inspection Verification & Enforcement Deck */}
              <div className="md:col-span-5 md:sticky md:top-18 space-y-3.5">
                {/* Re-Inspection Verification Gate (Shows Real Initial Photo + Presence Selector + Fresh Evidence Requirement) */}
                {activeReinspectFollowUp && (
                  <div className="bg-gradient-to-br from-amber-50/95 via-white to-white dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900 rounded-2xl p-4 border-2 border-amber-400/80 dark:border-amber-700 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon3DClockGrace className="w-7 h-7 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-amber-950 dark:text-amber-200 truncate">
                            {pickLang(lang, {
                              en: `Re-Inspection Verification · ${activeReinspectFollowUp.plate}`,
                              ar: `التحقق من إعادة التفتيش · ${activeReinspectFollowUp.plate}`,
                            })}
                          </div>
                          <div className="text-[10.5px] font-mono text-amber-800/80 dark:text-amber-300/80 truncate">
                            {activeReinspectFollowUp.zoneId} / {activeReinspectFollowUp.spaceId} ·{' '}
                            {new Date(activeReinspectFollowUp.openedAt).toLocaleTimeString('en-GB', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReinspectFollowUpId(null);
                          setReinspectPresence('');
                        }}
                        className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-slate-800 text-amber-900 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                        aria-label="Exit re-inspection mode"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Real Initial Observation Photo of This Vehicle */}
                    <div className="space-y-1">
                      <div className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, {
                          en: 'Initial Vehicle Photo (5m Ago):',
                          ar: 'الصورة الأولى للمركبة (قبل 5 دقائق):',
                        })}
                      </div>
                      {activeReinspectFollowUp.initialPhotoUrl ? (
                        <img
                          src={activeReinspectFollowUp.initialPhotoUrl}
                          alt={`Initial capture ${activeReinspectFollowUp.plate}`}
                          className="w-full max-h-40 object-contain rounded-xl bg-slate-950 border border-amber-300/70 dark:border-amber-800"
                        />
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-500 text-center">
                          {pickLang(lang, {
                            en: 'No initial photo archived for this older follow-up.',
                            ar: 'لا توجد صورة أولية محفوظة لهذه المتابعة السابقة.',
                          })}
                        </div>
                      )}
                    </div>

                    {/* Step 1: Select Whether Vehicle Still Exists in Slot */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                        {pickLang(lang, {
                          en: '1. Is the vehicle still parked in this slot?',
                          ar: '1. هل المركبة ما زالت متوقفة في الموقف؟',
                        })}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setReinspectPresence('present')}
                          className={`min-h-[42px] px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                            reinspectPresence === 'present'
                              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-rose-400'
                          }`}
                        >
                          {pickLang(lang, { en: 'Yes — Still Present', ar: 'نعم — ما زالت موجودة' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setReinspectPresence('left')}
                          className={`min-h-[42px] px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                            reinspectPresence === 'left'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-emerald-400'
                          }`}
                        >
                          {pickLang(lang, { en: 'No — Vehicle Not Found', ar: 'لا — المركبة غير موجودة' })}
                        </button>
                      </div>
                    </div>

                    {/* Step 2: Capture Fresh Stamped Re-Inspection Photo */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                        {pickLang(lang, {
                          en: '2. Capture fresh stamped re-inspection photo (Required):',
                          ar: '2. التقط صورة إعادة التفتيش المختومة (إلزامي):',
                        })}
                      </div>
                      {finePhoto ? (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                          <span>
                            {pickLang(lang, {
                              en: 'Fresh Re-Inspection Photo Stamped ✓',
                              ar: 'تم ختم صورة إعادة التفتيش ✓',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() => setVehicleCamOpen(true)}
                            className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {pickLang(lang, { en: 'Retake', ar: 'إعادة' })}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setVehicleCamOpen(true)}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          <span>
                            {pickLang(lang, {
                              en: 'Take / Upload Re-Inspection Photo',
                              ar: 'التقاط / رفع صورة إعادة التفتيش',
                            })}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Action when Vehicle Not Found: Mandatory Empty-Bay Evidence Photo Required */}
                    {reinspectPresence === 'left' && (
                      <div className="space-y-2 pt-1">
                        <div
                          className={`px-3 py-2 rounded-xl border text-[11px] font-semibold ${
                            finePhoto
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                              : 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {finePhoto
                            ? pickLang(lang, {
                                en: 'Empty-bay evidence photo captured ✓ Ready to end case as Vehicle Not Found.',
                                ar: 'تم إرفاق صورة الموقف الفارغ ✓ جاهز لإنهاء الحالة كمركبة غير موجودة.',
                              })
                            : pickLang(lang, {
                                en: 'Evidence photo is mandatory (take or upload a photo of the empty bay to close as Vehicle Not Found).',
                                ar: 'صورة الدليل إلزامية (التقط أو ارفع صورة للموقف الفارغ لإغلاق الحالة كمركبة غير موجودة).',
                              })}
                        </div>
                        <button
                          type="button"
                          disabled={busy || !finePhoto}
                          onClick={() =>
                            handleClearFollowUp(activeReinspectFollowUp.id, {
                              reinspectPhotoUrl: finePhoto,
                              vehiclePresent: false,
                              closeReason: 'vehicle_not_found',
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {pickLang(lang, {
                              en: 'End Case — Reason: Vehicle Not Found',
                              ar: 'إنهاء الحالة — السبب: المركبة غير موجودة',
                            })}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Instant Compliance Verdict OR Smart Ready Prompt */}
                {checkResult ? (
                  <div
                    className={`p-4 rounded-2xl border space-y-2.5 shadow-2xs ${
                      checkResult.compliant
                        ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                        : 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        {checkResult.compliant ? (
                          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                        )}
                        <span>
                          {checkResult.compliant
                            ? pickLang(lang, { en: 'Compliant — Close Observation', ar: 'ملتزم — إغلاق حالة الرصد' })
                            : checkResult.zeroGrace
                              ? pickLang(lang, { en: 'Rule Violation — Immediate Audit', ar: 'مخالفة ضوابط — إرسال فوري للتدقيق' })
                              : pickLang(lang, { en: 'Unpaid — 5m Grace Required', ar: 'غير مدفوع — مهلة 5 دقائق' })}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold">{checkResult.plate || formattedCheckPlate}</span>
                    </div>
                    <p className="text-xs leading-relaxed opacity-90">{checkResult.summary}</p>
                    {!checkResult.compliant && !checkResult.zeroGrace && (
                      <div className="pt-1.5">
                        {activeFollowUpForCheckedPlate ? (
                          (() => {
                            const cd = formatGraceCountdown(activeFollowUpForCheckedPlate.dueAt, nowMs);
                            const expired = cd.remainingSec <= 0;
                            return (
                              <div
                                className={`p-3 rounded-xl border space-y-2 ${
                                  expired
                                    ? 'bg-rose-100/80 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700'
                                    : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <Clock
                                      className={`w-4 h-4 shrink-0 ${
                                        expired
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-amber-700 dark:text-amber-400 animate-pulse'
                                      }`}
                                    />
                                    <div>
                                      <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                                        {expired
                                          ? pickLang(lang, {
                                              en: '5m Grace Expired — Ready for Audit',
                                              ar: 'انتهت مهلة 5 دقائق — جاهز للإرسال للتدقيق',
                                            })
                                          : pickLang(lang, {
                                              en: '5-Min Grace Active',
                                              ar: 'مهلة 5 دقائق نشطة',
                                            })}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`font-mono text-lg font-extrabold tabular-nums ${
                                        expired
                                          ? 'text-rose-700 dark:text-rose-300'
                                          : 'text-amber-800 dark:text-amber-300'
                                      }`}
                                    >
                                      {cd.label}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => openClearObservationModal(activeFollowUpForCheckedPlate)}
                                      className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}</span>
                                    </button>
                                  </div>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-1000 ${
                                      expired ? 'bg-rose-600' : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${expired ? 100 : cd.pctRemaining}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runPlateComplianceCheck(formattedCheckPlate, { openFollowUp: true })}
                            className="w-full min-h-[42px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                          >
                            <Clock className="w-4 h-4" />
                            <span>{pickLang(lang, { en: 'Start 5-Min Grace Timer', ar: 'بدء عدّاد مهلة 5 دقائق' })}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-gradient-to-br from-sky-50/90 to-white dark:from-slate-900 dark:to-slate-900/90 rounded-2xl p-4 border border-sky-200/70 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <Icon3DShieldCheck className="w-8 h-8 shrink-0" />
                      <div>
                        <div className="text-xs font-extrabold text-[#0F2942] dark:text-white">
                          {pickLang(lang, { en: 'Live Compliance Verdict', ar: 'نتيجة الفحص الفوري' })}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {pickLang(lang, {
                            en: 'Scan or enter a plate on the left to check payment & permits.',
                            ar: 'صوّر أو أدخل اللوحة للتحقق من الدفع والتصريح.',
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Smart Collapsible Dropdown Panel: Propose Violation for Audit (Only Shown When Violation Exists or Explicitly Opened) */}
                {(() => {
                  const activeViolation =
                    violationChips.find((v) => v.value === fineType) || violationChips[0];
                  const isSelectedZeroGrace = activeViolation.zeroGrace;
                  const followUpCd = activeFollowUpForCheckedPlate
                    ? formatGraceCountdown(activeFollowUpForCheckedPlate.dueAt, nowMs)
                    : null;
                  const isGraceRunning = Boolean(followUpCd && followUpCd.remainingSec > 0);
                  const isGraceExpired = Boolean(followUpCd && followUpCd.remainingSec <= 0);
                  const hasActiveViolationToPropose = Boolean(
                    checkResult &&
                      !checkResult.compliant &&
                      (checkResult.zeroGrace || isGraceExpired || Boolean(activeReinspectFollowUp))
                  );
                  if (!hasActiveViolationToPropose && !proposePanelOpen) {
                    return null;
                  }
                  const isCompliantForBranchA = Boolean(checkResult?.compliant) && !isSelectedZeroGrace;
                  const needsGraceStartFirst =
                    !isSelectedZeroGrace &&
                    Boolean(
                      checkResult &&
                        !checkResult.compliant &&
                        !checkResult.zeroGrace &&
                        !activeFollowUpForCheckedPlate
                    );
                  const needsReinspectPresence =
                    Boolean(activeReinspectFollowUp) && reinspectPresence !== 'present';
                  const isViolationLockedByState =
                    isCompliantForBranchA ||
                    (!isSelectedZeroGrace && isGraceRunning) ||
                    needsGraceStartFirst ||
                    needsReinspectPresence;
                  const cannotSubmitViolation =
                    busy || !formattedCheckPlate || !finePhoto || isViolationLockedByState;

                  const submitLabel = activeReinspectFollowUp && reinspectPresence === 'left'
                    ? pickLang(lang, {
                        en: 'Vehicle Left — Use Close Observation Above',
                        ar: 'المركبة غادرت — أغلق الحالة أعلاه',
                      })
                    : activeReinspectFollowUp && !reinspectPresence
                      ? pickLang(lang, {
                          en: 'Confirm Vehicle Presence Above First',
                          ar: 'حدّد وجود المركبة أعلاه أولاً',
                        })
                      : isCompliantForBranchA
                    ? pickLang(lang, {
                        en: 'Vehicle Compliant — Violation Locked',
                        ar: 'المركبة ملتزمة — لا توجد مخالفة',
                      })
                    : !isSelectedZeroGrace && isGraceRunning && followUpCd
                      ? pickLang(lang, {
                          en: `5m Grace Active (${followUpCd.label}) — Send Locked`,
                          ar: `مهلة السماح نشطة (${followUpCd.label}) — الإرسال مقفل`,
                        })
                      : needsGraceStartFirst
                        ? pickLang(lang, {
                            en: 'Start 5-Min Grace Timer First',
                            ar: 'ابدأ مهلة الـ 5 دقائق أولاً',
                          })
                        : !finePhoto
                          ? pickLang(lang, {
                              en: 'Attach Evidence Photo to Submit',
                              ar: 'أرفق صورة الإثبات للإرسال',
                            })
                          : pickLang(lang, {
                              en: 'Submit Proposed Violation for Audit',
                              ar: 'إرسال مخالفة مقترحة للتدقيق',
                            });

                  return (
                    <div
                      className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm overflow-hidden transition-opacity ${
                        isViolationLockedByState && !proposePanelOpen
                          ? 'border-slate-200/70 dark:border-slate-800/70 opacity-65'
                          : 'border-slate-200/90 dark:border-slate-800'
                      }`}
                    >
                      {/* Clickable Dropdown Panel Header */}
                      <button
                        type="button"
                        onClick={() => setProposePanelOpen((v) => !v)}
                        aria-expanded={proposePanelOpen}
                        className="w-full p-3.5 sm:p-4 flex items-center justify-between gap-3 bg-gradient-to-r from-rose-50/80 via-white to-white dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 hover:from-rose-50 dark:hover:from-rose-950/45 transition-colors cursor-pointer text-start"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon3DFineTicket className="w-8 h-8 shrink-0 drop-shadow-xs" />
                          <div className="min-w-0">
                            <h2 className="text-xs sm:text-sm font-extrabold text-rose-700 dark:text-rose-400 truncate">
                              {pickLang(lang, {
                                en: 'Propose Violation for Audit',
                                ar: 'تسجيل مخالفة مقترحة للتدقيق',
                              })}
                            </h2>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                              <span>{isRtl ? activeViolation.labelAr : activeViolation.labelEn}</span>
                              <span>·</span>
                              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                                AED {activeViolation.aed}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              activeViolation.zeroGrace
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {activeViolation.zeroGrace
                              ? pickLang(lang, { en: 'Immediate', ar: 'فوري' })
                              : pickLang(lang, { en: '5m Grace', ar: 'مهلة 5د' })}
                          </span>
                          <span
                            className={`w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-transform duration-200 ${
                              proposePanelOpen ? 'rotate-180' : ''
                            }`}
                          >
                            <ChevronDown className="w-4 h-4" />
                          </span>
                        </div>
                      </button>

                      {/* Collapsible Body */}
                      {proposePanelOpen && (
                        <div className="p-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                          {/* Custom Styled Smart Violation Dropdown */}
                          <div className="relative">
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              {pickLang(lang, { en: 'Violation Type', ar: 'نوع المخالفة' })}
                            </label>
                            <button
                              type="button"
                              onClick={() => setViolationMenuOpen((v) => !v)}
                              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15 shadow-2xs flex items-center justify-between gap-2 transition-all cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    activeViolation.zeroGrace ? 'bg-rose-500' : 'bg-amber-500'
                                  }`}
                                />
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {isRtl ? activeViolation.labelAr : activeViolation.labelEn}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono text-xs font-extrabold text-rose-700 dark:text-rose-300">
                                  AED {activeViolation.aed}
                                </span>
                                <ChevronDown
                                  className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                                    violationMenuOpen ? 'rotate-180 text-rose-600' : ''
                                  }`}
                                />
                              </div>
                            </button>

                            {violationMenuOpen && (
                              <div className="mt-1.5 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl space-y-1">
                                {violationChips.map((vc) => {
                                  const selected = fineType === vc.value;
                                  return (
                                    <button
                                      key={vc.value}
                                      type="button"
                                      onClick={() => {
                                        setFineType(vc.value);
                                        setViolationMenuOpen(false);
                                      }}
                                      className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-start transition-colors cursor-pointer ${
                                        selected
                                          ? 'bg-rose-600 text-white'
                                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span
                                          className={`w-2 h-2 rounded-full shrink-0 ${
                                            selected
                                              ? 'bg-white'
                                              : vc.zeroGrace
                                                ? 'bg-rose-500'
                                                : 'bg-amber-500'
                                          }`}
                                        />
                                        <span className="text-xs font-bold truncate">
                                          {isRtl ? vc.labelAr : vc.labelEn}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0 text-[10.5px]">
                                        <span className="font-mono font-bold">AED {vc.aed}</span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded-md font-bold ${
                                            selected
                                              ? 'bg-white/20 text-white'
                                              : vc.zeroGrace
                                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                          }`}
                                        >
                                          {vc.zeroGrace
                                            ? pickLang(lang, { en: 'Immediate', ar: 'فوري' })
                                            : pickLang(lang, { en: '5m Grace', ar: 'مهلة 5د' })}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* 1-Tap Quick Field Note Chips + Custom Input */}
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1.5">
                              {quickNotes.map((qn, idx) => {
                                const text = isRtl ? qn.ar : qn.en;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => setFineNote(text)}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                                      fineNote === text
                                        ? 'bg-[#0054A6] text-white border-[#0054A6]'
                                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#0054A6]'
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
                              placeholder={pickLang(lang, {
                                en: 'Field observation note...',
                                ar: 'ملاحظة المفتش الميدانية...',
                              })}
                              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 shadow-2xs text-xs text-slate-900 dark:text-white outline-none"
                            />
                          </div>

                          {finePhoto ? (
                            <div className="flex items-center gap-2.5 p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
                              <img
                                src={finePhoto}
                                alt="Citation evidence"
                                className="w-20 h-14 object-cover rounded-lg border border-emerald-200 dark:border-emerald-700 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                                  {pickLang(lang, { en: 'Evidence Photo Ready', ar: 'صورة الإثبات جاهزة' })}
                                </div>
                                <div className="text-[10.5px] text-emerald-700/80 dark:text-emerald-400/80 truncate">
                                  {pickLang(lang, { en: 'Auto-attached for audit', ar: 'مرفقة تلقائياً للتدقيق' })}
                                </div>
                              </div>
                              <label className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center cursor-pointer">
                                <span>{pickLang(lang, { en: 'Replace', ar: 'تبديل' })}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handleVehicleEvidenceUpload(e.target.files?.[0])}
                                />
                              </label>
                            </div>
                          ) : (
                            <label className="min-h-[44px] flex items-center justify-center gap-2 p-2.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0054A6] cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">
                              <Upload className="w-4 h-4 text-[#0054A6]" />
                              <span>
                                {pickLang(lang, {
                                  en: 'Capture / Upload Evidence Photo',
                                  ar: 'التقاط / رفع صورة الإثبات',
                                })}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleVehicleEvidenceUpload(e.target.files?.[0])}
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            disabled={cannotSubmitViolation}
                            onClick={handleIssueFine}
                            className={`w-full min-h-[46px] rounded-xl text-xs font-extrabold transition-all ${
                              cannotSubmitViolation
                                ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed shadow-none'
                                : 'bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 shadow-md shadow-rose-600/20 text-white cursor-pointer'
                            }`}
                          >
                            {submitLabel}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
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
                if (rec.followUpId) {
                  setReinspectFollowUpId(rec.followUpId);
                  setReinspectPresence('');
                } else {
                  setReinspectFollowUpId(null);
                  setReinspectPresence('');
                }
                setProposePanelOpen(Boolean(rec.openViolationPanel));
                setCheckResult(null);
                setLastVerifiedKey('');
                setTab('check');
              }}
            />
          )}

          {/* ===================== TAB 3: DEDICATED 10-MIN GRACE FOLLOW-UP RADAR ===================== */}
          {tab === 'grace' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <Icon3DClockGrace className="w-10 h-10 shrink-0" />
                  <div>
                    <h1 className="text-base font-extrabold text-[#0F2942] dark:text-white">
                      {pickLang(lang, { en: '10-Minute Grace Follow-Up Radar', ar: 'رادار متابعة مهلة الـ 10 دقائق' })}
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {pickLang(lang, {
                        en: 'Expired timers are pinned first. Re-inspect to verify payment or submit for audit.',
                        ar: 'المركبات المنتهية مهلتها تظهر أولاً. أعد الفحص للتحقق من الدفع أو الإرسال للتدقيق.',
                      })}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-extrabold px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 tabular-nums">
                  {sortedFollowUps.length}
                </span>
              </div>

              {sortedFollowUps.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
                  <Icon3DShieldCheck className="w-12 h-12 mx-auto" />
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {pickLang(lang, { en: 'No active 10-minute grace timers', ar: 'لا توجد مهلات متابعة نشطة حالياً' })}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pickLang(lang, {
                      en: 'Scan an unpaid vehicle to start a 10-minute grace countdown.',
                      ar: 'قم بفحص مركبة غير مدفوعة لبدء عدّاد مهلة الـ 10 دقائق.',
                    })}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sortedFollowUps.map((fu) => {
                    const cd = formatGraceCountdown(fu.dueAt, nowMs);
                    const expired = cd.remainingSec <= 0;
                    return (
                      <div
                        key={fu.id}
                        className={`p-4 rounded-2xl border space-y-3 shadow-2xs ${
                          expired
                            ? 'bg-gradient-to-br from-rose-50 to-white dark:from-rose-950/35 dark:to-slate-900 border-rose-300 dark:border-rose-800'
                            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {fu.initialPhotoUrl ? (
                              <img
                                src={fu.initialPhotoUrl}
                                alt={fu.plate}
                                className="w-16 h-12 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-950"
                              />
                            ) : (
                              <div className="w-16 h-12 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                                <Camera className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-sm font-black text-slate-900 dark:text-white truncate">
                                  {fu.plate}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 font-mono text-[10px] font-bold text-[#0054A6] dark:text-sky-400">
                                  {fu.caseId || fu.id}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                                {fu.zoneId} / {fu.spaceId}
                              </div>
                            </div>
                          </div>
                          <div
                            className={`text-end font-mono text-lg font-black tabular-nums shrink-0 ${
                              expired ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {cd.label}
                            <div className="text-[10px] font-sans font-bold">
                              {expired
                                ? pickLang(lang, { en: 'Ready to Re-Inspect', ar: 'جاهز لإعادة الفحص' })
                                : pickLang(lang, { en: 'Grace Remaining', ar: 'متبقي من المهلة' })}
                            </div>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-1000 ${
                              expired ? 'bg-rose-600' : 'bg-amber-500'
                            }`}
                            style={{ width: `${expired ? 100 : cd.pctRemaining}%` }}
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = parseUaePlate(fu.plate);
                              setPlateEmirate(normalizeEmirateShortCode(parsed.shortCode));
                              setPlateCode(parsed.categoryOrCode || '');
                              setPlateNumber(parsed.number !== '—' ? parsed.number : '');
                              setCheckZoneId(fu.zoneId);
                              setCheckSpaceId(fu.spaceId);
                              setReinspectFollowUpId(fu.id);
                              setReinspectPresence('');
                              setRawFinePhoto('');
                              setFinePhotoCapturedAt('');
                              setFinePhoto('');
                              setTab('check');
                              void runPlateComplianceCheck(fu.plate, { zoneId: fu.zoneId, spaceId: fu.spaceId });
                            }}
                            className={`w-full min-h-[44px] px-3 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                              expired
                                ? 'bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-105 shadow-sm'
                                : 'bg-[#0054A6] hover:bg-[#004488]'
                            }`}
                          >
                            <ScanLine className="w-4 h-4" />
                            <span>
                              {pickLang(lang, {
                                en: 'Re-Inspect (Photo Required)',
                                ar: 'إعادة فحص (صورة إلزامية)',
                              })}
                            </span>
                          </button>

                          {(() => {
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
                              <div className="flex items-center gap-1.5">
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
                                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                                >
                                  <MapPin className="w-4 h-4 shrink-0" />
                                  <span>{pickLang(lang, { en: 'Locate on Map', ar: 'الموقع على الخريطة' })}</span>
                                </button>
                                {typeof destLat === 'number' && typeof destLng === 'number' && (
                                  <a
                                    href={`https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=walking`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={pickLang(lang, { en: 'Walking GPS Directions to Bay', ar: 'توجيه مشي GPS إلى الموقف' })}
                                    className="min-w-[44px] min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center cursor-pointer transition-all shrink-0"
                                  >
                                    <Navigation className="w-4 h-4" />
                                  </a>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                        <button
                          type="button"
                          disabled={busy || isViewOnlyMode}
                          onClick={() => openClearObservationModal(fu)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white dark:bg-emerald-950/40 dark:hover:bg-emerald-600 dark:text-emerald-300 dark:hover:text-white border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-45"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}</span>
                        </button>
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
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <h1 className="text-lg font-extrabold text-[#0F2942] dark:text-white">
                        {pickLang(lang, {
                          en: 'Shift Log & Operations Audit Decisions',
                          ar: 'سجل المناوبة وقرارات تدقيق العمليات',
                        })}
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {approvedCitations.length} {pickLang(lang, { en: 'approved', ar: 'معتمدة' })} ·{' '}
                        {rejectedCitations.length} {pickLang(lang, { en: 'rejected', ar: 'مرفوضة' })} ·{' '}
                        {pendingCitations.length} {pickLang(lang, { en: 'under review', ar: 'قيد المراجعة' })} ·{' '}
                        {slotScanLogs.length} {pickLang(lang, { en: 'slot scans', ar: 'مواقف ممسوحة' })} ·{' '}
                        {myHistory.length} {pickLang(lang, { en: 'closed tasks', ar: 'مهام مغلقة' })}
                      </p>
                    </div>

                    {/* Dedicated 2-Tab Switcher: Audit Cases vs Paginated Inspected Slot Scans */}
                    <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLogFilter('all')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                          logFilter !== 'scans'
                            ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-400 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {pickLang(lang, { en: 'Cases & Audit', ar: 'الحالات والتدقيق' })} ({recentCitations.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLogFilter('scans');
                          setScanLogPage(0);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                          logFilter === 'scans'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {pickLang(lang, { en: 'Inspected Slot Scans', ar: 'سجل مسح المواقف' })} ({slotScanLogs.length})
                      </button>
                    </div>
                  </div>

                  {/* Compact Dropdown Filters: Case Status + Violation Type (Replaces bulky tab rows) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                        {pickLang(lang, { en: 'Case Type / Audit Status', ar: 'نوع الحالة / قرار التدقيق' })}
                      </label>
                      <div className="relative">
                        <select
                          value={logFilter}
                          onChange={(e) =>
                            setLogFilter(e.target.value as 'all' | 'approved' | 'rejected' | 'pending' | 'tasks' | 'scans')
                          }
                          className="w-full h-[40px] appearance-none ps-3 pe-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
                        >
                          <option value="all">
                            {pickLang(lang, { en: 'All Cases, Scans & Tasks', ar: 'جميع الحالات والمسح والمهام' })} (
                            {recentCitations.length + slotScanLogs.length + myHistory.length})
                          </option>
                          <option value="scans">
                            {pickLang(lang, { en: 'Inspected Slot Scans', ar: 'سجل مسح المواقف' })} (
                            {slotScanLogs.length})
                          </option>
                          <option value="approved">
                            {pickLang(lang, { en: 'Approved / Confirmed', ar: 'معتمدة من العمليات' })} (
                            {approvedCitations.length})
                          </option>
                          <option value="rejected">
                            {pickLang(lang, { en: 'Rejected Cases', ar: 'المخالفات المرفوضة' })} (
                            {rejectedCitations.length})
                          </option>
                          <option value="pending">
                            {pickLang(lang, { en: 'Under Review', ar: 'قيد المراجعة' })} ({pendingCitations.length})
                          </option>
                          <option value="tasks">
                            {pickLang(lang, { en: 'Closed Tasks', ar: 'المهام المغلقة' })} ({myHistory.length})
                          </option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5 w-4 h-4 text-slate-400" />
                      </div>
                    </div>

                    {logFilter !== 'tasks' && (
                      <div>
                        <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          {pickLang(lang, { en: 'Violation Type', ar: 'نوع المخالفة' })}
                        </label>
                        <div className="relative">
                          <select
                            value={logViolationTypeFilter}
                            onChange={(e) =>
                              setLogViolationTypeFilter(e.target.value as 'ALL' | InspectionCase['violationType'])
                            }
                            className="w-full h-[40px] appearance-none ps-3 pe-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
                          >
                            <option value="ALL">
                              {pickLang(lang, { en: 'All Violation Types', ar: 'جميع أنواع المخالفات' })} (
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
                          <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5 w-4 h-4 text-slate-400" />
                        </div>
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

                {/* Responsive Grid of Field Citations (Approved / Rejected / Under Review) */}
                {visibleCitations.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {visibleCitations.map((c) => {
                      const isRejected = c.stage === 'rejected';
                      const isApproved = c.stage === 'confirmed';
                      const settled = c.settlementStatus && c.settlementStatus !== 'unpaid';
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
                          className={`bg-white dark:bg-slate-900 rounded-2xl p-4 border space-y-2.5 shadow-2xs hover:shadow-md hover:border-[#0054A6] transition-all cursor-pointer ${
                            isRejected
                              ? 'border-slate-300 dark:border-slate-700'
                              : isApproved
                                ? 'border-emerald-200/90 dark:border-emerald-800/70'
                                : 'border-amber-200/90 dark:border-amber-800/70'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-mono">
                              <span className="font-extrabold text-[#0054A6] dark:text-sky-400">{c.id}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-extrabold text-slate-900 dark:text-white">{c.plate}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-500">
                                {c.zoneId} / {c.spaceId}
                              </span>
                            </div>

                            {isRejected ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-extrabold">
                                {pickLang(lang, { en: 'Rejected Violation', ar: 'مخالفة مرفوضة' })}
                              </span>
                            ) : isApproved ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-extrabold font-mono tabular-nums">
                                <span>{pickLang(lang, { en: 'Approved', ar: 'معتمدة' })}</span>
                                <span>·</span>
                                <span>AED {c.fineAed}</span>
                                <span>·</span>
                                <span>
                                  {settled
                                    ? c.settlementStatus === 'waived'
                                      ? pickLang(lang, { en: 'Waived', ar: 'معفاة' })
                                      : pickLang(lang, { en: 'Paid', ar: 'مدفوعة' })
                                    : pickLang(lang, { en: 'Unpaid', ar: 'غير مدفوعة' })}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold font-mono tabular-nums">
                                <span>
                                  {c.stage === 'disputed'
                                    ? pickLang(lang, { en: 'Disputed', ar: 'معترض عليها' })
                                    : c.stage === 'returned'
                                      ? pickLang(lang, { en: 'Returned', ar: 'مُعادة' })
                                      : pickLang(lang, { en: 'Under Review', ar: 'قيد المراجعة' })}
                                </span>
                                <span>·</span>
                                <span>AED {c.fineAed}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-300 font-extrabold text-[11px]">
                              {c.violationType}
                            </span>
                            {c.notes && (
                              <span className="text-slate-600 dark:text-slate-400 truncate">{c.notes}</span>
                            )}
                          </div>

                          {isRejected && c.decisionBy && (
                            <div className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="font-bold">
                                {pickLang(lang, { en: 'Operations Review:', ar: 'قرار العمليات:' })}
                              </span>{' '}
                              {c.decisionBy} — {c.notes || pickLang(lang, { en: 'Rejected by Operations (no fine issued)', ar: 'مرفوضة من غرفة العمليات (بدون غرامة)' })}
                            </div>
                          )}

                          {/* Per-Violation Dedicated Evidence Photos */}
                          {(c.initialObservation?.imageUrl || c.repeatObservation?.imageUrl) && (
                            <div
                              className={`grid gap-2 ${
                                c.initialObservation?.imageUrl && c.repeatObservation?.imageUrl
                                  ? 'grid-cols-2'
                                  : 'grid-cols-1'
                              }`}
                            >
                              {c.initialObservation?.imageUrl && (
                                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                                  <img
                                    src={c.initialObservation.imageUrl}
                                    alt={`Evidence ${c.id}`}
                                    className="w-full h-36 object-cover"
                                  />
                                  <span className="absolute bottom-1.5 start-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold">
                                    {c.id} · {pickLang(lang, { en: 'Evidence', ar: 'إثبات' })}
                                  </span>
                                </div>
                              )}
                              {c.repeatObservation?.imageUrl &&
                                c.repeatObservation.imageUrl !== c.initialObservation?.imageUrl && (
                                  <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                                    <img
                                      src={c.repeatObservation.imageUrl}
                                      alt={`Repeat Evidence ${c.id}`}
                                      className="w-full h-36 object-cover"
                                    />
                                    <span className="absolute bottom-1.5 start-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold">
                                      {c.id} · {pickLang(lang, { en: 'Re-Inspect', ar: 'إعادة الفحص' })}
                                    </span>
                                  </div>
                                )}
                            </div>
                          )}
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

                {/* Closed Dispatched Tasks */}
                {showTasks && myHistory.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                      {pickLang(lang, { en: 'Closed Operations Tasks', ar: 'مهام العمليات المغلقة' })}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {myHistory.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-mono">
                              <span className="font-bold text-[#0054A6] dark:text-sky-400">{item.id}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold capitalize">
                                {(item.outcome || 'resolved').replace('_', ' ')}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>{item.closedAt ? new Date(item.closedAt).toLocaleTimeString() : ''}</span>
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {isRtl ? item.titleAr : item.title}
                          </div>
                          {item.closeNote && (
                            <p className="text-xs text-slate-600 dark:text-slate-400">{item.closeNote}</p>
                          )}
                          {item.closePhotoUrl && (
                            <img
                              src={item.closePhotoUrl}
                              alt="Site closure proof"
                              className="w-full h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      </main>

      {/* Close Task Bottom Sheet / Modal */}
      {closingTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleCloseTask}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3.5"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F2942] dark:text-white">
                {pickLang(lang, { en: `Close Task ${closingTask.id}`, ar: `إغلاق المهمة ${closingTask.id}` })}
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
                {pickLang(lang, { en: 'Resolution Outcome', ar: 'نتيجة المعالجة' })}
              </label>
              <div className="relative group">
                <select
                  value={closeOutcome}
                  onChange={(e) => setCloseOutcome(e.target.value as IncidentOutcome)}
                  className="w-full min-h-[44px] appearance-none ps-3.5 pe-9 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-[#0054A6]/60 focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 shadow-2xs text-xs font-bold text-slate-900 dark:text-white transition-all cursor-pointer outline-none"
                >
                  <option value="resolved">{pickLang(lang, { en: 'Resolved on-site', ar: 'تمت المعالجة' })}</option>
                  <option value="fine_issued">{pickLang(lang, { en: 'Citation Issued', ar: 'صدرت مخالفة' })}</option>
                  <option value="no_violation">{pickLang(lang, { en: 'No Violation Found', ar: 'لا توجد مخالفة' })}</option>
                  <option value="escalated">{pickLang(lang, { en: 'Escalated to Operations', ar: 'تصعيد لغرفة العمليات' })}</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-3 w-4 h-4 text-slate-400 group-hover:text-[#0054A6] transition-colors" />
              </div>
            </div>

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

            <label className="min-h-[48px] flex items-center justify-center gap-2 p-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0054A6] cursor-pointer text-xs font-semibold">
              <Camera className="w-4 h-4 text-[#0054A6]" />
              <span>
                {closePhoto
                  ? pickLang(lang, { en: 'Site photo ready (tap to replace)', ar: 'تم إرفاق صورة الموقع (اضغط للاستبدال)' })
                  : pickLang(lang, { en: 'Capture / Upload Mandatory Site Photo', ar: 'التقاط / رفع صورة الموقع (إلزامي)' })}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileToDataUrl(e.target.files?.[0], setClosePhoto)}
              />
            </label>

            {closePhoto && <img src={closePhoto} alt="Closure preview" className="w-full h-32 object-cover rounded-xl" />}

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
          void runPlateComplianceCheck(formattedCheckPlate, { openFollowUp: true });
        }}
        onClearFollowUp={(id) => {
          setInquiryModalOpen(false);
          openClearObservationModal(id);
        }}
        onChangeReinspectPresence={setReinspectPresence}
        onChangeFineNote={setFineNote}
        onTakePhotoInModal={() => setVehicleCamOpen(true)}
        onUploadPhotoInModal={(file) => {
          if (!file) return;
          void compressImageFileToDataUrl(file, 1024, 0.8).then((compressedUrl) => {
            if (compressedUrl) {
              setRawFinePhoto(compressedUrl);
              setFinePhotoCapturedAt(new Date().toISOString());
            }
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
          void handleIssueFine();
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

      {/* Smart Live Tablet Camera + Gallery Modal for Stamped Vehicle Evidence */}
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
          setFinePhotoCapturedAt(new Date().toISOString());
          // When capturing a fresh re-inspection photo from inside the Post-Grace popup, keep the popup open without re-running ANPR reset
          if (!(inquiryModalOpen && (activeReinspectFollowUp || activeFollowUpForCheckedPlate))) {
            void extractPlateFromPhoto(rawUrl);
          }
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
            void compressImageFileToDataUrl(file, 1024, 0.8).then((compressedUrl) => {
              if (compressedUrl) {
                setRawFinePhoto(compressedUrl);
                setFinePhotoCapturedAt(new Date().toISOString());
              }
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
                        onClick={() => {
                          setClearObsCamMode(true);
                          setVehicleCamOpen(true);
                        }}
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

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (5 Smart Field Tabs) */}
      <nav
        aria-label="Field Inspector Navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-5 items-center px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-[#0054A6] dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {active && (
                <span className="absolute top-0 w-8 h-1 rounded-b-full bg-[#0054A6] dark:bg-sky-400" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5" />
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="absolute -top-1.5 -end-3 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
                    {item.count}
                  </span>
                )}
              </div>
              <span className={`text-[10.5px] whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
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
        onMarkScanned={(sp) => {
          void authFetch('/api/field/record-scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ zoneId: sp.zoneId, spaceId: sp.code }),
          })
            .then((r) => r.json())
            .then((j) => {
              if (Array.isArray(j.roundCoverage)) setRoundCoverage(j.roundCoverage);
              if (Array.isArray(j.slotScanLogs)) setSlotScanLogs(j.slotScanLogs);
              showToast(
                'ok',
                pickLang(lang, {
                  en: `Slot ${sp.code} logged as inspected (${new Date().toLocaleTimeString()} · ${sp.zoneId}).`,
                  ar: `تم تسجيل فحص الموقف ${sp.code} في السجل بالتاريخ والوقت والموقع.`,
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
                <div className="rounded-2xl overflow-hidden border border-emerald-300 dark:border-emerald-800 bg-slate-950">
                  <img src={finePhoto} alt="Stamped evidence" className="w-full max-h-48 object-contain bg-slate-950" />
                  <div className="px-3 py-1.5 bg-emerald-950/90 text-emerald-200 flex items-center justify-between text-[10.5px]">
                    <span>{pickLang(lang, { en: 'Evidence Photo Stamped ✓', ar: 'تم ختم صورة الدليل ✓' })}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setVehicleCamOpen(true)}
                        className="px-2 py-0.5 rounded bg-sky-500/80 text-white font-bold cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Retake', ar: 'إعادة التصوير' })}
                      </button>
                      <label className="px-2 py-0.5 rounded bg-white/15 text-white font-bold cursor-pointer">
                        <span>{pickLang(lang, { en: 'Gallery', ar: 'المعرض' })}</span>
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
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVehicleCamOpen(true)}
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
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                  needsPlateModificationApproval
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
                className={`rounded-2xl border p-3.5 space-y-3 ${
                  checkResult.compliant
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
                        value={fineType}
                        onChange={(e) => setFineType(e.target.value)}
                        className="h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      >
                        {violationChips.map((vc) => (
                          <option key={vc.value} value={vc.value}>
                            {isRtl ? vc.labelAr : vc.labelEn} ({vc.aed} AED)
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
            className="fixed inset-0 z-[1290] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setScanPopupOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[92dvh] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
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
                  await handlePlateCheckSubmit(e);
                  if (finePhoto && !needsPlateModificationApproval) {
                    setScanPopupOpen(false);
                  }
                }}
                className="p-4 sm:p-5 overflow-y-auto space-y-3"
              >
                {/* Photo Capture / Upload */}
                {finePhoto ? (
                  <div className="rounded-2xl overflow-hidden border border-emerald-300 dark:border-emerald-800 bg-slate-950 shadow-xs">
                    <img src={finePhoto} alt="Vehicle evidence" className="w-full max-h-36 object-contain bg-slate-950" />
                    <div className="px-3 py-1.5 bg-emerald-950/90 text-emerald-200 flex items-center justify-between text-[10.5px]">
                      <span className="font-bold">{pickLang(lang, { en: 'Evidence Photo Stamped ✓', ar: 'تم ختم صورة الدليل ✓' })}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVehicleCamOpen(true)}
                          className="px-2.5 py-1 rounded-lg bg-sky-500/85 hover:bg-sky-500 text-white font-bold cursor-pointer"
                        >
                          {pickLang(lang, { en: 'Take Photo', ar: 'تصوير' })}
                        </button>
                        <label className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold cursor-pointer">
                          <span>{pickLang(lang, { en: 'Upload Photo', ar: 'رفع صورة' })}</span>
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
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setVehicleCamOpen(true)}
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
                    className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                      needsPlateModificationApproval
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

                {/* Activated Verify & Continue Cycle Button */}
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
                  className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {extractingPlateFromPhoto
                      ? pickLang(lang, { en: 'Auto-Fetching Plate Reading...', ar: 'جاري قراءة اللوحة تلقائياً...' })
                      : pickLang(lang, { en: 'Verify Plate & Continue Cycle', ar: 'التحقق من اللوحة ومتابعة الإجراء' })}
                  </span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
