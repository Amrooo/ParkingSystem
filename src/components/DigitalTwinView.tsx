import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  BatteryCharging,
  Bot,
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Crosshair,
  FileSearch,
  Globe,
  Image,
  ImageOff,
  Layers,
  Map as MapIcon,
  Minus,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  ScanLine,
  Send,
  ShieldAlert,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import type {
  CameraUnit,
  ParkingHubState,
  ParkingSpace,
  ParkingZone,
  RobotUnit,
  SpaceStatus,
} from '../types/parkingHub';
import { ConnectionStatusLabel, ResilientImage, SpaceStatusLabel } from './StatusText';
import { TRANSLATIONS, isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { getExactViolationLabel } from '../utils/violationLabel';
import { ICON_ROBOT_PNG } from './BrandLogos';
import {
  PatrolRobotSvgIcon,
  PatrolVehicleSvgIcon,
  SlotVehicleProfileModal,
  UaeLicensePlate,
  getVehicleProfileForSpace,
  parseUaePlate,
} from './UaePlateAndDossier';
import { YandexGeoNetworkMap } from './ZoneMapPicker';
import {
  ADMIN_TASK_TEMPLATES,
  AdminTaskAssignModal,
  PATROL_TASK_TEMPLATES,
  ROBOT_TASK_TEMPLATES,
  type AdminTaskActionType,
  type PatrolTaskActionType,
  type RobotTaskActionType,
  type SelectedMapAsset,
} from './AdminTaskAssignModal';
import {
  aerialPlazaMap,
  anprCameraFeedA,
  resolveMediaUrl,
  robotPatrolFeed,
} from '../assets/media';

const AERIAL_MAP_IMG = aerialPlazaMap;
const ROBOT_PHOTO = robotPatrolFeed;
const CAM_PHOTO_A = anprCameraFeedA;

interface DigitalTwinViewProps {
  state: ParkingHubState;
  lang?: Language;
  onNavigateTab?: (
    tab: 'digital_twin' | 'inspection' | 'robots' | 'cameras_anpr' | 'analytics' | 'configurator'
  ) => void;
  onDispatchRobot: (payload: {
    robotId: string;
    taskType: 'patrol' | 'reinspect' | 'return_dock';
    targetZoneId: string;
    targetSpaceId?: string;
  }) => Promise<void>;
  onTriggerCameraCapture: (payload: {
    cameraId: string;
    action: 'capture_frame';
    spaceId?: string;
    plateOverride?: string;
  }) => Promise<void>;
  onOpenCase: (caseId: string) => void;
  onOpenCreateArea?: () => void;
  onAssignZoneEntity?: (zoneId: string, entityId: string) => Promise<void>;
  onDeleteZone?: (zoneId: string) => Promise<void>;
  initialFocusZoneId?: string | null;
  initialFocusSpaceId?: string | null;
  initialFocusCaseId?: string | null;
}

type MapLayerMode = 'aerial_hybrid' | 'twin_3d' | 'yandex_geo';

const SLOT_STATUS_COLORS: Record<
  SpaceStatus,
  {
    bayFill: string;
    lineStroke: string;
    plateBg: string;
    plateBorder: string;
    plateText: string;
  }
> = {
  free: {
    bayFill: 'rgba(16, 185, 129, 0.24)',
    lineStroke: '#10B981',
    plateBg: '#ECFDF5',
    plateBorder: '#10B981',
    plateText: '#047857',
  },
  occupied: {
    bayFill: 'rgba(2, 132, 199, 0.24)',
    lineStroke: '#38BDF8',
    plateBg: '#FFFFFF',
    plateBorder: '#0284C7',
    plateText: '#0F2942',
  },
  awaiting_review: {
    bayFill: 'rgba(245, 158, 11, 0.28)',
    lineStroke: '#F59E0B',
    plateBg: '#FFFBEB',
    plateBorder: '#D97706',
    plateText: '#92400E',
  },
  violation: {
    bayFill: 'rgba(225, 29, 72, 0.30)',
    lineStroke: '#F43F5E',
    plateBg: '#FFF1F2',
    plateBorder: '#E11D48',
    plateText: '#9F1239',
  },
  unknown: {
    bayFill: 'rgba(148, 163, 184, 0.22)',
    lineStroke: '#94A3B8',
    plateBg: '#F1F5F9',
    plateBorder: '#64748B',
    plateText: '#475569',
  },
};

const SLOT_STATUS_COLORS_WHITE: Record<
  SpaceStatus,
  {
    bayFill: string;
    lineStroke: string;
  }
> = {
  free: {
    bayFill: 'rgba(16, 185, 129, 0.14)',
    lineStroke: '#059669',
  },
  occupied: {
    bayFill: 'rgba(2, 132, 199, 0.12)',
    lineStroke: '#0284C7',
  },
  awaiting_review: {
    bayFill: 'rgba(245, 158, 11, 0.16)',
    lineStroke: '#D97706',
  },
  violation: {
    bayFill: 'rgba(225, 29, 72, 0.16)',
    lineStroke: '#E11D48',
  },
  unknown: {
    bayFill: 'rgba(148, 163, 184, 0.18)',
    lineStroke: '#64748B',
  },
};

function getCarPaintColors(vehicleType: string | null, status: SpaceStatus) {
  const v = (vehicleType || '').toLowerCase();
  if (status === 'violation') {
    return { body: '#FFF1F2', glass: '#1E293B', trim: '#E11D48' };
  }
  if (v.includes('silver') || v.includes('titanium')) {
    return { body: '#E2E8F0', glass: '#1E293B', trim: '#475569' };
  }
  if (v.includes('graphite') || v.includes('black') || v.includes('grey') || v.includes('vogue')) {
    return { body: '#334155', glass: '#0F172A', trim: '#94A3B8' };
  }
  if (v.includes('navy') || v.includes('blue') || v.includes('tesla')) {
    return { body: '#2563EB', glass: '#0F172A', trim: '#93C5FD' };
  }
  return { body: '#FFFFFF', glass: '#1E293B', trim: '#64748B' };
}

// Driving aisle X coordinates and twinned column enclosures per parking zone (aligned to aerial orthophoto lanes)
const ZONE_AISLE_CONFIG: Record<
  string,
  {
    aisleX: number;
    zoneCenterX: number;
    camX: number;
    slotTargetX: number;
    scanDir: -1 | 1;
    phaseOffset: number;
    columns: Array<{ x: number; w: number; tag: string }>;
  }
> = {
  PZ_A1: {
    aisleX: 222,
    zoneCenterX: 221.5,
    camX: 199,
    slotTargetX: 198,
    scanDir: -1,
    phaseOffset: 0.0,
    columns: [
      { x: 135, w: 70, tag: 'A1-W' },
      { x: 238, w: 69, tag: 'A1-E' },
    ],
  },
  PZ_B2: {
    aisleX: 388,
    zoneCenterX: 388,
    camX: 366,
    slotTargetX: 360,
    scanDir: -1,
    phaseOffset: 0.28,
    columns: [
      { x: 311, w: 68, tag: 'B2-W' },
      { x: 396, w: 69, tag: 'B2-E' },
    ],
  },
  PZ_C3: {
    aisleX: 549,
    zoneCenterX: 549.5,
    camX: 527,
    slotTargetX: 520,
    scanDir: -1,
    phaseOffset: 0.55,
    columns: [
      { x: 471, w: 69, tag: 'C3-W' },
      { x: 559, w: 69, tag: 'C3-E' },
    ],
  },
  PZ_D4: {
    aisleX: 709,
    zoneCenterX: 709.5,
    camX: 687,
    slotTargetX: 738,
    scanDir: 1,
    phaseOffset: 0.78,
    columns: [
      { x: 634, w: 68, tag: 'D4-W' },
      { x: 718, w: 68, tag: 'D4-E' },
    ],
  },
};

// Symmetrical inductive charging dock bay positioned directly beside each zone's primary ANPR camera mast
const CAMERA_DOCK_POSITIONS: Record<
  string,
  { camId: string; x: number; y: number }
> = {
  PZ_A1: { camId: 'CAM-A01', x: 243, y: 68 },
  PZ_B2: { camId: 'CAM-B01', x: 410, y: 68 },
  PZ_C3: { camId: 'CAM-C01', x: 571, y: 68 },
  PZ_D4: { camId: 'CAM-D01', x: 731, y: 68 },
};

export function DigitalTwinView({
  state,
  lang = 'en',
  onNavigateTab,
  onDispatchRobot,
  onTriggerCameraCapture,
  onOpenCase,
  onOpenCreateArea,
  onDeleteZone,
  initialFocusZoneId,
  initialFocusSpaceId,
  initialFocusCaseId,
}: DigitalTwinViewProps) {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);
  const [leftPanelTab, setLeftPanelTab] = useState<'zones' | 'robots'>('zones');
  const [resourceKindFilter, setResourceKindFilter] = useState<'ALL' | 'inspector' | 'robot' | 'patrol'>('ALL');
  const [dispatchSpaceTarget, setDispatchSpaceTarget] = useState<ParkingSpace | null>(null);
  const [dispatchTab, setDispatchTab] = useState<'inspectors' | 'robots' | 'patrols'>('inspectors');
  const [dispatchBusyId, setDispatchBusyId] = useState<string | null>(null);
  const [dispatchFeedback, setDispatchFeedback] = useState<string | null>(null);
  const [dispatchTaskType, setDispatchTaskType] = useState<AdminTaskActionType>('verify_vehicle');
  const [dispatchRobotTaskType, setDispatchRobotTaskType] = useState<RobotTaskActionType>('reinspect');
  const [dispatchPatrolTaskType, setDispatchPatrolTaskType] = useState<PatrolTaskActionType>('patrol_sweep');
  const [mapAssetModalTarget, setMapAssetModalTarget] = useState<SelectedMapAsset | null>(null);

  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const liveMapAssets = useMemo(() => {
    const items: Array<{
      kind: 'robot' | 'inspector' | 'patrol';
      id: string;
      name: string;
      status: string;
      lat: number;
      lng: number;
      zoneId?: string;
      batteryPct?: number;
    }> = [];
    const primaryZone =
      (zoneFilter !== 'ALL' ? state.zones.find((z) => z.id === zoneFilter) : undefined) || state.zones[0];
    const baseLat = primaryZone?.lat ?? 24.4945;
    const baseLng = primaryZone?.lng ?? 54.3695;

    // 1. Active Autonomous Robots (strictly inside filtered zone)
    (state.robots || []).forEach((rob, idx) => {
      if (rob.status === 'offline') return;
      const rz = state.zones.find((z) => z.id === rob.zoneId);
      if (!rz) return;
      if (zoneFilter !== 'ALL' && rz.id !== zoneFilter) return;
      const dockLayer = rz.gpkgLayers?.find((l) => /dock|station/i.test(l.tableName));
      const dockPt = dockLayer?.features?.[0]?.coords?.[0];
      const lat = dockPt?.lat ?? (rz.lat ?? baseLat) + 0.00012 * (idx + 1);
      const lng = dockPt?.lng ?? (rz.lng ?? baseLng) - 0.00015 * (idx + 1);
      items.push({
        kind: 'robot',
        id: rob.id,
        name: rob.id,
        status: rob.status,
        lat,
        lng,
        zoneId: rz.id,
        batteryPct: rob.battery1,
      });
    });

    // 2. Active Field Inspectors (strictly max 2 per parking zone)
    const inspectorsByZoneCount = new Map<string, number>();
    for (const ins of state.fieldInspectors || []) {
      if (ins.status === 'off_duty') continue;
      const iz = state.zones.find((z) => z.id === ins.zoneId);
      if (!iz) continue;
      if (zoneFilter !== 'ALL' && iz.id !== zoneFilter) continue;
      const count = inspectorsByZoneCount.get(iz.id) || 0;
      if (count >= 2) continue;
      inspectorsByZoneCount.set(iz.id, count + 1);
      const lat = (iz.lat ?? baseLat) + 0.00014 * (count === 0 ? 1 : -1);
      const lng = (iz.lng ?? baseLng) + 0.00016 * (count === 0 ? 1 : -0.8);
      items.push({
        kind: 'inspector',
        id: ins.id,
        name: isAr ? ins.nameAr || ins.name : ins.name,
        status: ins.status,
        lat,
        lng,
        zoneId: iz.id,
      });
    }

    // 3. Active Mobile ANPR Patrol SUVs (strictly inside filtered zone)
    (state.patrolUnits || []).forEach((pat, idx) => {
      if (pat.status === 'offline' || pat.status === 'maintenance') return;
      const pz = state.zones.find((z) => z.id === pat.zoneId);
      if (!pz) return;
      if (zoneFilter !== 'ALL' && pz.id !== zoneFilter) return;
      items.push({
        kind: 'patrol',
        id: pat.id,
        name: pat.name,
        status: pat.status,
        lat: (pz.lat ?? baseLat) - 0.0002 * (idx + 1),
        lng: (pz.lng ?? baseLng) - 0.00025 * (idx + 1),
        zoneId: pz.id,
      });
    });
    return items;
  }, [state.robots, state.fieldInspectors, state.patrolUnits, state.zones, zoneFilter, isAr]);

  const parkingResourcesData = useMemo(() => {
    const activeIds = new Set(liveMapAssets.map((a) => `${a.kind}:${a.id}`));

    const inspectors = (state.fieldInspectors || []).filter(
      (ins) => ins.status !== 'off_duty' && activeIds.has(`inspector:${ins.id}`)
    );
    const robots = (state.robots || []).filter(
      (rob) => rob.status !== 'offline' && activeIds.has(`robot:${rob.id}`)
    );
    const patrols = (state.patrolUnits || []).filter(
      (pat) =>
        pat.status !== 'offline' &&
        pat.status !== 'maintenance' &&
        activeIds.has(`patrol:${pat.id}`)
    );

    const activeTotal = inspectors.length + robots.length + patrols.length;

    // Total assigned resources in this zone (for utilization ratio on KPI bar)
    const inZone = (zId?: string) => zoneFilter === 'ALL' || Boolean(zId && zId === zoneFilter);
    const assignedTotal =
      (state.fieldInspectors || []).filter((i) => inZone(i.zoneId)).length +
      (state.robots || []).filter((r) => inZone(r.zoneId)).length +
      (state.patrolUnits || []).filter((p) => inZone(p.zoneId)).length;

    const denom = Math.max(activeTotal, assignedTotal);
    const activePct = denom > 0 ? Math.round((activeTotal / denom) * 100) : 0;

    return {
      inspectors,
      robots,
      patrols,
      activeInspectors: inspectors.length,
      activeRobots: robots.length,
      activePatrols: patrols.length,
      total: activeTotal,
      active: activeTotal,
      assignedTotal: denom,
      standbyOrOff: Math.max(0, denom - activeTotal),
      activePct,
    };
  }, [liveMapAssets, state.fieldInspectors, state.robots, state.patrolUnits, zoneFilter]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  // Always render the real live GeoPackage / GIS Network Map (no dummy 3D Spatial Twin)
  const [mapLayer, setMapLayer] = useState<MapLayerMode>('yandex_geo');
  const [showMapBg, setShowMapBg] = useState<boolean>(true);
  const [showScanLayer, setShowScanLayer] = useState<boolean>(true);
  const [zonesPanelCollapsed, setZonesPanelCollapsed] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [gpkgLayersExpanded, setGpkgLayersExpanded] = useState<boolean>(false);
  const lastAppliedInitialFocusRef = useRef<string | null>(null);
  const zonesTopBarRef = useRef<HTMLDivElement | null>(null);
  const [zonesTopBarBottom, setZonesTopBarBottom] = useState<number>(60);
  const [showMergedCameras, setShowMergedCameras] = useState<boolean>(false);
  // Calibrated default parking area zoom
  const [zoomScale, setZoomScale] = useState<number>(1.0);
  const [livePatrolSim] = useState<boolean>(true);
  const [patrolClock, setPatrolClock] = useState<number>(0);
  const [hoveredEntity, setHoveredEntity] = useState<
    | { kind: 'space'; id: string }
    | { kind: 'robot'; id: string }
    | { kind: 'camera'; id: string }
    | null
  >(null);

  const [selectedEntity, setSelectedEntity] = useState<
    | { kind: 'space'; id: string }
    | { kind: 'robot'; id: string }
    | { kind: 'camera'; id: string }
    | { kind: 'zone'; id: string }
  >({ kind: 'space', id: 'A04' });

  // Popup modal state — opens ONLY when user clicks "Car Profile" button
  const [popupSpaceId, setPopupSpaceId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [zoneRmsNotice, setZoneRmsNotice] = useState<string | null>(null);

  const handleApplyZoneRms = async (zoneId: string) => {
    setBusyAction('apply_rms');
    setZoneRmsNotice(null);
    try {
      const res = await authFetch(`/api/hub/zones/${encodeURIComponent(zoneId)}/apply-rms`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        const msg =
          data.migratedSpaces > 0 || data.updatedCases > 0
            ? isAr
              ? `تم ربط ${data.migratedSpaces} موقف وتحديث ${data.updatedCases} حالة وفق قواعد RMS`
              : `Linked ${data.migratedSpaces} RMS bay(s) & evaluated ${data.updatedCases} rule(s)`
            : isAr
              ? 'المنطقة جاهزة ومتصلة بقواعد RMS المباشرة'
              : 'Zone saved & active for incoming RMS data & rules';
        setZoneRmsNotice(msg);
      } else {
        setZoneRmsNotice(data?.error || 'Failed to apply RMS rules');
      }
    } catch {
      setZoneRmsNotice('Network error while applying RMS rules');
    } finally {
      setBusyAction(null);
    }
  };

  // Continuous smooth patrol & spatial twin animation clock
  useEffect(() => {
    if (!livePatrolSim) return;
    let frameId: number;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setPatrolClock((prev) => prev + dt * 0.14);
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [livePatrolSim]);

  const counts = useMemo(() => {
    const parkable = state.spaces.filter((s) => s.type !== 'Restricted');
    const free = parkable.filter((s) => s.status === 'free').length;
    const occupied = parkable.filter((s) => s.status === 'occupied').length;
    const review = state.spaces.filter((s) => s.status === 'awaiting_review').length;
    const violation = state.spaces.filter((s) => s.status === 'violation').length;
    return { total: parkable.length, free, occupied, review, violation };
  }, [state.spaces]);

  const filteredSpaces = useMemo(() => {
    return state.spaces.filter((s) => {
      if (zoneFilter !== 'ALL' && s.zoneId !== zoneFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      return true;
    });
  }, [state.spaces, zoneFilter, statusFilter]);

  const selectedSpace: ParkingSpace | undefined =
    selectedEntity.kind === 'space'
      ? state.spaces.find((s) => s.id === selectedEntity.id)
      : undefined;
  const selectedRobot: RobotUnit | undefined =
    selectedEntity.kind === 'robot'
      ? state.robots.find((r) => r.id === selectedEntity.id)
      : undefined;
  const selectedCamera: CameraUnit | undefined =
    selectedEntity.kind === 'camera'
      ? state.cameras.find((c) => c.id === selectedEntity.id)
      : undefined;
  const selectedZoneEntity: ParkingZone | undefined =
    selectedEntity.kind === 'zone'
      ? state.zones.find((z) => z.id === selectedEntity.id)
      : undefined;

  const selectedZone = selectedSpace
    ? state.zones.find((z) => z.id === selectedSpace.zoneId)
    : selectedZoneEntity;

  const openZoneSeparately = (zoneId: string) => {
    setZoneFilter(zoneId);
    setSelectedEntity({ kind: 'zone', id: zoneId });
    setInspectorOpen(true);
    if (!ZONE_AISLE_CONFIG[zoneId]) {
      setMapLayer('yandex_geo');
    }
  };

  const hasAerialPlazaZones = useMemo(
    () => state.zones.some((z) => Boolean(ZONE_AISLE_CONFIG[z.id])),
    [state.zones]
  );

  // Track exact bottom edge of the top-start "All Zones" bar so Site Layers dock neatly right underneath it
  useEffect(() => {
    const el = zonesTopBarRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(54, Math.round(el.offsetTop + el.offsetHeight + 8));
      setZonesTopBarBottom((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
  }, [state.zones.length, hasAerialPlazaZones]);

  // Sync filters & selected entity cleanly whenever the top Parking Area dropdown changes
  useEffect(() => {
    if (zoneFilter !== 'ALL' && !state.zones.some((z) => z.id === zoneFilter)) {
      setZoneFilter('ALL');
    }
    if (selectedEntity.kind === 'space' && !state.spaces.some((s) => s.id === selectedEntity.id)) {
      if (state.spaces[0]) {
        setSelectedEntity({ kind: 'space', id: state.spaces[0].id });
      }
      setInspectorOpen(false);
    } else if (selectedEntity.kind === 'zone' && !state.zones.some((z) => z.id === selectedEntity.id)) {
      if (state.zones[0]) {
        setSelectedEntity({ kind: 'zone', id: state.zones[0].id });
      }
      setInspectorOpen(false);
    } else if (selectedEntity.kind === 'robot' && !state.robots.some((r) => r.id === selectedEntity.id)) {
      if (state.spaces[0]) {
        setSelectedEntity({ kind: 'space', id: state.spaces[0].id });
      }
      setInspectorOpen(false);
    } else if (selectedEntity.kind === 'camera' && !state.cameras.some((c) => c.id === selectedEntity.id)) {
      if (state.spaces[0]) {
        setSelectedEntity({ kind: 'space', id: state.spaces[0].id });
      }
      setInspectorOpen(false);
    }
  }, [state.zones, state.spaces, state.robots, state.cameras, zoneFilter, selectedEntity]);

  useEffect(() => {
    if (!hasAerialPlazaZones) {
      setMapLayer('yandex_geo');
    } else {
      setMapLayer((prev) => (prev === 'yandex_geo' ? 'aerial_hybrid' : prev));
    }
  }, [hasAerialPlazaZones]);

  useEffect(() => {
    if (!initialFocusZoneId) {
      lastAppliedInitialFocusRef.current = null;
      return;
    }
    const focusKey = `${initialFocusZoneId}|${initialFocusSpaceId || ''}`;
    if (
      lastAppliedInitialFocusRef.current !== focusKey &&
      state.zones.some((z) => z.id === initialFocusZoneId)
    ) {
      lastAppliedInitialFocusRef.current = focusKey;
      openZoneSeparately(initialFocusZoneId);
      if (initialFocusSpaceId) {
        const matchedSp =
          state.spaces.find(
            (s) =>
              (s.id === initialFocusSpaceId || s.code === initialFocusSpaceId) &&
              s.zoneId === initialFocusZoneId
          ) || state.spaces.find((s) => s.id === initialFocusSpaceId || s.code === initialFocusSpaceId);
        if (matchedSp) {
          setSelectedEntity({ kind: 'space', id: matchedSp.id });
          setInspectorOpen(true);
        }
      }
      if (!ZONE_AISLE_CONFIG[initialFocusZoneId]) {
        setMapLayer('yandex_geo');
      }
    }
  }, [initialFocusZoneId, initialFocusSpaceId, state.zones, state.spaces]);

  const findMatchingCaseForSpace = (sp?: ParkingSpace | null) => {
    if (!sp) return undefined;
    if (initialFocusCaseId) {
      const exactFocused = state.cases.find(
        (c) => c.id === initialFocusCaseId && (c.spaceId === sp.id || c.spaceId === sp.code)
      );
      if (exactFocused) return exactFocused;
    }
    const normSpacePlate = (sp.plate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (normSpacePlate) {
      const exactOpen = state.cases.find(
        (c) =>
          c.spaceId === sp.id &&
          c.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normSpacePlate &&
          !['confirmed', 'rejected'].includes(c.stage)
      );
      if (exactOpen) return exactOpen;
      // Never return a different vehicle's case on the same bay
      return state.cases.find(
        (c) =>
          c.spaceId === sp.id &&
          c.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === normSpacePlate
      );
    }
    return undefined;
  };

  const linkedCase = findMatchingCaseForSpace(selectedSpace);

  const popupSpace = popupSpaceId
    ? state.spaces.find((s) => s.id === popupSpaceId)
    : undefined;
  const popupZone = popupSpace
    ? state.zones.find((z) => z.id === popupSpace.zoneId)
    : undefined;
  const popupCase = findMatchingCaseForSpace(popupSpace);

  const activeConfig = useMemo(
    () => state.configs.find((c) => c.id === state.activeConfigId) || state.configs[0],
    [state.configs, state.activeConfigId]
  );

  // Violation & Enforcement Tickets list (strictly separated from compliant Parking Zones & Free Bays)
  const violationTickets = useMemo(() => {
    const fines = activeConfig?.fines;
    const defaultFineFor = (vType?: string, spaceType?: string) => {
      if (vType === 'POD misuse' || spaceType === 'POD') return fines?.podMisuseAed ?? 1000;
      if (vType === 'Restricted zone' || spaceType === 'Restricted')
        return fines?.restrictedZoneAed ?? 500;
      if (vType === 'EV non-charging' || spaceType === 'EV') return fines?.evNonChargingAed ?? 500;
      if (vType === 'Overstay') return fines?.overstayAed ?? 200;
      return fines?.nonPaymentAed ?? 150;
    };

    const items: Array<{
      id: string;
      space: ParkingSpace;
      caseRecord: typeof state.cases[number] | undefined;
      isConfirmed: boolean;
      fineAed: number;
      violationLabel: string;
    }> = [];
    const seenSpaceIds = new Set<string>();

    // First include all active/non-rejected inspection cases whose bay is flagged or confirmed
    for (const c of state.cases) {
      if (c.stage === 'rejected') continue;
      if (c.settlementStatus && c.settlementStatus !== 'unpaid') continue;
      const space = state.spaces.find((s) => s.id === c.spaceId);
      if (!space) continue;
      if (space.status !== 'violation' && space.status !== 'awaiting_review') continue;
      seenSpaceIds.add(space.id);
      const isConfirmed = space.status === 'violation' || c.stage === 'confirmed';
      items.push({
        id: c.id,
        space,
        caseRecord: c,
        isConfirmed,
        fineAed: c.fineAed ?? defaultFineFor(c.violationType, space.type),
        violationLabel: c.violationType,
      });
    }

    // Include any violation/awaiting_review bays that do not yet have an InspectionCase record
    for (const space of state.spaces) {
      if (space.status !== 'violation' && space.status !== 'awaiting_review') continue;
      if (seenSpaceIds.has(space.id)) continue;
      const fallbackType =
        space.type === 'POD'
          ? 'POD misuse'
          : space.type === 'Restricted'
            ? 'Restricted zone'
            : space.type === 'EV'
              ? 'EV non-charging'
              : 'Non-payment';
      items.push({
        id: `VIO-${space.code}`,
        space,
        caseRecord: undefined,
        isConfirmed: space.status === 'violation',
        fineAed: defaultFineFor(fallbackType, space.type),
        violationLabel: fallbackType,
      });
    }

    return items.sort((a, b) => Number(b.isConfirmed) - Number(a.isConfirmed));
  }, [state.cases, state.spaces, activeConfig]);

  const avgRobotBattery = useMemo(() => {
    if (!state.robots.length) return 0;
    const sum = state.robots.reduce((acc, r) => acc + r.battery1, 0);
    return Math.round(sum / state.robots.length);
  }, [state.robots]);

  // Enforce ONLY ONE robot actively simulating inspection motion on the map;
  // all remaining units stand in their charging/docking stations beside each zone camera.
  const activePatrolRobotId = useMemo(() => {
    const patrolling = state.robots.find(
      (r) => r.status === 'patrolling' || r.status === 'reinspecting'
    );
    return patrolling?.id || state.robots[0]?.id || 'lynx-local-01';
  }, [state.robots]);

  const handleDispatchNearestRobot = async (space: ParkingSpace) => {
    const candidate =
      state.robots.find((r) => r.zoneId === space.zoneId && r.status !== 'offline') ||
      state.robots.find((r) => r.status !== 'offline') ||
      state.robots[0];
    if (!candidate) return;
    setBusyAction('robot');
    try {
      await onDispatchRobot({
        robotId: candidate.id,
        taskType: 'reinspect',
        targetZoneId: space.zoneId,
        targetSpaceId: space.id,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDispatchZonePatrol = async (zoneId: string) => {
    const candidate =
      state.robots.find((r) => r.zoneId === zoneId && r.status !== 'offline') ||
      state.robots.find((r) => r.status !== 'offline') ||
      state.robots[0];
    if (!candidate) return;
    setBusyAction('robot');
    try {
      await onDispatchRobot({
        robotId: candidate.id,
        taskType: 'patrol',
        targetZoneId: zoneId,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateBayAnpr = async (space: ParkingSpace, customPlate?: string) => {
    const cam =
      state.cameras.find((c) => c.zoneId === space.zoneId && c.status === 'online') ||
      state.cameras[0];
    if (!cam) return;
    setBusyAction('anpr');
    try {
      await onTriggerCameraCapture({
        cameraId: cam.id,
        action: 'capture_frame',
        spaceId: space.id,
        plateOverride: customPlate || space.plate || 'AD 5 88321',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const selectedProfile = selectedSpace
    ? getVehicleProfileForSpace(selectedSpace, linkedCase, state.registeredVehicles, state.cases)
    : null;

  const is3d = mapLayer === 'twin_3d';

  return (
    <div className="flex flex-col gap-3.5 xl:h-full pb-1">
      {/* ROW 1: 4 Sleek Gradient-Bordered Murthy-Glass KPI Cards (2x2 on mobile/tablet, 4-col on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 shrink-0">
        {/* KPI 1: Occupancy (Matched to ANPR Box Style) */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-[#0054A6]/65 via-sky-400/55 to-indigo-400/60 dark:from-sky-500/45 dark:via-slate-700 dark:to-indigo-500/45 shadow-[0_12px_32px_rgba(2,132,199,0.08)]"
        >
          <div className="h-full bg-white/86 dark:bg-[#111827]/88 backdrop-blur-2xl rounded-2xl p-3.5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t.kpiOccupancy}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {counts.free} {t.freeLabel} · {counts.occupied} {t.compliantLabel}
                </div>
              </div>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                {state.analytics.occupancyRatePct.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0054A6] to-[#0284C7] rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, state.analytics.occupancyRatePct))}%` }}
                  title={t.kpiOccupancy}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>
                  {counts.total - counts.free} {t.occupiedShort}
                </span>
                <span className="text-[#0054A6] dark:text-sky-400 font-bold">
                  {counts.total} {t.totalShort} {t.baysUnit}
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* KPI 2: Compliance Cases Queue */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.03 }}
          onClick={() => onNavigateTab?.('inspection')}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-rose-500/70 via-amber-400/55 to-rose-600/65 dark:from-rose-500/60 dark:via-slate-700 dark:to-rose-600/50 shadow-[0_12px_32px_rgba(225,29,72,0.08)] cursor-pointer transition-all hover:-translate-y-0.5"
        >
          <div className="h-full bg-white/86 dark:bg-[#111827]/88 backdrop-blur-2xl rounded-2xl p-3.5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t.kpiAttention}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {counts.review} {t.reviewLabel} · {counts.violation} {t.confirmedLabel}
                </div>
              </div>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-[#E11D48] dark:text-rose-400">
                {counts.review + counts.violation}
              </span>
            </div>
            <div className="mt-2.5 space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden flex">
                <div
                  className="bg-amber-500 transition-all duration-500"
                  style={{
                    width: `${
                      (counts.review / Math.max(1, counts.review + counts.violation)) * 100
                    }%`,
                  }}
                />
                <div
                  className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] transition-all duration-500"
                  style={{
                    width: `${
                      (counts.violation / Math.max(1, counts.review + counts.violation)) * 100
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>{t.graceEngineSub}</span>
                <span className="text-[#E11D48] dark:text-rose-400 font-bold">
                  {t.openQueueLink}
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* KPI 3: Parking Resources (Inspectors, Robots & Patrols) */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.06 }}
          onClick={() => setLeftPanelTab('robots')}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-[#0054A6]/65 via-sky-400/55 to-indigo-400/60 dark:from-sky-500/45 dark:via-slate-700 dark:to-indigo-500/45 shadow-[0_12px_32px_rgba(2,132,199,0.08)] cursor-pointer transition-all hover:-translate-y-0.5"
        >
          <div className="h-full bg-white/86 dark:bg-[#111827]/88 backdrop-blur-2xl rounded-2xl p-3.5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t.kpiRobots}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {parkingResourcesData.inspectors.length} {isAr ? 'مفتش' : 'insp.'} ·{' '}
                  {parkingResourcesData.robots.length} {isAr ? 'روبوت' : 'robots'} ·{' '}
                  {parkingResourcesData.patrols.length} {isAr ? 'دورية' : 'patrols'}
                </div>
              </div>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                {parkingResourcesData.active}/{parkingResourcesData.assignedTotal}
              </span>
            </div>
            <div className="mt-2.5 space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0054A6] to-[#0284C7] rounded-full transition-all duration-500"
                  style={{ width: `${parkingResourcesData.activePct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>
                  {parkingResourcesData.activePct}% {isAr ? 'متاح' : 'online'} ·{' '}
                  {parkingResourcesData.standbyOrOff} {isAr ? 'غير متاح' : 'off'}
                </span>
                <span className="text-[#0054A6] dark:text-sky-400 font-bold">
                  {isAr ? 'فتح الموارد →' : 'Open Resources →'}
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* KPI 4: ANPR Exact Match & Merged Camera Trigger */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.09 }}
          onClick={() => setShowMergedCameras((v) => !v)}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-[#0054A6]/65 via-sky-400/55 to-indigo-400/60 dark:from-sky-500/45 dark:via-slate-700 dark:to-indigo-500/45 shadow-[0_12px_32px_rgba(2,132,199,0.08)] cursor-pointer transition-all hover:-translate-y-0.5"
        >
          <div className="h-full bg-white/86 dark:bg-[#111827]/88 backdrop-blur-2xl rounded-2xl p-3.5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t.kpiAnpr}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {state.cameras.filter((c) => c.status === 'online').length}/{state.cameras.length}{' '}
                  {t.streamsLabel}
                </div>
              </div>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                {state.analytics.anprExactMatchRate.toFixed(2)}%
              </span>
            </div>
            <div className="mt-2.5 space-y-1">
              <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0054A6] to-[#0284C7] rounded-full transition-all duration-500"
                  style={{ width: `${state.analytics.anprExactMatchRate}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>
                  {state.analytics.anprRawCorrect}/{state.analytics.anprTotalReads} {t.exactReadsLabel}
                </span>
                <span className="text-[#0054A6] dark:text-sky-400 font-bold">
                  {t.mergeCamerasBtn} →
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* ANIMATED MERGED MULTI-CAMERA & ROBOT WALL */}
      <AnimatePresence>
        {showMergedCameras && (
          <motion.div
            key="merged-camera-wall"
            initial={{ opacity: 0, height: 0, scale: 0.98 }}
            animate={{ opacity: 1, height: 'auto', scale: 1 }}
            exit={{ opacity: 0, height: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-lg">
            <div className="bg-white/92 dark:bg-[#111827]/94 backdrop-blur-xl rounded-3xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span>
                    {state.cameras.length + state.robots.length} {t.camFeedsUnit} · RTSP / WebRTC
                  </span>
                </div>
                <button
                  onClick={() => setShowMergedCameras(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-slate-800 to-slate-900 text-white shadow-xs hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t.closeMergedCameras}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                {state.cameras.map((cam) => (
                  <motion.div
                    key={cam.id}
                    whileHover={{ y: -2 }}
                    onClick={() => {
                      setSelectedEntity({ kind: 'camera', id: cam.id });
                      setInspectorOpen(true);
                    }}
                    className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 cursor-pointer shadow-xs"
                  >
                    <ResilientImage
                      src={resolveMediaUrl(cam.feedImage, CAM_PHOTO_A)}
                      alt={cam.name}
                      className="w-full h-26 object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-6 left-1/3 w-14 h-5 border border-emerald-400 bg-emerald-500/15 rounded-xs pointer-events-none flex items-end justify-center">
                      <span className="text-[8px] font-mono font-bold bg-emerald-600 text-white px-1 leading-tight">
                        ANPR LOCK
                      </span>
                    </div>
                    <div className="absolute top-2 start-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-xs text-[10px] font-mono font-bold text-white flex items-center gap-1">
                      <Camera className="w-3 h-3 text-sky-400" />
                      <span>{cam.id}</span>
                    </div>
                    <div className="absolute top-2 end-2 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-emerald-400">
                      {cam.fps} FPS
                    </div>
                    <div className="p-2 bg-white dark:bg-slate-900 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {cam.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {cam.zoneId}
                      </span>
                    </div>
                  </motion.div>
                ))}

                {state.robots.map((robot) => (
                  <motion.div
                    key={robot.id}
                    whileHover={{ y: -2 }}
                    onClick={() => {
                      setSelectedEntity({ kind: 'robot', id: robot.id });
                      setInspectorOpen(true);
                    }}
                    className="group relative rounded-2xl overflow-hidden border border-emerald-500/40 bg-slate-900 cursor-pointer shadow-xs"
                  >
                    <ResilientImage
                      src={resolveMediaUrl(robot.feedImage, ROBOT_PHOTO)}
                      alt={robot.name}
                      className="w-full h-26 object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2 start-2 px-1.5 py-0.5 rounded bg-emerald-950/85 backdrop-blur-xs text-[10px] font-mono font-bold text-emerald-300 flex items-center gap-1">
                      <PatrolRobotSvgIcon className="w-3.5 h-3.5" />
                      <span>{robot.id}</span>
                    </div>
                    <div className="absolute top-2 end-2 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                      {t.batLabel} {robot.battery1}%
                    </div>
                    <div className="p-2 bg-white dark:bg-slate-900 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {robot.name}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                        {robot.zoneId}
                      </span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ROW 2: ARCHITECTURAL SPLIT — Slim Collapsible Left Panel (~20%) Bottom-Aligned with Full-Height Edge-to-Edge Parking Map */}
      <div className="flex flex-col xl:flex-row gap-3.5 items-stretch flex-1 min-h-0">
        {/* LEFT COLUMN: Slimmer Collapsible Zones / RMS Fleet Panel (~20% width, aligned to map bottom) with Gradient Border */}
        <div
          className={`w-full ${
            zonesPanelCollapsed ? 'xl:w-[60px]' : 'xl:w-[22.5%] xl:min-w-[264px]'
          } xl:h-full max-h-[340px] sm:max-h-[380px] xl:max-h-none min-h-[260px] xl:min-h-[460px] shrink-0 p-[1.5px] rounded-[24px] bg-gradient-to-br from-sky-300/70 via-white/95 to-teal-300/60 dark:from-sky-500/40 dark:via-slate-700/75 dark:to-emerald-500/40 shadow-[0_18px_48px_rgba(15,23,42,0.08)] transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`}
        >
          <div
            className={`w-full h-full bg-white/78 dark:bg-[#111827]/84 backdrop-blur-2xl rounded-[22.5px] ${
              zonesPanelCollapsed ? 'p-1.5' : 'p-2.5'
            } flex flex-col justify-between transition-[padding] duration-300 overflow-hidden`}
          >
          {zonesPanelCollapsed ? (
            <motion.div
              key="zones-collapsed-rail"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="flex xl:flex-col items-center justify-between xl:justify-start gap-2 h-full py-0.5"
            >
              {/* Expand Button — Sleek Duotone Sidebar Toggle */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => setZonesPanelCollapsed(false)}
                title={pickLang(lang, {
                  en: 'Expand Parking & Resources panel',
                  ar: 'توسيع لوحة المواقف والموارد',
                  ur: 'پارکنگ اور وسائل پینل کھولیں',
                  ru: 'Развернуть панель ресурсов',
                })}
                aria-label={isAr ? 'توسيع اللوحة' : 'Expand Parking & Resources panel'}
                className="w-10 h-10 rounded-[14px] bg-slate-900/10 hover:bg-slate-900/15 border border-slate-300/70 text-slate-800 dark:bg-white/10 dark:hover:bg-white/15 dark:border-slate-700 dark:text-slate-100 flex items-center justify-center transition-all cursor-pointer shrink-0"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  className={isRtl ? '-scale-x-100' : ''}
                  aria-hidden="true"
                >
                  <rect x="3.5" y="4.5" width="6.5" height="15" rx="2.2" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.75" />
                  <path d="M13.5 8.5L17 12L13.5 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M17.5 8.5L21 12L17.5 15.5" stroke="currentColor" strokeWidth="1.75" strokeOpacity="0.55" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.button>

              <div className="hidden xl:block w-6 h-px bg-slate-200/90 dark:bg-slate-700/80 my-0.5 shrink-0" />

              {/* Parking Icon — Crisp Duotone Smart Parking Badge */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setLeftPanelTab('zones');
                  setStatusFilter('ALL');
                  setZonesPanelCollapsed(false);
                }}
                title={pickLang(lang, {
                  en: 'Parking',
                  ar: 'المواقف',
                  ur: 'پارکنگ',
                  ru: 'Парковка',
                })}
                className={`w-10 h-10 rounded-[14px] border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                  leftPanelTab === 'zones' && statusFilter !== 'violation' && statusFilter !== 'awaiting_review'
                    ? 'bg-[#0054A6]/15 border-[#0054A6]/45 text-[#0054A6] dark:bg-sky-400/20 dark:border-sky-400/50 dark:text-sky-300 ring-2 ring-[#0054A6]/15'
                    : 'bg-[#0054A6]/[0.05] hover:bg-[#0054A6]/[0.11] dark:bg-sky-400/[0.08] dark:hover:bg-sky-400/[0.15] border-sky-200/60 dark:border-sky-800/50 text-[#0054A6]/85 dark:text-sky-300/90'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M9.5 16.5V7.8H13.2C14.95 7.8 16.1 8.85 16.1 10.45C16.1 12.05 14.95 13.1 13.2 13.1H9.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.button>

              {/* Resources Icon — Crisp Duotone Fleet & Field Resources */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setLeftPanelTab('robots');
                  setZonesPanelCollapsed(false);
                }}
                title={pickLang(lang, {
                  en: 'Resources',
                  ar: 'الموارد',
                  ur: 'وسائل',
                  ru: 'Ресурсы',
                })}
                className={`w-10 h-10 rounded-[14px] border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                  leftPanelTab === 'robots'
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:bg-emerald-400/20 dark:border-emerald-400/50 dark:text-emerald-300 ring-2 ring-emerald-500/15'
                    : 'bg-emerald-500/[0.05] hover:bg-emerald-500/[0.11] dark:bg-emerald-400/[0.08] dark:hover:bg-emerald-400/[0.15] border-emerald-200/60 dark:border-emerald-800/50 text-emerald-700/85 dark:text-emerald-300/90'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="4.2" r="1.6" fill="currentColor" />
                  <path d="M12 5.8V8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  <rect x="4.5" y="8" width="15" height="10.5" rx="3.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
                  <circle cx="9.2" cy="13.2" r="1.4" fill="currentColor" />
                  <circle cx="14.8" cy="13.2" r="1.4" fill="currentColor" />
                  <path d="M8.5 20.5H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </motion.button>

              {/* Violations Icon — Crisp Duotone Enforcement Shield + Live Pulse Dot */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setLeftPanelTab('zones');
                  setStatusFilter('violation');
                  setZonesPanelCollapsed(false);
                }}
                title={pickLang(lang, {
                  en: 'Violations',
                  ar: 'المخالفات',
                  ur: 'خلاف ورزیاں',
                  ru: 'Нарушения',
                })}
                className={`relative w-10 h-10 rounded-[14px] border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                  statusFilter === 'violation' || statusFilter === 'awaiting_review'
                    ? 'bg-rose-500/15 border-rose-500/45 text-[#E11D48] dark:bg-rose-400/20 dark:border-rose-400/50 dark:text-rose-300 ring-2 ring-rose-500/15'
                    : 'bg-rose-500/[0.05] hover:bg-rose-500/[0.11] dark:bg-rose-400/[0.08] dark:hover:bg-rose-400/[0.15] border-rose-200/60 dark:border-rose-800/50 text-[#E11D48]/85 dark:text-rose-300/90'
                }`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 3.2L19 6.1V11.6C19 16.1 15.95 19.85 12 21C8.05 19.85 5 16.1 5 11.6V6.1L12 3.2Z"
                    fill="currentColor"
                    fillOpacity="0.16"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path d="M12 8.6V12.6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                  <circle cx="12" cy="15.8" r="1.15" fill="currentColor" />
                </svg>
                {violationTickets.length > 0 &&
                  statusFilter !== 'violation' &&
                  statusFilter !== 'awaiting_review' && (
                    <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D48] text-white font-mono text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-xs">
                      {violationTickets.length > 99 ? '99+' : violationTickets.length}
                    </span>
                  )}
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              key="zones-expanded-content"
              initial={{ opacity: 0, x: isRtl ? 10 : -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-2.5 flex-1 min-h-0 flex flex-col"
            >
              {/* Dual Mode Tabs: Parking & RMS + Collapse Button */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLeftPanelTab('zones')}
                  className={`flex-1 min-w-0 rounded-xl px-2.5 py-2 border transition-all duration-200 hover:-translate-y-0.5 flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                    leftPanelTab === 'zones'
                      ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] border-sky-400/60 text-white shadow-md shadow-[#0054A6]/20'
                      : 'bg-white/85 dark:bg-slate-900/85 border-white/90 dark:border-slate-800 hover:border-sky-400/70 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                      leftPanelTab === 'zones'
                        ? 'bg-white/20 text-white'
                        : 'bg-gradient-to-br from-[#0054A6] to-[#0284C7] text-white'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                  </span>
                  <span className="text-[11px] font-bold whitespace-nowrap">
                    {pickLang(lang, {
                      en: 'Parking',
                      ar: 'المواقف',
                      ur: 'پارکنگ',
                      ru: 'Парковка',
                    })}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setLeftPanelTab((prev) => (prev === 'robots' ? 'zones' : 'robots'))
                  }
                  className={`flex-1 min-w-0 rounded-xl px-2.5 py-2 border transition-all duration-200 hover:-translate-y-0.5 flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                    leftPanelTab === 'robots'
                      ? 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#0D9488] border-emerald-400/60 text-white shadow-md shadow-emerald-600/20'
                      : 'bg-white/85 dark:bg-slate-900/85 border-white/90 dark:border-slate-800 hover:border-emerald-400/80 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                      leftPanelTab === 'robots'
                        ? 'bg-white/20 text-white'
                        : 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                    }`}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="4.2" r="1.8" fill="currentColor" />
                      <path d="M12 6V8.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      <rect x="4.5" y="8.2" width="15" height="10.3" rx="3.8" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2" />
                      <circle cx="9.2" cy="13.3" r="1.5" fill="currentColor" />
                      <circle cx="14.8" cy="13.3" r="1.5" fill="currentColor" />
                    </svg>
                  </span>
                  <span className="text-[11px] font-bold whitespace-nowrap">
                    {pickLang(lang, {
                      en: 'Resources',
                      ar: 'الموارد',
                      ur: 'وسائل',
                      ru: 'Ресурсы',
                    })}
                  </span>
                </button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setZonesPanelCollapsed(true)}
                  title={isAr ? 'طي اللوحة لتوسيع الخريطة' : 'Collapse panel to widen map'}
                  aria-label={isAr ? 'طي اللوحة لتوسيع الخريطة' : 'Collapse panel to widen map'}
                  className="w-8 h-8 rounded-xl bg-white/85 dark:bg-slate-800 border border-white/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white hover:text-[#0054A6] flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-2xs"
                >
                  <PanelLeftClose className={`w-3.5 h-3.5 ${isRtl ? '-scale-x-100' : ''}`} />
                </motion.button>
              </div>

              <AnimatePresence mode="wait">
                {leftPanelTab === 'robots' ? (
                /* =====================================================================
                   RESOURCES TAB — Inspectors, Robots & ANPR Patrols Inside Parking Area
                   ===================================================================== */
                <motion.div
                  key="resources-fleet-tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-2.5 flex-1 min-h-0 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2 px-1 shrink-0">
                    <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 truncate">
                      {isAr ? 'الموارد النشطة داخل الموقف' : 'Active Resources Inside'} ({parkingResourcesData.active})
                    </span>
                    <button
                      type="button"
                      onClick={() => setLeftPanelTab('zones')}
                      className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                    >
                      {isAr ? '← المناطق' : '← Zones'}
                    </button>
                  </div>

                  {/* Resource Kind Filter Pills */}
                  <div className="grid grid-cols-4 gap-1 shrink-0">
                    {(
                      [
                        ['ALL', isAr ? 'الكل' : 'All', parkingResourcesData.total],
                        ['inspector', isAr ? 'مفتشون' : 'Insp.', parkingResourcesData.inspectors.length],
                        ['robot', isAr ? 'روبوتات' : 'Robots', parkingResourcesData.robots.length],
                        ['patrol', isAr ? 'دوريات' : 'Patrols', parkingResourcesData.patrols.length],
                      ] as const
                    ).map(([key, label, count]) => {
                      const active = resourceKindFilter === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setResourceKindFilter(key)}
                          className={`py-1 px-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer truncate ${
                            active
                              ? 'bg-[#0F2942] text-white dark:bg-sky-500 shadow-2xs'
                              : 'bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:bg-white'
                          }`}
                        >
                          {label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pe-0.5">
                    {parkingResourcesData.total === 0 && (
                      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {isAr ? 'لا توجد موارد نشطة داخل هذا الموقف حالياً' : 'No active resources currently inside this parking area.'}
                      </div>
                    )}

                    {/* 1. FIELD INSPECTOR CARDS */}
                    {(resourceKindFilter === 'ALL' || resourceKindFilter === 'inspector') &&
                      parkingResourcesData.inspectors.map((ins) => {
                        const isAvailable = ins.status === 'available';
                        const isBusy = ins.status === 'busy';
                        const displayName = isAr ? ins.nameAr || ins.name : ins.name;
                        const statusLabel = isAvailable
                          ? isAr ? 'متاح' : 'Available'
                          : isBusy
                            ? isAr ? 'مشغول' : 'On Task'
                            : ins.status === 'break'
                              ? isAr ? 'استراحة' : 'Break'
                              : isAr ? 'خارج الخدمة' : 'Off Duty';

                        return (
                          <div
                            key={`ins-${ins.id}`}
                            className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-white/90 to-[#0054A6]/45 dark:from-sky-500/45 dark:via-slate-800 dark:to-blue-600/40 shadow-sm hover:from-[#0054A6]/75 hover:to-sky-400/75 transition-all"
                          >
                            <motion.div
                              whileHover={{ y: -1.5, scale: 1.006 }}
                              whileTap={{ scale: 0.99 }}
                              onClick={() => {
                                if (ins.zoneId) setZoneFilter(ins.zoneId);
                              }}
                              className="rounded-2xl p-2.5 bg-white dark:bg-[#0F172A] cursor-pointer space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-10 h-10 rounded-full bg-sky-50 dark:bg-sky-900/30 border-2 border-[#0054A6]/45 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                                    <img
                                      src="/assets/icons/dispatch-inspector-3d.png"
                                      alt={displayName}
                                      className="w-9 h-9 object-contain"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 text-[9.5px] font-extrabold uppercase tracking-wide">
                                      <span>{isAr ? 'مفتش' : 'Inspector'}</span>
                                    </div>
                                    <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                                      {displayName}
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                                    isAvailable
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-700/60 dark:text-emerald-300'
                                      : isBusy
                                        ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/30 dark:border-amber-700/60 dark:text-amber-300'
                                        : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </div>

                              <div className="flex items-center justify-between text-[10.5px] text-slate-600 dark:text-slate-400 px-0.5">
                                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                  {ins.zoneId || (isAr ? 'غير معين' : 'Unassigned')}
                                </span>
                                <span>
                                  {isAr ? 'منجز اليوم:' : 'Done today:'}{' '}
                                  <strong className="font-mono text-slate-900 dark:text-white">
                                    {ins.completedToday ?? 0}
                                  </strong>
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (ins.zoneId) setZoneFilter(ins.zoneId);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10px] font-bold transition-colors cursor-pointer"
                                >
                                  <Crosshair className="w-3 h-3" />
                                  <span>{isAr ? 'على الخريطة' : 'Locate'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMapAssetModalTarget({
                                      kind: 'inspector',
                                      id: ins.id,
                                      name: displayName,
                                      zoneId: ins.zoneId,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0F2942] to-[#0054A6] hover:from-[#0054A6] hover:to-[#0284C7] text-white text-[10px] font-bold shadow-xs transition-all cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>{isAr ? 'إسناد مهمة' : 'Assign Task'}</span>
                                </button>
                              </div>
                            </motion.div>
                          </div>
                        );
                      })}

                    {/* 2. AUTONOMOUS ROBOT CARDS */}
                    {(resourceKindFilter === 'ALL' || resourceKindFilter === 'robot') &&
                      parkingResourcesData.robots.map((robot) => {
                        const isPatrolling = robot.id === activePatrolRobotId;
                        const isRobotSelected =
                          selectedEntity.kind === 'robot' && selectedEntity.id === robot.id;
                        const dockInfo =
                          CAMERA_DOCK_POSITIONS[robot.zoneId] || CAMERA_DOCK_POSITIONS.PZ_A1;

                        return (
                          <div
                            key={robot.id}
                            className={`p-[1.5px] rounded-[17.5px] transition-all shadow-sm ${
                              isRobotSelected
                                ? 'bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-400 shadow-emerald-500/15'
                                : 'bg-gradient-to-br from-slate-300/70 via-white/90 to-emerald-300/60 dark:from-slate-700/75 dark:via-slate-800 dark:to-emerald-600/45 hover:from-emerald-400/75 hover:to-teal-400/70'
                            }`}
                          >
                            <motion.div
                              whileHover={{ y: -1.5, scale: 1.006 }}
                              whileTap={{ scale: 0.99 }}
                              onClick={() => {
                                setSelectedEntity({ kind: 'robot', id: robot.id });
                                setZoneFilter(robot.zoneId);
                                setInspectorOpen(true);
                              }}
                              className="group relative overflow-hidden rounded-2xl p-2.5 bg-white dark:bg-[#0F172A] cursor-pointer"
                            >
                              <img
                                src={resolveMediaUrl(robot.feedImage, ROBOT_PHOTO)}
                                alt={robot.id}
                                className="absolute inset-0 w-full h-full object-cover object-right-top opacity-[0.81] transition-transform duration-500 group-hover:scale-105"
                              />
                              <div
                                className="absolute inset-0 dark:hidden"
                                style={{
                                  background:
                                    'linear-gradient(225deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.55) 38%, rgba(255,255,255,0.92) 70%, rgba(255,255,255,0.98) 100%)',
                                }}
                              />
                              <div
                                className="hidden dark:block absolute inset-0"
                                style={{
                                  background:
                                    'linear-gradient(225deg, rgba(15,23,42,0.12) 0%, rgba(15,23,42,0.68) 40%, rgba(15,23,42,0.94) 72%, rgba(15,23,42,0.98) 100%)',
                                }}
                              />

                              <div className="relative z-10 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[#141619]/90 text-white font-mono text-[10.5px] font-extrabold shadow-2xs">
                                      <span>{robot.id.toUpperCase()}</span>
                                    </div>
                                    <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-1 truncate">
                                      {robot.model}
                                    </div>
                                  </div>

                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold backdrop-blur-md border shadow-2xs whitespace-nowrap ${
                                        isPatrolling
                                          ? 'bg-emerald-500/90 border-emerald-300 text-white'
                                          : 'bg-white/85 dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      {isPatrolling
                                        ? isAr ? 'دورية نشطة' : 'Active Patrol'
                                        : isAr ? `شحن · ${dockInfo.camId}` : `Charging · ${dockInfo.camId}`}
                                    </span>
                                    <div className="px-1.5 py-0.5 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-emerald-400/45 backdrop-blur-md shadow-2xs flex items-center justify-center">
                                      <img
                                        src={ICON_ROBOT_PNG}
                                        alt={`${robot.id} Robot`}
                                        className="w-7 h-5 object-contain"
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5 max-w-[85%]">
                                  <div>
                                    <div className="flex justify-between text-[10px] font-mono text-slate-600 dark:text-slate-300 mb-0.5">
                                      <span>{isAr ? 'بطارية 1' : 'Bat 1'}</span>
                                      <span className="font-bold text-slate-900 dark:text-white">
                                        {robot.battery1}%
                                      </span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          robot.battery1 > 60
                                            ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                                            : 'bg-gradient-to-r from-amber-500 to-orange-500'
                                        }`}
                                        style={{ width: `${robot.battery1}%` }}
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <div className="flex justify-between text-[10px] font-mono text-slate-600 dark:text-slate-300 mb-0.5">
                                      <span>{isAr ? 'بطارية 2' : 'Bat 2'}</span>
                                      <span className="font-bold text-slate-900 dark:text-white">
                                        {robot.battery2}%
                                      </span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          robot.battery2 > 60
                                            ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                                            : 'bg-gradient-to-r from-amber-500 to-orange-500'
                                        }`}
                                        style={{ width: `${robot.battery2}%` }}
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                                  <div className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                    {robot.zoneId} · {robot.gpsFix}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white text-[10px] font-bold shadow-xs">
                                      <Crosshair className="w-3 h-3" />
                                      <span>{isAr ? 'الخريطة' : 'Locate'}</span>
                                    </span>
                                    {!isPatrolling && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onDispatchRobot({
                                            robotId: robot.id,
                                            taskType: 'patrol',
                                            targetZoneId: robot.zoneId,
                                          });
                                          setSelectedEntity({ kind: 'robot', id: robot.id });
                                        }}
                                        className="px-2 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[10px] font-bold shadow-xs transition-all cursor-pointer"
                                      >
                                        {isAr ? 'دورية' : 'Patrol'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          </div>
                        );
                      })}

                    {/* 3. MOBILE ANPR PATROL VEHICLE CARDS */}
                    {(resourceKindFilter === 'ALL' || resourceKindFilter === 'patrol') &&
                      parkingResourcesData.patrols.map((patrol) => {
                        const isActive = patrol.status === 'patrolling' || patrol.status === 'dispatched';
                        const statusLabel =
                          patrol.status === 'patrolling'
                            ? isAr ? 'في دورية' : 'Patrolling'
                            : patrol.status === 'dispatched'
                              ? isAr ? 'مُرسل لمهمة' : 'Dispatched'
                              : patrol.status === 'standby'
                                ? isAr ? 'جاهز' : 'Standby'
                                : patrol.status === 'maintenance'
                                  ? isAr ? 'صيانة' : 'Maintenance'
                                  : isAr ? 'غير متصل' : 'Offline';

                        return (
                          <div
                            key={`pat-${patrol.id}`}
                            className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-slate-400/70 via-white/90 to-indigo-400/50 dark:from-slate-600 dark:via-slate-800 dark:to-indigo-500/45 shadow-sm hover:from-indigo-400/75 hover:to-slate-500/75 transition-all"
                          >
                            <motion.div
                              whileHover={{ y: -1.5, scale: 1.006 }}
                              whileTap={{ scale: 0.99 }}
                              onClick={() => {
                                if (patrol.zoneId) setZoneFilter(patrol.zoneId);
                              }}
                              className="rounded-2xl p-2.5 bg-white dark:bg-[#0F172A] cursor-pointer space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 border-2 border-slate-500/45 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                                    <img
                                      src="/assets/icons/dispatch-patrol-3d.png?v=3"
                                      alt={patrol.name}
                                      className="w-9 h-9 object-contain"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900 dark:bg-slate-700 text-white font-mono text-[9.5px] font-extrabold">
                                      <span>{patrol.plate}</span>
                                    </div>
                                    <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                                      {patrol.name}
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                                    isActive
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-700/60 dark:text-emerald-300'
                                      : patrol.status === 'standby'
                                        ? 'bg-sky-50 border-sky-200 text-sky-700 dark:bg-sky-900/30 dark:border-sky-700/60 dark:text-sky-300'
                                        : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </div>

                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[10.5px] text-slate-600 dark:text-slate-400">
                                  <span className="truncate max-w-[65%]">
                                    {patrol.driverName || patrol.vehicleModel}
                                  </span>
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    {patrol.batteryOrFuelPct}%
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-slate-700 to-indigo-500"
                                    style={{ width: `${Math.max(0, Math.min(100, patrol.batteryOrFuelPct))}%` }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                                <span className="text-[10.5px] font-mono font-semibold text-slate-700 dark:text-slate-300 truncate">
                                  {patrol.zoneId} · {patrol.scansToday} {isAr ? 'مسح' : 'scans'}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (patrol.zoneId) setZoneFilter(patrol.zoneId);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10px] font-bold transition-colors cursor-pointer"
                                  >
                                    <Crosshair className="w-3 h-3" />
                                    <span>{isAr ? 'الخريطة' : 'Locate'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMapAssetModalTarget({
                                        kind: 'patrol',
                                        id: patrol.id,
                                        name: patrol.name,
                                        zoneId: patrol.zoneId,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gradient-to-r from-slate-800 to-indigo-700 hover:from-slate-700 hover:to-indigo-600 text-white text-[10px] font-bold shadow-xs transition-all cursor-pointer"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>{isAr ? 'إسناد' : 'Assign'}</span>
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          </div>
                        );
                      })}
                  </div>
                </motion.div>
              ) : (
                /* =====================================================================
                   ZONES TAB — Quick Status Filter Pills + Zone & Spot Cards
                   ===================================================================== */
                <motion.div
                  key="zones-list-tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-2.5 flex-1 min-h-0 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5 w-full">
                      {(
                        [
                          [
                            'ALL',
                            pickLang(lang, {
                              en: 'Parkings',
                              ar: 'المواقف',
                              ur: 'پارکنگز',
                              ru: 'Парковка',
                            }),
                            state.zones.length,
                          ],
                          [
                            'violation',
                            pickLang(lang, {
                              en: 'Violations',
                              ar: 'المخالفات',
                              ur: 'خلاف ورزیاں',
                              ru: 'Нарушения',
                            }),
                            violationTickets.length,
                          ],
                        ] as const
                      ).map(([key, label, pillCount]) => {
                        const isViol = key === 'violation';
                        const active = isViol
                          ? statusFilter === 'violation' || statusFilter === 'awaiting_review'
                          : statusFilter !== 'violation' && statusFilter !== 'awaiting_review';
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setStatusFilter(key)}
                            className={`flex-1 min-w-0 py-1.5 px-2.5 text-[11px] font-bold rounded-xl transition-all duration-200 hover:-translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              active
                                ? isViol
                                  ? 'bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#9F1239] text-white shadow-sm shadow-rose-500/25'
                                  : 'bg-gradient-to-r from-[#141619] to-[#272B33] text-white dark:from-white dark:to-slate-200 dark:text-slate-900 shadow-xs'
                                : isViol
                                  ? 'bg-rose-500/10 text-[#E11D48] border border-rose-500/25 hover:bg-gradient-to-r hover:from-[#E11D48] hover:to-[#BE123C] hover:text-white dark:text-rose-400'
                                  : 'bg-white/85 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-white/90 dark:border-slate-700 hover:bg-white'
                            }`}
                          >
                            <span className="truncate">{label}</span>
                            <span className="text-[10px] font-mono tabular-nums opacity-80 shrink-0">
                              {pillCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Distinct Cards: Violation Enforcement Tickets vs Compliant Parking Zones & Bays */}
                  <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pe-0.5">
                    {statusFilter === 'violation' || statusFilter === 'awaiting_review' ? (
                      (() => {
                        const filteredTickets = violationTickets.filter((item) => {
                          if (zoneFilter !== 'ALL' && item.space.zoneId !== zoneFilter) return false;
                          if (statusFilter === 'awaiting_review' && item.isConfirmed) return false;
                          return true;
                        });

                        if (!filteredTickets.length) {
                          return (
                            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5 text-center space-y-1.5">
                              <ShieldAlert className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                {pickLang(lang, {
                                  en: 'No Active Violation Tickets',
                                  ar: 'لا توجد مخالفات نشطة',
                                  ur: 'کوئی فعال خلاف ورزی ٹکٹ نہیں',
                                  ru: 'Активных нарушений нет',
                                })}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {pickLang(lang, {
                                  en: 'All occupied bays in view hold valid sessions or permits.',
                                  ar: 'جميع المواقف المشغولة في العرض الحالي لديها تصاريح أو جلسات دفع سارية.',
                                  ur: 'موجودہ تمام پارکنگ بے درست سیشن یا اجازت نامے رکھتی ہیں۔',
                                  ru: 'Все занятые места имеют активные сессии или разрешения.',
                                })}
                              </div>
                            </div>
                          );
                        }

                        return filteredTickets.map((ticket) => {
                          const { space, caseRecord, isConfirmed, fineAed } = ticket;
                          const zone = state.zones.find((z) => z.id === space.zoneId);
                          const isTicketSelected =
                            selectedEntity.kind === 'space' && selectedEntity.id === space.id;
                          const graceMin = Math.max(
                            1,
                            Math.ceil((caseRecord?.graceRemainingSec ?? 600) / 60)
                          );

                          const localizedViolationTitle = getExactViolationLabel(
                            caseRecord,
                            space.type,
                            lang
                          );

                          const caseStage = caseRecord?.stage;
                          const isCaseViolation =
                            isConfirmed || caseStage === 'confirmed';
                          const isCaseDeferred = caseStage === 'deferred';
                          const isCaseGraceOrReview =
                            !isCaseViolation && !isCaseDeferred;

                          const stageBadgeLabel = isCaseViolation
                            ? pickLang(lang, {
                                en: 'Violation',
                                ar: 'مخالفة',
                                ur: 'خلاف ورزی',
                                ru: 'Штраф',
                              })
                            : isCaseDeferred
                              ? pickLang(lang, {
                                  en: 'Deferred',
                                  ar: 'مؤجل',
                                  ur: 'مؤخر',
                                  ru: 'Отложено',
                                })
                              : caseStage === 'awaiting_review'
                                ? pickLang(lang, {
                                    en: 'Review',
                                    ar: 'مراجعة',
                                    ur: 'جائزہ',
                                    ru: 'Проверка',
                                  })
                                : pickLang(lang, {
                                    en: 'Grace',
                                    ar: 'سماح',
                                    ur: 'مہلت',
                                    ru: 'Льгота',
                                  });

                          const actionButtonClass = isCaseViolation
                            ? 'bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#9F1239] hover:from-[#F43F5E] hover:to-[#E11D48] text-white shadow-sm shadow-rose-500/25'
                            : isCaseDeferred
                              ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white shadow-sm shadow-indigo-500/25'
                              : isCaseGraceOrReview
                                ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white shadow-sm shadow-amber-500/25'
                                : 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-sm shadow-sky-500/20';

                          return (
                            <div key={ticket.id} className="flex items-stretch gap-1.5">
                              <div
                                className={`flex-1 min-w-0 p-[1.5px] rounded-[17.5px] transition-all shadow-sm ${
                                  isTicketSelected
                                    ? 'bg-gradient-to-br from-[#0054A6] via-sky-400 to-teal-400 shadow-sky-500/20'
                                    : 'bg-slate-200/85 hover:bg-slate-300/90 dark:bg-slate-700/80 dark:hover:bg-slate-600/80'
                                }`}
                              >
                                <motion.div
                                  whileHover={{ y: -2, scale: 1.006 }}
                                  whileTap={{ scale: 0.99 }}
                                  onClick={() => {
                                    setSelectedEntity({ kind: 'space', id: space.id });
                                    setInspectorOpen(true);
                                  }}
                                  className="group relative overflow-hidden h-full rounded-2xl p-2.5 bg-white dark:bg-[#0F172A] cursor-pointer"
                                >
                                  <div className="relative z-10">
                                    <div className="flex items-start justify-between gap-1.5">
                                      <div className="min-w-0">
                                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                                          {localizedViolationTitle}
                                        </div>
                                        <div className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate font-mono">
                                          {ticket.id} · {zone?.code || space.zoneId}
                                        </div>
                                      </div>
                                      <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold shrink-0 border bg-slate-100 dark:bg-slate-800 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                                        {stageBadgeLabel}
                                      </span>
                                    </div>

                                    <div className="my-2 flex items-center justify-between gap-1.5">
                                      <div className="min-w-0">
                                        <div className="text-[10px] font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                          {space.sourceId}
                                        </div>
                                        <div className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                          ANPR {(space.confidence * 100).toFixed(0)}%
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-0.5 shrink-0 px-0.5">
                                        <div className="w-2.5 border-b-2 border-dotted border-slate-300 dark:border-slate-600" />
                                        <ShieldAlert className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                                        <div className="w-2.5 border-b-2 border-dotted border-slate-300 dark:border-slate-600" />
                                      </div>

                                      <div className="text-end min-w-0">
                                        <div className="text-[10px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                          {isAr ? 'موقف' : 'Bay'} {space.code}
                                        </div>
                                        <div className="text-[9.5px] font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                          {space.plate || caseRecord?.plate || 'UNPAID'}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-1.5 text-start pb-2">
                                      <div className="min-w-0">
                                        <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                          {pickLang(lang, {
                                            en: 'FINE',
                                            ar: 'الغرامة',
                                            ur: 'جرمانہ',
                                            ru: 'ШТРАФ',
                                          })}
                                        </div>
                                        <div className="text-[10.5px] font-extrabold font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums whitespace-nowrap">
                                          {fineAed} AED
                                        </div>
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                          {isAr ? 'الموقف' : 'BAY'}
                                        </div>
                                        <div className="text-[10.5px] font-extrabold font-mono text-slate-900 dark:text-white mt-0.5 whitespace-nowrap">
                                          {space.code}
                                        </div>
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                          {pickLang(lang, {
                                            en: 'STAGE',
                                            ar: 'المرحلة',
                                            ur: 'مرحلہ',
                                            ru: 'СТАТУС',
                                          })}
                                        </div>
                                        <div className="text-[10.5px] font-extrabold text-slate-900 dark:text-white mt-0.5 whitespace-nowrap truncate">
                                          {isCaseViolation
                                            ? pickLang(lang, {
                                                en: 'Issued',
                                                ar: 'صادرة',
                                                ur: 'جاری',
                                                ru: 'Выписан',
                                              })
                                            : isCaseDeferred
                                              ? pickLang(lang, {
                                                  en: 'Deferred',
                                                  ar: 'مؤجل',
                                                  ur: 'مؤخر',
                                                  ru: 'Отлож.',
                                                })
                                              : `${graceMin}m`}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="bg-[#141619]/95 backdrop-blur-md text-white rounded-xl px-2 py-1.5 flex items-center justify-between gap-1.5">
                                      <span className="font-mono text-[10.5px] font-extrabold tracking-tight text-slate-100 whitespace-nowrap">
                                        {fineAed} AED
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const isCompliantBay =
                                            space.paymentStatus === 'paid' || space.paymentStatus === 'permit';
                                          if (caseRecord && !isCompliantBay && caseRecord.stage !== 'rejected') {
                                            onOpenCase(caseRecord.id);
                                          } else {
                                            setSelectedEntity({ kind: 'space', id: space.id });
                                            setInspectorOpen(true);
                                          }
                                        }}
                                        className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${actionButtonClass}`}
                                      >
                                        {caseRecord &&
                                        space.paymentStatus !== 'paid' &&
                                        space.paymentStatus !== 'permit' &&
                                        caseRecord.stage !== 'rejected'
                                          ? pickLang(lang, {
                                              en: 'Review Case',
                                              ar: 'مراجعة الحالة',
                                              ur: 'کیس دیکھیں',
                                              ru: 'Открыть',
                                            })
                                          : pickLang(lang, {
                                              en: 'Inspect Bay',
                                              ar: 'فحص الموقف',
                                              ur: 'بے دیکھیں',
                                              ru: 'Обзор',
                                            })}
                                      </button>
                                    </div>
                                  </div>
                                </motion.div>
                              </div>

                              <div className="flex flex-col gap-1 justify-start shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedEntity({ kind: 'space', id: space.id });
                                    setZoneFilter(space.zoneId);
                                    setInspectorOpen(true);
                                  }}
                                  title={pickLang(lang, {
                                    en: 'Locate violation on map',
                                    ar: 'تحديد المخالفة على الخريطة',
                                    ur: 'نقشے پر خلاف ورزی دیکھیں',
                                    ru: 'Показать на карте',
                                  })}
                                  className="w-7 h-7 rounded-xl border bg-white/88 dark:bg-slate-900 border-white/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white hover:text-[#0054A6] flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-2xs"
                                >
                                  <MapIcon className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDispatchNearestRobot(space)}
                                  title={t.dispatchRobotBtn}
                                  className="w-7 h-7 rounded-xl bg-white/88 dark:bg-slate-900 border border-white/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white hover:text-emerald-600 flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-2xs"
                                >
                                  <Bot className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPopupSpaceId(space.id)}
                                  title={t.openVehicleProfileBtn}
                                  className="w-7 h-7 rounded-xl border bg-white/88 dark:bg-slate-900 border-white/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white hover:text-[#E11D48] flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-2xs"
                                >
                                  <Car className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        });
                      })()
                    ) : (
                      /* PARKING ZONE CARDS (Each represents a complete Parking Zone & opens that zone separately) */
                      state.zones.map((zone) => {
                        const zSpaces = state.spaces.filter(
                          (s) => s.zoneId === zone.id && s.type !== 'Restricted'
                        );
                        const freeCount = zSpaces.filter((s) => s.status === 'free').length;
                        const paidCount = zSpaces.filter((s) => s.status === 'occupied').length;
                        const alertCount = zSpaces.filter(
                          (s) => s.status === 'awaiting_review' || s.status === 'violation'
                        ).length;
                        const totalBays = Math.max(1, zSpaces.length);
                        const occupiedPct = Math.round(((totalBays - freeCount) / totalBays) * 100);

                        const isZoneOpen =
                          zoneFilter === zone.id ||
                          (selectedEntity.kind === 'zone' && selectedEntity.id === zone.id);
                        const zoneCam = state.cameras.find((c) => c.zoneId === zone.id);
                        const zoneRobot = state.robots.find((r) => r.zoneId === zone.id);
                        const zoneEntity = (state.entities || []).find((e) => e.id === zone.entityId);

                        const categoryLabel =
                          zone.category === 'Standard'
                            ? pickLang(lang, { en: 'Standard', ar: 'قياسي', ur: 'معیاری', ru: 'Стандарт' })
                            : zone.category === 'Premium'
                              ? pickLang(lang, { en: 'Premium', ar: 'مميز', ur: 'پریمیم', ru: 'Премиум' })
                              : zone.category === 'Commercial'
                                ? pickLang(lang, { en: 'Commercial', ar: 'تجاري', ur: 'کمرشل', ru: 'Коммерц.' })
                                : pickLang(lang, { en: 'EV & POD', ar: 'شحن وأصحاب الهمم', ur: 'ای وی اور پی او ڈی', ru: 'EV и МГН' });

                        const freeWord = pickLang(lang, {
                          en: 'Free',
                          ar: 'شاغر',
                          ur: 'خالی',
                          ru: 'Своб.',
                        });

                        return (
                          <div key={zone.id} className="flex items-stretch gap-1.5">
                            <div
                              className={`flex-1 min-w-0 p-[1.5px] rounded-[17.5px] transition-all shadow-sm ${
                                isZoneOpen
                                  ? 'bg-gradient-to-br from-[#0054A6] via-sky-400 to-cyan-500 shadow-[#0054A6]/20'
                                  : alertCount > 0
                                    ? 'bg-gradient-to-br from-sky-400/65 via-slate-200/90 to-amber-400/55 dark:from-sky-500/45 dark:via-slate-700 dark:to-amber-500/45'
                                    : 'bg-gradient-to-br from-emerald-400/65 via-white/90 to-sky-400/65 dark:from-emerald-500/45 dark:via-slate-800 dark:to-sky-600/45'
                              }`}
                            >
                              <motion.div
                                whileHover={{ y: -2, scale: 1.008 }}
                                whileTap={{ scale: 0.99 }}
                                onClick={() => openZoneSeparately(zone.id)}
                                className="group relative overflow-hidden h-full rounded-2xl p-2.5 bg-white/95 dark:bg-[#0F172A]/95 cursor-pointer"
                              >
                                <div className="relative z-10">
                                  <div className="flex items-start justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                                        {zone.name}
                                      </div>
                                      <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300 mt-0.5 truncate font-mono">
                                        {zone.code} · {categoryLabel}
                                      </div>
                                      {zoneEntity && (
                                        <div className="mt-0.5 inline-flex items-center gap-1 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-full">
                                          <span
                                            className="w-1.5 h-1.5 rounded-full shrink-0"
                                            style={{ backgroundColor: zoneEntity.colorHex }}
                                          />
                                          <span className="truncate">{zoneEntity.name}</span>
                                        </div>
                                      )}
                                    </div>
                                    <span
                                      className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold shrink-0 border ${
                                        freeCount > 0
                                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                          : 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/35'
                                      }`}
                                    >
                                      {freeCount > 0
                                        ? `${freeCount} ${freeWord}`
                                        : pickLang(lang, {
                                            en: 'Full',
                                            ar: 'ممتلئ',
                                            ur: 'مکمل',
                                            ru: 'Занято',
                                          })}
                                    </span>
                                  </div>

                                  <div className="my-2 flex items-center justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <div className="text-[10px] font-bold text-slate-900 dark:text-slate-100 truncate">
                                        {zoneCam?.id || 'CAM-Z1'} · {zoneRobot?.id.slice(0, 8) || 'RMS'}
                                      </div>
                                      <div className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400">
                                        {zoneCam?.fps || 30} FPS · {zone.gracePeriodMinutes}m{' '}
                                        {pickLang(lang, { en: 'grace', ar: 'سماح', ur: 'مہلت', ru: 'льгота' })}
                                      </div>
                                    </div>

                                    <div className="flex-1 flex items-center gap-0.5 px-0.5">
                                      <div className="flex-1 border-b-2 border-dotted border-sky-400/70 dark:border-slate-600" />
                                      <Layers className="w-3 h-3 text-[#0054A6] dark:text-sky-400 shrink-0" />
                                      <div className="flex-1 border-b-2 border-dotted border-sky-400/70 dark:border-slate-600" />
                                    </div>

                                    <div className="text-end min-w-0">
                                      <div className="text-[10px] font-bold text-slate-900 dark:text-white truncate">
                                        {zSpaces.length}{' '}
                                        {pickLang(lang, { en: 'Bays', ar: 'مواقف', ur: 'بے', ru: 'Мест' })}
                                      </div>
                                      <div className="text-[9.5px] font-mono font-semibold text-[#0054A6] dark:text-sky-300 truncate">
                                        {occupiedPct}%{' '}
                                        {pickLang(lang, { en: 'Util.', ar: 'إشغال', ur: 'استعمال', ru: 'Занят.' })}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Slim Zone Occupancy Distribution Bar */}
                                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden flex mb-2">
                                    <div
                                      className="bg-emerald-500 transition-all duration-500"
                                      style={{ width: `${(freeCount / totalBays) * 100}%` }}
                                    />
                                    <div
                                      className="bg-sky-500 transition-all duration-500"
                                      style={{ width: `${(paidCount / totalBays) * 100}%` }}
                                    />
                                    <div
                                      className="bg-rose-500 transition-all duration-500"
                                      style={{ width: `${(alertCount / totalBays) * 100}%` }}
                                    />
                                  </div>

                                  <div className="grid grid-cols-3 gap-1.5 text-start pb-2">
                                    <div>
                                      <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        {pickLang(lang, { en: 'FREE', ar: 'شاغر', ur: 'خالی', ru: 'СВОБ.' })}
                                      </div>
                                      <div className="text-[11px] font-extrabold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                                        {freeCount}/{totalBays}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        {pickLang(lang, { en: 'PAID', ar: 'مدفوع', ur: 'ادا شدہ', ru: 'ОПЛАЧ.' })}
                                      </div>
                                      <div className="text-[11px] font-extrabold font-mono text-slate-900 dark:text-white mt-0.5">
                                        {paidCount}/{totalBays}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        {pickLang(lang, { en: 'ALERTS', ar: 'تنبيهات', ur: 'الَرٹس', ru: 'ТРЕВОГИ' })}
                                      </div>
                                      <div
                                        className={`text-[11px] font-extrabold font-mono mt-0.5 ${
                                          alertCount > 0
                                            ? 'text-[#E11D48] dark:text-rose-400'
                                            : 'text-slate-500 dark:text-slate-400'
                                        }`}
                                      >
                                        {alertCount}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-[#141619]/95 backdrop-blur-md text-white rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                                    <span className="font-mono text-[10.5px] font-extrabold tracking-tight whitespace-nowrap">
                                      {zone.tariffPeakAed} AED/{isAr ? 'س' : 'hr'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openZoneSeparately(zone.id);
                                      }}
                                      className="px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] cursor-pointer bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-sm shadow-sky-500/20"
                                    >
                                      {isZoneOpen
                                        ? pickLang(lang, {
                                            en: 'Zone Open',
                                            ar: 'المنطقة مفتوحة',
                                            ur: 'زون کھلا ہے',
                                            ru: 'Зона открыта',
                                          })
                                        : pickLang(lang, {
                                            en: 'Open Zone',
                                            ar: 'فتح المنطقة',
                                            ur: 'زون کھولیں',
                                            ru: 'Открыть зону',
                                          })}
                                    </button>
                                  </div>
                                </div>
                              </motion.div>
                            </div>

                            <div className="flex flex-col gap-1 justify-start shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (zoneFilter === zone.id) {
                                    setZoneFilter('ALL');
                                  } else {
                                    openZoneSeparately(zone.id);
                                  }
                                }}
                                title={
                                  zoneFilter === zone.id
                                    ? pickLang(lang, { en: 'Show all 4 zones on map', ar: 'إظهار جميع المناطق', ur: 'تمام زونز دکھائیں', ru: 'Все 4 зоны' })
                                    : pickLang(lang, { en: 'Focus zone on map', ar: 'تركيز المنطقة على الخريطة', ur: 'نقشے پر زون دیکھیں', ru: 'Показать зону' })
                                }
                                className={`w-7 h-7 rounded-xl border flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-2xs ${
                                  zoneFilter === zone.id
                                    ? 'bg-gradient-to-br from-[#0054A6] to-[#0284C7] text-white border-[#0054A6]'
                                    : 'bg-white/88 dark:bg-slate-900 border-white/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white'
                                }`}
                              >
                                <MapIcon className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDispatchZonePatrol(zone.id)}
                                title={t.patrolZoneBtn}
                                className="w-7 h-7 rounded-xl bg-white/88 dark:bg-slate-900 border border-white/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-300 flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-2xs"
                              >
                                <Bot className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openZoneSeparately(zone.id)}
                                title={pickLang(lang, { en: 'Open zone details & bays', ar: 'عرض تفاصيل ومواقف المنطقة', ur: 'زون کی تفصیلات کھولیں', ru: 'Открыть все места зоны' })}
                                className={`w-7 h-7 rounded-xl border flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-2xs ${
                                  isZoneOpen
                                    ? 'bg-[#141619] text-white border-[#141619] dark:bg-white dark:text-slate-900'
                                    : 'bg-white/88 dark:bg-slate-900 border-white/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white'
                                }`}
                              >
                                <Layers className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
          </div>
        </div>

        {/* RIGHT COLUMN (~80% expanded / ~95% when left panel collapsed): Full-Height Edge-to-Edge Aerial Map & 3D Isometric Spatial Deck with Gradient Border */}
        <div className="w-full xl:flex-1 xl:h-full min-w-0 flex flex-col transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]">
          <div className="flex-1 min-h-[390px] sm:min-h-[480px] lg:min-h-[540px] xl:min-h-[460px] w-full p-[1.5px] rounded-[27.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/75 dark:to-emerald-500/40 shadow-[0_18px_45px_rgba(15,23,42,0.14)] flex">
          <div className="relative flex-1 w-full rounded-[26px] overflow-hidden flex items-center justify-center">
            {/* TOP-START FROSTED GLASSMORPHIC ZONE FILTER, TWIN TELEMETRY LAYERS & 3D VIEW SWITCHER */}
            <div
              ref={zonesTopBarRef}
              className={`absolute top-3 start-3 z-20 transition-[max-width] duration-200 ${
                inspectorOpen
                  ? 'max-w-[calc(100%-64px)] xl:max-w-[calc(100%-390px)]'
                  : 'max-w-[calc(100%-64px)]'
              } p-[1.5px] rounded-[17.5px] bg-gradient-to-r from-sky-300/65 via-white/90 to-teal-300/60 dark:from-sky-500/40 dark:via-slate-700 dark:to-emerald-500/40 shadow-[0_10px_28px_rgba(15,23,42,0.12)]`}
            >
              <div className="flex flex-wrap items-center gap-1 p-1 sm:p-1.5 rounded-2xl bg-white/78 dark:bg-slate-900/78 backdrop-blur-xl backdrop-saturate-150">
                {['ALL', ...state.zones.map((z) => z.id)].map((zId) => (
                  <button
                    key={zId}
                    type="button"
                    onClick={() => {
                      if (zId === 'ALL') {
                        setZoneFilter('ALL');
                        if (selectedEntity.kind === 'zone') setInspectorOpen(false);
                      } else {
                        openZoneSeparately(zId);
                      }
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-xl transition-all duration-200 whitespace-nowrap cursor-pointer ${
                      zoneFilter === zId
                        ? 'bg-[#141619] text-white dark:bg-white dark:text-slate-950 shadow-sm scale-[1.02]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    {zId === 'ALL' ? t.allZones : zId}
                  </button>
                ))}

                <span className="h-4 w-px bg-slate-300/75 dark:bg-slate-700 mx-0.5" />

                <span className="px-2.5 py-1 text-[11px] font-bold rounded-xl inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white border border-emerald-400/60 shadow-sm whitespace-nowrap">
                  <MapIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {pickLang(lang, {
                      en: 'Live GIS & GPKG Map',
                      ar: 'خريطة GIS والطبقات الحية',
                      ur: 'لائیو GIS نقشہ',
                      ru: 'Живая GIS-карта',
                    })}
                  </span>
                </span>
              </div>
            </div>

            {/* MAIN INTERACTIVE STAGE: Live Google Maps + Clickable Slots & Fleet Assets */}
            <div className="relative w-full h-full">
              <YandexGeoNetworkMap
                zones={state.zones}
                spaces={state.spaces}
                entities={state.entities || []}
                focusedZoneId={zoneFilter}
                highlightedSpaceId={selectedEntity?.kind === 'space' ? selectedEntity.id : null}
                mapAssets={liveMapAssets}
                layersTopOffsetPx={zonesTopBarBottom}
                onSelectZone={(zId) => openZoneSeparately(zId)}
                onSelectSpace={(spId) => {
                  setSelectedEntity({ kind: 'space', id: spId });
                  setInspectorOpen(true);
                }}
                onSelectAsset={(asset) => setMapAssetModalTarget(asset)}
                lang={lang}
                className="w-full h-full"
              />
            </div>


            {/* UNIFIED BOTTOM OVERLAY ROW: TELEMETRY (START) + INTERACTIVE BAY STATUS LEGEND (END) — NEVER OVERLAPS */}
            <div className="hidden sm:flex absolute bottom-3 inset-x-3 z-20 items-center justify-between gap-2 pointer-events-none">
              <div className="hidden xl:flex min-w-0 max-w-[46%] pointer-events-auto px-3 py-1.5 rounded-2xl bg-white/88 dark:bg-slate-900/88 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_8px_24px_rgba(15,23,42,0.12)] items-center gap-2 text-[11px]">
                {(() => {
                  const hoverSpace =
                    hoveredEntity?.kind === 'space'
                      ? state.spaces.find((s) => s.id === hoveredEntity.id)
                      : undefined;
                  const hoverRobot =
                    hoveredEntity?.kind === 'robot'
                      ? state.robots.find((r) => r.id === hoveredEntity.id)
                      : undefined;
                  const hoverCam =
                    hoveredEntity?.kind === 'camera'
                      ? state.cameras.find((c) => c.id === hoveredEntity.id)
                      : undefined;

                  if (hoverSpace) {
                    return (
                      <>
                        <span className="font-mono font-extrabold text-[#0054A6] dark:text-sky-300 shrink-0">
                          {hoverSpace.code}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {hoverSpace.plate || t.statusFree}
                        </span>
                        <span className="text-slate-400">·</span>
                        <SpaceStatusLabel status={hoverSpace.status} lang={lang} />
                        <span className="hidden 2xl:inline font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                          ANPR {(hoverSpace.confidence * 100).toFixed(1)}%
                        </span>
                      </>
                    );
                  }
                  if (hoverRobot) {
                    return (
                      <>
                        <Bot className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="font-mono font-extrabold text-slate-900 dark:text-white shrink-0">
                          {hoverRobot.id}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700 dark:text-slate-200 truncate tabular-nums">
                          {hoverRobot.zoneId} · {hoverRobot.battery1}%
                        </span>
                      </>
                    );
                  }
                  if (hoverCam) {
                    return (
                      <>
                        <Camera className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span className="font-mono font-extrabold text-slate-900 dark:text-white shrink-0">
                          {hoverCam.id}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700 dark:text-slate-200 tabular-nums">
                          {hoverCam.fps} FPS
                        </span>
                      </>
                    );
                  }

                  const activePatrol = state.robots.find((r) => r.id === activePatrolRobotId);
                  return (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {pickLang(lang, {
                          en: 'Live Digital Twin',
                          ar: 'التوأم الرقمي المباشر',
                          ur: 'لائیو ڈیجیٹل ٹوئن',
                          ru: 'Живой двойник',
                        })}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {counts.free}/{counts.total} {t.freeLabel}
                      </span>
                      {activePatrol && (
                        <>
                          <span className="hidden 2xl:inline text-slate-400">·</span>
                          <span className="hidden 2xl:inline font-mono text-[10.5px] text-emerald-700 dark:text-emerald-400 truncate">
                            {activePatrol.id} → {activePatrol.targetSpaceId || activePatrol.zoneId}
                          </span>
                        </>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="ms-auto shrink-0 pointer-events-auto p-1 rounded-2xl bg-white/88 dark:bg-slate-900/88 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_8px_24px_rgba(15,23,42,0.12)] flex items-center gap-1">
                {(
                  [
                    { id: 'free', dot: 'bg-emerald-500', label: t.statusFree, count: counts.free },
                    { id: 'occupied', dot: 'bg-sky-500', label: t.statusOccupied, count: counts.occupied },
                    { id: 'awaiting_review', dot: 'bg-amber-500', label: t.statusReview, count: counts.review },
                    { id: 'violation', dot: 'bg-rose-600', label: t.statusViolation, count: counts.violation },
                  ] as const
                ).map((item) => {
                  const active = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter((prev) => (prev === item.id ? 'ALL' : item.id))}
                      className={`px-2 py-1 rounded-xl text-[10px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#141619] text-white dark:bg-white dark:text-slate-950 shadow-2xs'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/90 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${item.dot} shrink-0`} />
                      <span>{item.label}</span>
                      <span className="font-mono tabular-nums opacity-75">{item.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* FLOATING RIGHT SLOT / ENTITY INSPECTOR CARD — CLEARS BOTTOM LEGEND BAR */}
            <AnimatePresence>
              {inspectorOpen && (
                <motion.div
                  key="floating-reference-inspector"
                  initial={{ opacity: 0, x: isRtl ? -18 : 18, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: isRtl ? -18 : 18, scale: 0.97 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute top-3 end-14 z-30 w-[min(308px,calc(100%-68px))] max-h-[calc(100%-74px)] flex flex-col p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-400/70 via-white/95 to-teal-400/65 dark:from-sky-500/50 dark:via-slate-700 dark:to-emerald-500/45 shadow-[0_20px_50px_rgba(15,23,42,0.28)]"
                >
                  <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl backdrop-saturate-150 rounded-[24px] p-3.5 flex flex-col flex-1 min-h-0 overflow-hidden">
                  {selectedZoneEntity ? (
                    (() => {
                      const zSpaces = state.spaces.filter(
                        (s) => s.zoneId === selectedZoneEntity.id && s.type !== 'Restricted'
                      );
                      const freeCount = zSpaces.filter((s) => s.status === 'free').length;
                      const paidCount = zSpaces.filter((s) => s.status === 'occupied').length;
                      const graceCount = zSpaces.filter((s) => s.status === 'awaiting_review').length;
                      const violationCount = zSpaces.filter((s) => s.status === 'violation').length;
                      const totalBays = Math.max(1, zSpaces.length);
                      const occupiedPct = Math.round(((totalBays - freeCount) / totalBays) * 100);
                      const zoneCam = state.cameras.find((c) => c.zoneId === selectedZoneEntity.id);

                      return (
                        <div className="flex flex-col flex-1 min-h-0 gap-2.5">
                          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-lg bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white font-mono text-xs font-black">
                                  {selectedZoneEntity.code}
                                </span>
                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                  {selectedZoneEntity.category}
                                </span>
                              </div>
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate mt-1">
                                {selectedZoneEntity.name}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setInspectorOpen(false)}
                              title={isAr ? 'إغلاق' : 'Close'}
                              className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Live Occupancy & Exception Breakdown */}
                          <div className="space-y-1.5 shrink-0">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-600 dark:text-slate-300">
                                {pickLang(lang, {
                                  en: 'Zone Occupancy',
                                  ar: 'إشغال المنطقة',
                                  ur: 'زون قبضہ',
                                  ru: 'Загрузка зоны',
                                })}
                              </span>
                              <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                                {occupiedPct}% · {zSpaces.length - freeCount}/{zSpaces.length}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden flex">
                              <div className="bg-emerald-500 transition-all" style={{ width: `${(freeCount / totalBays) * 100}%` }} />
                              <div className="bg-sky-500 transition-all" style={{ width: `${(paidCount / totalBays) * 100}%` }} />
                              <div className="bg-amber-500 transition-all" style={{ width: `${(graceCount / totalBays) * 100}%` }} />
                              <div className="bg-rose-600 transition-all" style={{ width: `${(violationCount / totalBays) * 100}%` }} />
                            </div>
                            <div className="grid grid-cols-4 gap-1 pt-0.5 text-center">
                              <div className="rounded-lg bg-emerald-500/10 py-1 px-1">
                                <div className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400">
                                  {pickLang(lang, { en: 'Free', ar: 'شاغر', ur: 'خالی', ru: 'Своб' })}
                                </div>
                                <div className="text-xs font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                                  {freeCount}
                                </div>
                              </div>
                              <div className="rounded-lg bg-sky-500/10 py-1 px-1">
                                <div className="text-[9px] font-bold text-sky-700 dark:text-sky-400">
                                  {pickLang(lang, { en: 'Paid', ar: 'مدفوع', ur: 'ادا', ru: 'Опл' })}
                                </div>
                                <div className="text-xs font-extrabold font-mono text-sky-700 dark:text-sky-300">
                                  {paidCount}
                                </div>
                              </div>
                              <div className="rounded-lg bg-amber-500/10 py-1 px-1">
                                <div className="text-[9px] font-bold text-amber-700 dark:text-amber-400">
                                  {pickLang(lang, { en: 'Grace', ar: 'سماح', ur: 'مہلت', ru: 'Льг' })}
                                </div>
                                <div className="text-xs font-extrabold font-mono text-amber-700 dark:text-amber-300">
                                  {graceCount}
                                </div>
                              </div>
                              <div className="rounded-lg bg-rose-500/10 py-1 px-1">
                                <div className="text-[9px] font-bold text-[#E11D48] dark:text-rose-400">
                                  {pickLang(lang, { en: 'Viol.', ar: 'مخالف', ur: 'خلاف', ru: 'Наруш' })}
                                </div>
                                <div className="text-xs font-extrabold font-mono text-[#E11D48] dark:text-rose-300">
                                  {violationCount}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Tariff & Enforcement Rules Strip */}
                          <div className="grid grid-cols-3 gap-1.5 text-center rounded-xl bg-slate-100/80 dark:bg-slate-800/75 p-2 text-[10px] shrink-0">
                            <div>
                              <div className="text-slate-500 dark:text-slate-400 font-semibold">
                                {pickLang(lang, { en: 'Peak', ar: 'الذروة', ur: 'پیک', ru: 'Пик' })}
                              </div>
                              <div className="font-mono font-extrabold text-slate-900 dark:text-white mt-0.5">
                                {selectedZoneEntity.tariffPeakAed} AED/h
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500 dark:text-slate-400 font-semibold">
                                {pickLang(lang, { en: 'Off-Peak', ar: 'العادي', ur: 'آف پیک', ru: 'Баз.' })}
                              </div>
                              <div className="font-mono font-extrabold text-slate-900 dark:text-white mt-0.5">
                                {selectedZoneEntity.tariffOffPeakAed} AED/h
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500 dark:text-slate-400 font-semibold">
                                {pickLang(lang, { en: 'Max Stay', ar: 'أقصى مدة', ur: 'زیادہ وقت', ru: 'Макс.' })}
                              </div>
                              <div className="font-mono font-extrabold text-slate-900 dark:text-white mt-0.5">
                                {selectedZoneEntity.maxDurationHours}h / {selectedZoneEntity.gracePeriodMinutes}m
                              </div>
                            </div>
                          </div>

                          {/* Expandable Extracted GPKG Layers & Site Rules Breakdown */}
                          {selectedZoneEntity.gpkgLayers && selectedZoneEntity.gpkgLayers.length > 0 && (
                            <div className="rounded-xl bg-slate-50/95 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 shrink-0 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => setGpkgLayersExpanded((v) => !v)}
                                aria-expanded={gpkgLayersExpanded}
                                className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                  <Layers className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400 shrink-0" />
                                  <span className="truncate">
                                    {pickLang(lang, {
                                      en: `GPKG Layers & Rules (${selectedZoneEntity.gpkgLayers.length})`,
                                      ar: `طبقات وقواعد الملف الجغرافي (${selectedZoneEntity.gpkgLayers.length})`,
                                    })}
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 shrink-0">
                                  <span className="font-mono text-[#0054A6] dark:text-sky-400">
                                    {selectedZoneEntity.gpkgLayers.reduce((sum, l) => sum + (l.featureCount || l.features.length), 0)}{' '}
                                    {pickLang(lang, { en: 'feat.', ar: 'عنصر' })}
                                  </span>
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                                      gpkgLayersExpanded ? 'rotate-180' : ''
                                    }`}
                                  />
                                </span>
                              </button>
                              {gpkgLayersExpanded && (
                                <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1 max-h-[140px] overflow-y-auto">
                                  {selectedZoneEntity.gpkgLayers.map((gl) => {
                                    const tbl = gl.tableName.toLowerCase();
                                    const isRestricted = /restrict|no_park|forbid|hydrant|fire/i.test(tbl);
                                    const isWalk = /walk|pedest|cross/i.test(tbl);
                                    const isDock = /dock|station|robot/i.test(tbl);
                                    const isSubZone = /parking_zone|subzone/i.test(tbl);
                                    const dotColor = isRestricted
                                      ? '#64748B'
                                      : isWalk
                                        ? '#0D9488'
                                        : isDock || isSubZone
                                          ? '#4F46E5'
                                          : gl.role === 'slots'
                                            ? '#10B981'
                                            : gl.colorHex || '#0284C7';
                                    const detailTags = isRestricted
                                      ? Array.from(
                                          new Set(
                                            gl.features
                                              .map((f) => String(f.props?.reason || f.label || '').replace(/_/g, ' ').trim())
                                              .filter(Boolean)
                                          )
                                        ).join(', ')
                                      : isSubZone
                                        ? gl.features
                                            .map((f) => f.label)
                                            .filter(Boolean)
                                            .slice(0, 6)
                                            .join(', ')
                                        : isDock
                                          ? gl.features
                                              .map((f) => f.label || 'Dock')
                                              .join(', ')
                                          : '';
                                    return (
                                      <div
                                        key={gl.tableName}
                                        className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-700/60 text-[10px]"
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ backgroundColor: dotColor }}
                                          />
                                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                                            {gl.tableName}
                                          </span>
                                          {detailTags && (
                                            <span className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                                              ({detailTags})
                                            </span>
                                          )}
                                        </div>
                                        <span className="font-mono font-extrabold text-slate-700 dark:text-slate-200 shrink-0">
                                          {gl.featureCount || gl.features.length}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Scrollable Interactive Bay Matrix (never clipped below fold) */}
                          <div className="flex-1 min-h-0 flex flex-col">
                            <div className="flex items-center justify-between mb-1.5 shrink-0">
                              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
                                {pickLang(lang, {
                                  en: 'All Zone Bays (click bay to inspect)',
                                  ar: 'مواقف المنطقة (اضغط للفحص)',
                                  ur: 'زون کی تمام بے (معائنے کے لیے کلک کریں)',
                                  ru: 'Все места зоны (нажмите для обзора)',
                                })}
                              </span>
                              <span className="text-[9.5px] font-mono text-slate-500">
                                {zoneCam?.id}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 overflow-y-auto min-h-[72px] max-h-[210px] pe-1">
                              {zSpaces.map((sp) => {
                                const badgeClass =
                                  sp.status === 'violation'
                                    ? 'bg-rose-500/15 border-rose-500/50 text-[#BE123C] dark:text-rose-300 hover:bg-rose-500/25'
                                    : sp.paymentStatus === 'expired'
                                      ? 'bg-orange-500/15 border-orange-500/55 text-orange-700 dark:text-orange-300 hover:bg-orange-500/25'
                                      : sp.status === 'awaiting_review'
                                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                                        : sp.status === 'occupied'
                                          ? 'bg-sky-500/15 border-sky-500/45 text-[#0054A6] dark:text-sky-300 hover:bg-sky-500/25'
                                          : 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25';
                                return (
                                  <button
                                    key={sp.id}
                                    type="button"
                                    onClick={() => setSelectedEntity({ kind: 'space', id: sp.id })}
                                    title={`${sp.code} · ${sp.type}${sp.plate ? ` · ${sp.plate}` : ''}${sp.paymentStatus === 'expired' ? ' · Expired Ticket' : ''}`}
                                    className={`py-1.5 px-1 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center justify-center gap-0.5 ${badgeClass}`}
                                  >
                                    <span>{sp.code}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Action Bar */}
                          {(zoneRmsNotice || (selectedZoneEntity.isCustom && onDeleteZone)) && (
                            <div className="shrink-0 space-y-2 pt-0.5">
                              {zoneRmsNotice && (
                                <div className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-2.5 py-1.5">
                                  {zoneRmsNotice}
                                </div>
                              )}

                              {selectedZoneEntity.isCustom && onDeleteZone && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteZone(selectedZoneEntity.id);
                                    setZoneFilter('ALL');
                                    setInspectorOpen(false);
                                  }}
                                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[11px] font-bold rounded-xl bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-500/30 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{isAr ? 'حذف المنطقة المخصصة' : 'Remove Custom Parking Area'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : selectedSpace ? (
                    <div className="space-y-2.5 overflow-y-auto min-h-0 flex-1 pe-0.5">
                      {/* Sleek Top Identity Row: Slot Badge + Zone Name on Left, Real Vehicle Photo + Close Button on Right */}
                      <div className="flex items-center justify-between gap-2.5 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-2 py-0.5 rounded-lg bg-[#141619] text-white dark:bg-white dark:text-slate-900 font-mono text-xs font-black shrink-0">
                              {selectedSpace.code}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                              {selectedSpace.type}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(() => {
                            // Free & available slots display cleanly without any photo
                            if (selectedSpace.status === 'free' && !selectedSpace.plate) {
                              return null;
                            }
                            const realVehiclePhoto =
                              selectedSpace.photoUrl ||
                              selectedProfile?.photoUrl ||
                              (linkedCase &&
                              selectedSpace.plate &&
                              linkedCase.plate.replace(/\s+/g, '').toUpperCase() ===
                                selectedSpace.plate.replace(/\s+/g, '').toUpperCase()
                                ? linkedCase.initialObservation?.imageUrl
                                : undefined);
                            const hasRealPhoto =
                              typeof realVehiclePhoto === 'string' &&
                              realVehiclePhoto.trim().length > 0 &&
                              !realVehiclePhoto.includes('violation-evidence-');
                            if (!hasRealPhoto) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => setPopupSpaceId(selectedSpace.id)}
                                  title={
                                    selectedSpace.plate
                                      ? `${selectedSpace.plate} · ${isAr ? 'عرض ملف المركبة' : 'Open Vehicle Dossier'}`
                                      : isAr
                                        ? 'تفاصيل الموقف'
                                        : 'Inspect Bay Details'
                                  }
                                  className="w-8 h-8 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-950/50 text-[#0054A6] dark:text-sky-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                </button>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() => setPopupSpaceId(selectedSpace.id)}
                                title={
                                  selectedSpace.plate
                                    ? `${selectedSpace.plate} · ${isAr ? 'عرض ملف المركبة' : 'Open Vehicle Dossier'}`
                                    : selectedSpace.code
                                }
                                className="relative w-16 h-10 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-2xs shrink-0 cursor-pointer group"
                              >
                                <ResilientImage
                                  src={realVehiclePhoto}
                                  alt={selectedSpace.plate || selectedSpace.code}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                />
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => setInspectorOpen(false)}
                            title={isAr ? 'إغلاق' : 'Close'}
                            className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Clean Hairline Key-Value Telemetry Rows (Red Restricted Area Card!) */}
                      {(selectedSpace.type as string) === 'Restricted' ? (
                        <>
                          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5">
                                <ShieldAlert className="w-4 h-4 shrink-0" />
                                <span>{isAr ? 'منطقة محظورة (ممنوع الوقوف)' : 'Restricted Area — No Parking'}</span>
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-rose-200/80 dark:border-rose-800/60">
                              <span className="text-rose-700/80 dark:text-rose-300/80 font-semibold">
                                {isAr ? 'وجود مركبة:' : 'Vehicle Detection:'}
                              </span>
                              {selectedSpace.plate || selectedSpace.status !== 'free' ? (
                                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-extrabold text-[11px]">
                                  {isAr ? 'تم رصد مركبة — مخالفة فورية' : 'Vehicle Detected — Violation'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-extrabold text-[11px]">
                                  {isAr ? 'خالية — لا توجد مركبة' : 'Clear — No Vehicle'}
                                </span>
                              )}
                            </div>
                            {selectedSpace.plate && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-rose-700/80 dark:text-rose-300/80 font-semibold">
                                  {t.recognizedPlate}:
                                </span>
                                <UaeLicensePlate plate={selectedSpace.plate} size="sm" />
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-rose-700/80 dark:text-rose-300/80 font-semibold">
                                {isAr ? 'المراقبة:' : 'Monitoring:'}
                              </span>
                              <span className="font-mono font-bold text-rose-900 dark:text-rose-200">
                                {selectedSpace.sourceId} · {isAr ? 'بدون مهلة سماح' : 'Zero-Grace Zone'}
                              </span>
                            </div>
                          </div>

                          <div className="bg-rose-600 text-white rounded-2xl p-2.5 flex items-center justify-between gap-2 shadow-sm text-xs font-extrabold">
                            <span>{isAr ? '⊘ ممنوع الوقوف — غير مخصص كموقف' : '⊘ NO PARKING · Not a Paid Slot'}</span>
                            <span className="px-2 py-0.5 rounded-lg bg-white/20 text-[10.5px]">
                              {isAr ? 'مخالفة فورية' : 'Zero Grace'}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2 py-0.5">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.recognizedPlate}:
                          </span>
                          {selectedSpace.plate ? (
                            <UaeLicensePlate plate={selectedSpace.plate} size="sm" />
                          ) : (
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {t.statusFree}
                            </span>
                          )}
                        </div>

                        {(() => {
                          const isInActiveGrace =
                            selectedSpace.type !== 'Restricted' &&
                            selectedSpace.status !== 'violation' &&
                            (selectedSpace.paymentStatus === 'grace_period' ||
                              Boolean(
                                linkedCase &&
                                  ['initial_capture', 'system_recheck_5m'].includes(linkedCase.stage) &&
                                  (linkedCase.graceRemainingSec || 0) > 0
                              ));
                          return (
                            <>
                              <div className="flex items-center justify-between gap-2 py-0.5">
                                <span className="text-slate-500 dark:text-slate-400">
                                  {isAr ? 'حالة الموقف:' : 'Status:'}
                                </span>
                                {isInActiveGrace ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                    <span>{isAr ? 'في فترة السماح' : 'In Grace Period'}</span>
                                  </span>
                                ) : (
                                  <SpaceStatusLabel status={selectedSpace.status} lang={lang} />
                                )}
                              </div>

                              {!isInActiveGrace &&
                                (linkedCase || selectedSpace.status === 'violation' || selectedSpace.status === 'awaiting_review') && (
                                  <div className="flex items-center justify-between gap-2 py-0.5">
                                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                      {pickLang(lang, {
                                        en: 'Violation:',
                                        ar: 'نوع المخالفة:',
                                        ur: 'خلاف ورزی:',
                                        ru: 'Нарушение:',
                                      })}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-[#E11D48] dark:text-rose-300 text-[11px] font-extrabold truncate">
                                      {getExactViolationLabel(linkedCase, selectedSpace.type, lang)}
                                    </span>
                                  </div>
                                )}
                            </>
                          );
                        })()}

                        <div className="flex items-center justify-between gap-2 py-0.5">
                          <span className="text-slate-500 dark:text-slate-400">
                            {selectedSpace.status === 'free' && !selectedSpace.plate
                              ? isAr
                                ? 'المستشعر:'
                                : 'Sensor:'
                              : isAr
                                ? 'دقة القراءة:'
                                : 'ANPR Read:'}
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                            {selectedSpace.status === 'free' && !selectedSpace.plate
                              ? `${selectedSpace.sourceId} · ${isAr ? 'مراقبة نشطة' : 'Monitoring'}`
                              : `${(selectedSpace.confidence * 100).toFixed(1)}% · ${selectedSpace.sourceId}`}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 py-0.5">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.paymentPermit}:
                          </span>
                          {selectedSpace.status === 'free' && !selectedSpace.plate ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              {isAr ? 'لا توجد جلسة نشطة' : 'No Active Session'}
                            </span>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold capitalize ${
                                selectedSpace.paymentStatus === 'unpaid' || selectedSpace.paymentStatus === 'expired'
                                  ? 'bg-rose-500/15 text-[#E11D48] dark:text-rose-300'
                                  : selectedSpace.paymentStatus === 'grace_period'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {selectedSpace.paymentStatus === 'expired'
                                ? isAr
                                  ? 'تذكرة منتهية'
                                  : 'Expired Ticket'
                                : selectedSpace.paymentStatus.replace('_', ' ')}
                            </span>
                          )}
                        </div>

                        {selectedProfile && selectedSpace.plate && (
                          <div className="flex items-center justify-between gap-2 py-0.5">
                            <span className="text-slate-500 dark:text-slate-400 shrink-0">
                              {isAr ? 'المالك:' : 'Owner:'}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {isAr ? selectedProfile.ownerNameAr : selectedProfile.ownerNameEn}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Signature Obsidian Dark Action Strip — Single-Line Tariff & Semantic Case Action Button */}
                      <div className="bg-[#141619] text-white rounded-2xl p-2 flex items-center justify-between gap-2 shadow-sm">
                        <span className="font-mono text-xs font-extrabold ps-1.5 whitespace-nowrap">
                          {selectedZone?.tariffPeakAed || 6} AED/{isAr ? 'ساعة' : 'hr'}
                        </span>
                        {selectedSpace.status === 'free' && !selectedSpace.plate ? (
                          <span className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap bg-emerald-500/20 text-emerald-300 border border-emerald-400/25">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{isAr ? 'موقف شاغر ومتاح' : 'Available Bay'}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPopupSpaceId(selectedSpace.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
                              selectedSpace.status === 'violation' || linkedCase?.stage === 'confirmed'
                                ? 'bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#9F1239] hover:from-[#F43F5E] hover:to-[#E11D48] text-white shadow-sm shadow-rose-500/30'
                                : linkedCase?.stage === 'deferred'
                                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white shadow-sm shadow-indigo-500/25'
                                  : selectedSpace.status === 'awaiting_review' || Boolean(linkedCase)
                                    ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white shadow-sm shadow-amber-500/25'
                                    : 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-sm shadow-sky-500/25'
                            }`}
                          >
                            <FileSearch className="w-3.5 h-3.5 shrink-0" />
                            <span>{isAr ? 'ملف المركبة الكامل' : 'Car Profile'}</span>
                          </button>
                        )}
                      </div>
                        </>
                      )}

                      {/* Compact Single-Row Secondary Actions */}
                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        {(() => {
                          const linkedIsZeroGrace =
                            linkedCase &&
                            (linkedCase.violationType === 'Restricted zone' ||
                              linkedCase.violationType === 'POD misuse' ||
                              linkedCase.violationType === 'Double parking' ||
                              linkedCase.violationType === 'EV non-charging');
                          const isBayGraceActive =
                            selectedSpace.type !== 'Restricted' &&
                            !linkedIsZeroGrace &&
                            (selectedSpace.paymentStatus === 'grace_period' ||
                              (linkedCase &&
                                ['initial_capture', 'system_recheck_5m'].includes(linkedCase.stage) &&
                                (linkedCase.graceRemainingSec || 0) > 0));
                          if (isBayGraceActive) {
                            return (
                              <span
                                title={
                                  isAr
                                    ? 'المركبة في فترة السماح — لا يلزم أي إجراء حتى انتهاء المهلة'
                                    : 'Vehicle is in active grace period — no dispatch action needed until timer expires'
                                }
                                className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[11px] font-bold rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-800/70 whitespace-nowrap"
                              >
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>{isAr ? 'مهلة · انتظار' : 'Grace · Waiting'}</span>
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setDispatchFeedback(null);
                                setDispatchTab('inspectors');
                                setDispatchSpaceTarget(selectedSpace);
                              }}
                              disabled={busyAction !== null}
                              className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[11px] font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:from-[#004488] hover:to-sky-500 text-white shadow-xs shadow-[#0054A6]/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {isAr ? 'إرسال وحدة' : 'Dispatch Unit'}
                              </span>
                            </button>
                          );
                        })()}

                        {linkedCase &&
                        selectedSpace.paymentStatus !== 'permit' &&
                        selectedSpace.paymentStatus !== 'paid' &&
                        linkedCase.stage !== 'rejected' ? (() => {
                          const linkedIsZeroGrace =
                            linkedCase.violationType === 'Restricted zone' ||
                            linkedCase.violationType === 'POD misuse' ||
                            linkedCase.violationType === 'Double parking' ||
                            linkedCase.violationType === 'EV non-charging';
                          const isCaseGrace =
                            selectedSpace.type !== 'Restricted' &&
                            !linkedIsZeroGrace &&
                            (selectedSpace.paymentStatus === 'grace_period' ||
                              (['initial_capture', 'system_recheck_5m'].includes(linkedCase.stage) &&
                                (linkedCase.graceRemainingSec || 0) > 0));
                          return (
                            <button
                              type="button"
                              onClick={() => onOpenCase(linkedCase.id)}
                              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[11px] font-bold rounded-xl text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                                selectedSpace.status === 'violation' || linkedCase.stage === 'confirmed'
                                  ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] hover:from-[#F43F5E] hover:to-[#E11D48] shadow-rose-500/25'
                                  : linkedCase.stage === 'deferred'
                                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 shadow-indigo-500/25'
                                    : 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-amber-500/25'
                              }`}
                            >
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {isCaseGrace
                                  ? isAr
                                    ? 'عرض الحالة (مهلة)'
                                    : 'View Case (Grace)'
                                  : isAr
                                    ? 'مراجعة المخالفة'
                                    : 'Review Case'}
                              </span>
                            </button>
                          );
                        })() : (
                          <button
                            type="button"
                            onClick={() => handleSimulateBayAnpr(selectedSpace)}
                            disabled={busyAction !== null}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[11px] font-bold rounded-xl bg-gradient-to-r from-slate-700 to-slate-900 hover:from-slate-600 hover:to-slate-800 text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <ScanLine className="w-3.5 h-3.5 shrink-0" />
                            <span>{isAr ? 'تحديث القراءة' : 'Rescan ANPR'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : selectedRobot ? (
                    <div className="space-y-2.5 overflow-y-auto min-h-0 flex-1 pe-0.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                            <PatrolRobotSvgIcon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] text-slate-500 font-mono truncate">
                              RMS · {selectedRobot.model}
                            </div>
                            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {selectedRobot.id}
                            </h3>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <ConnectionStatusLabel status={selectedRobot.status} lang={lang} />
                          <button
                            type="button"
                            onClick={() => setInspectorOpen(false)}
                            className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <ResilientImage
                        src={resolveMediaUrl(selectedRobot.feedImage, ROBOT_PHOTO)}
                        alt={selectedRobot.id}
                        className="w-full h-28 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
                      />
                      <div className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">{t.dualBattery}:</span>
                          <span className="font-mono font-bold">
                            {selectedRobot.battery1}% · {selectedRobot.battery2}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">{t.lidarGps}:</span>
                          <span className="font-mono font-bold">{selectedRobot.gpsFix}</span>
                        </div>
                      </div>
                      <div className="bg-[#141619] text-white rounded-2xl p-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold ps-1.5">
                          {selectedRobot.zoneId}
                        </span>
                        <button
                          onClick={() =>
                            onDispatchRobot({
                              robotId: selectedRobot.id,
                              taskType: 'patrol',
                              targetZoneId: selectedRobot.zoneId,
                            })
                          }
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        >
                          {t.patrolZoneBtn}
                        </button>
                      </div>
                    </div>
                  ) : selectedCamera ? (
                    <div className="space-y-2.5 overflow-y-auto min-h-0 flex-1 pe-0.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          {selectedCamera.kind === 'Vehicle-Mounted' && (
                            <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center shrink-0">
                              <PatrolVehicleSvgIcon className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] text-slate-500 font-mono truncate">
                              VMS · {selectedCamera.kind}
                            </div>
                            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {selectedCamera.id}
                            </h3>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <ConnectionStatusLabel status={selectedCamera.status} lang={lang} />
                          <button
                            type="button"
                            onClick={() => setInspectorOpen(false)}
                            className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <ResilientImage
                        src={resolveMediaUrl(selectedCamera.feedImage, CAM_PHOTO_A)}
                        alt={selectedCamera.id}
                        className="w-full h-28 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
                      />
                      <div className="bg-[#141619] text-white rounded-2xl p-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold ps-1.5">
                          {selectedCamera.fps} FPS
                        </span>
                        <button
                          onClick={() =>
                            onTriggerCameraCapture({
                              cameraId: selectedCamera.id,
                              action: 'capture_frame',
                              spaceId: selectedCamera.coveredSpaces[0],
                            })
                          }
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        >
                          {t.captureAnprBtn}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          </div>
        </div>
      </div>

      {/* SLOT & VEHICLE INTELLIGENCE PROFILE POPUP MODAL (Opens when clicking "Car Profile") */}
      <AnimatePresence>
        {popupSpace && (
          <SlotVehicleProfileModal
            key={popupSpace.id}
            space={popupSpace}
            zone={popupZone}
            linkedCase={popupCase}
            registeredVehicles={state.registeredVehicles}
            allCases={state.cases}
            lang={lang}
            onClose={() => setPopupSpaceId(null)}
            onDispatchRobot={(spaceId) => {
              const target = state.spaces.find((s) => s.id === spaceId || s.code === spaceId);
              if (target) {
                setPopupSpaceId(null);
                setDispatchFeedback(null);
                setDispatchTab('inspectors');
                setDispatchSpaceTarget(target);
              }
            }}
            onSimulateAnpr={(spaceId, plate) => {
              const target = state.spaces.find((s) => s.id === spaceId);
              if (target) handleSimulateBayAnpr(target, plate);
            }}
            onOpenCase={(caseId) => {
              setPopupSpaceId(null);
              onOpenCase(caseId);
            }}
            busyAction={busyAction}
          />
        )}
      </AnimatePresence>

      {/* UNIFIED 4-TAB DISPATCH INSPECTION ORDER POPUP (Inspectors · Robots · Patrols · Drone) */}
      {typeof document !== 'undefined' &&
        dispatchSpaceTarget &&
        (() => {
          const targetSp = dispatchSpaceTarget;
          const targetZone = state.zones.find((z) => z.id === targetSp.zoneId);
          const targetCase = findMatchingCaseForSpace(targetSp);
          const areaId = targetZone?.areaId;
          const areaName = targetZone?.areaName || targetZone?.name || targetSp.zoneId;

          const allInspectors = state.fieldInspectors || [];
          const areaMatchedInspectors = allInspectors.filter(
            (ins) =>
              ins.isLoggedIn ||
              ins.zoneId === targetSp.zoneId ||
              (areaId && ins.areaId === areaId)
          );
          const inspectorPool = areaMatchedInspectors.length > 0 ? areaMatchedInspectors : allInspectors;
          const areaInspectors = [...inspectorPool]
            .sort((a, b) => {
              const aLogged = a.isLoggedIn ? 1 : 0;
              const bLogged = b.isLoggedIn ? 1 : 0;
              if (aLogged !== bLogged) return bLogged - aLogged;
              const aZone = a.zoneId === targetSp.zoneId ? 1 : 0;
              const bZone = b.zoneId === targetSp.zoneId ? 1 : 0;
              if (aZone !== bZone) return bZone - aZone;
              const aAvail = a.status === 'available' ? 1 : 0;
              const bAvail = b.status === 'available' ? 1 : 0;
              return bAvail - aAvail;
            })
            .slice(0, 2);

          const areaRobots = [
            ...(state.robots.filter((r) => r.zoneId === targetSp.zoneId) || []),
            ...(state.robots.filter((r) => r.zoneId !== targetSp.zoneId) || []),
          ].slice(0, 1);

          const patrolCode = `PATROL-${targetZone?.code || targetSp.zoneId}`;
          const areaPatrols = [
            {
              id: patrolCode,
              name: isAr
                ? `دورية المسح الذكي · ${targetZone?.code || targetSp.zoneId}`
                : `Mobile ANPR Patrol · ${targetZone?.code || targetSp.zoneId}`,
              vehicle: 'SAAED Smart Patrol SUV · 360° ANPR',
              zoneId: targetSp.zoneId,
            },
          ];

          const render3DIcon = (kind: 'inspectors' | 'robots' | 'patrols' | 'drone', size = 40) => {
            const srcMap: Record<'inspectors' | 'robots' | 'patrols' | 'drone', { src: string; alt: string }> = {
              inspectors: { src: '/assets/icons/dispatch-inspector-3d.png?v=1', alt: 'Field Inspector' },
              robots: { src: '/assets/icons/dispatch-robot-3d.png?v=2', alt: 'Patrol Robot' },
              patrols: { src: '/assets/icons/dispatch-patrol-3d.png?v=3', alt: 'Smart ANPR Patrol' },
              drone: { src: '/assets/icons/dispatch-drone-3d.png?v=1', alt: 'Inspection Drone' },
            };
            const item = srcMap[kind];
            return (
              <div
                style={{ width: size, height: size }}
                className={`rounded-2xl bg-white border border-slate-200/80 dark:border-slate-700/80 shadow-xs overflow-hidden flex items-center justify-center shrink-0 ${
                  kind === 'drone' ? 'grayscale opacity-75' : ''
                }`}
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  className="w-full h-full object-contain p-0.5 select-none pointer-events-none"
                  loading="eager"
                />
              </div>
            );
          };

          const handleDispatchInspectorToSlot = async (inspectorId: string) => {
            setDispatchBusyId(inspectorId);
            setDispatchFeedback(null);
            try {
              const tpl =
                ADMIN_TASK_TEMPLATES.find((t) => t.key === dispatchTaskType) || ADMIN_TASK_TEMPLATES[0];
              if (targetCase) {
                const res = await authFetch(`/api/hub/cases/${encodeURIComponent(targetCase.id)}/dispatch-inspector`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    inspectorId,
                    taskActionType: tpl.key,
                    taskChecklist: isAr ? tpl.processAr : tpl.processEn,
                    title: `${tpl.titleEn} · ${targetSp.code}`,
                    titleAr: `${tpl.titleAr} · ${targetSp.code}`,
                    note: isAr ? tpl.descAr : tpl.descEn,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
              } else {
                const createRes = await authFetch('/api/hub/incidents', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: `${tpl.titleEn} · ${targetSp.code}${targetSp.plate ? ` (${targetSp.plate})` : ''}`,
                    titleAr: `${tpl.titleAr} · ${targetSp.code}${targetSp.plate ? ` (${targetSp.plate})` : ''}`,
                    type: tpl.incidentType,
                    taskActionType: tpl.key,
                    taskChecklist: isAr ? tpl.processAr : tpl.processEn,
                    severity: tpl.defaultSeverity,
                    zoneId: targetSp.zoneId,
                    spaceId: targetSp.code,
                    plate: targetSp.plate || undefined,
                    lat: targetSp.lat,
                    lng: targetSp.lng,
                    inspectorId,
                    description: tpl.descEn,
                    descriptionAr: tpl.descAr,
                  }),
                });
                const created = await createRes.json().catch(() => ({}));
                if (!createRes.ok || !created.incident?.id) throw new Error(created.error || 'Failed to assign inspector');
              }
              setDispatchSpaceTarget(null);
            } catch (err) {
              setDispatchFeedback(err instanceof Error ? err.message : 'Dispatch failed');
            } finally {
              setDispatchBusyId(null);
            }
          };

          const handleDispatchRobotToSlot = async (robotId: string) => {
            setDispatchBusyId(robotId);
            setDispatchFeedback(null);
            try {
              await onDispatchRobot({
                robotId,
                taskType: dispatchRobotTaskType,
                targetZoneId: targetSp.zoneId,
                targetSpaceId: dispatchRobotTaskType === 'return_dock' ? undefined : targetSp.id,
              });
              setDispatchSpaceTarget(null);
            } catch (err) {
              setDispatchFeedback(err instanceof Error ? err.message : 'Robot dispatch failed');
            } finally {
              setDispatchBusyId(null);
            }
          };

          const handleDispatchPatrolToSlot = async (pId: string) => {
            setDispatchBusyId(pId);
            setDispatchFeedback(null);
            try {
              const pTpl =
                PATROL_TASK_TEMPLATES.find((t) => t.key === dispatchPatrolTaskType) || PATROL_TASK_TEMPLATES[0];
              if (targetCase) {
                const res = await authFetch(`/api/hub/cases/${encodeURIComponent(targetCase.id)}/dispatch-patrol`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    patrolId: pId,
                    note: `${pTpl.titleEn} · ${targetSp.code}`,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
              } else {
                const res = await authFetch('/api/hub/incidents', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: `${pId} · ${pTpl.titleEn} (${targetSp.code})`,
                    titleAr: `${pId} · ${pTpl.titleAr} (${targetSp.code})`,
                    type: pTpl.incidentType,
                    taskActionType: dispatchPatrolTaskType === 'patrol_sweep' ? 'site_patrol' : dispatchPatrolTaskType,
                    taskChecklist: isAr ? pTpl.processAr : pTpl.processEn,
                    severity: 'medium',
                    zoneId: targetSp.zoneId,
                    spaceId: targetSp.code,
                    plate: targetSp.plate || undefined,
                    lat: targetSp.lat,
                    lng: targetSp.lng,
                    description: pTpl.descEn,
                    descriptionAr: pTpl.descAr,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
              }
              setDispatchSpaceTarget(null);
            } catch (err) {
              setDispatchFeedback(err instanceof Error ? err.message : 'Patrol dispatch failed');
            } finally {
              setDispatchBusyId(null);
            }
          };

          const tabDefs: Array<{
            id: 'inspectors' | 'robots' | 'patrols' | 'drone';
            label: string;
            count: number;
            maxCap: number;
            disabled?: boolean;
          }> = [
            { id: 'inspectors', label: isAr ? 'المفتشون' : 'Inspectors', count: areaInspectors.length, maxCap: 2 },
            { id: 'robots', label: isAr ? 'الروبوتات' : 'Robots', count: areaRobots.length, maxCap: 1 },
            { id: 'patrols', label: isAr ? 'الدوريات' : 'Patrols', count: areaPatrols.length, maxCap: 1 },
            { id: 'drone', label: isAr ? 'الدرون' : 'Drone', count: 0, maxCap: 1, disabled: true },
          ];

          return createPortal(
            <div
              className="fixed inset-0 z-[1320] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => !dispatchBusyId && setDispatchSpaceTarget(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-white dark:from-slate-900 dark:to-[#0F172A]">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                      <span>{isAr ? 'توجيه أمر تفتيش للموقف' : 'Dispatch Inspection Order'}</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300 font-mono text-[10.5px] font-extrabold">
                        {targetSp.code}
                      </span>
                      {targetSp.plate && (
                        <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                          {targetSp.plate}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {areaName} · {targetSp.zoneId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => !dispatchBusyId && setDispatchSpaceTarget(null)}
                    className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 4-Tab Bar: Inspectors · Robots · Patrols · Drone (Inactive) */}
                <div className="px-4 pt-3 pb-2 grid grid-cols-4 gap-2">
                  {tabDefs.map((tb) => {
                    const active = !tb.disabled && dispatchTab === tb.id;
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        disabled={tb.disabled}
                        onClick={() => {
                          if (!tb.disabled && tb.id !== 'drone') setDispatchTab(tb.id);
                        }}
                        className={`relative p-2.5 rounded-2xl border flex flex-col items-center gap-1.5 transition-all ${
                          tb.disabled
                            ? 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-65 cursor-not-allowed'
                            : active
                              ? 'border-[#0054A6] bg-[#0054A6]/8 dark:bg-sky-950/40 shadow-xs cursor-pointer'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer'
                        }`}
                      >
                        {render3DIcon(tb.id, 38)}
                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-white leading-tight">
                          {tb.label}
                        </div>
                        <span className="text-[9.5px] font-mono font-bold text-slate-500 dark:text-slate-400">
                          {tb.disabled ? (isAr ? 'قريباً' : 'Inactive') : `${tb.count}/${tb.maxCap}`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {dispatchFeedback && (
                  <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {dispatchFeedback}
                  </div>
                )}

                <div className="px-4 pb-5 pt-1 min-h-[180px] space-y-2.5">
                  {dispatchTab === 'inspectors' && (() => {
                    const activeTpl =
                      ADMIN_TASK_TEMPLATES.find((t) => t.key === dispatchTaskType) || ADMIN_TASK_TEMPLATES[0];
                    return (
                      <div className="p-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/70 space-y-1.5">
                        <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-[#0054A6] dark:text-sky-300">
                          {isAr ? 'اختر المهمة المطلوبة للمفتش' : 'Select Task to Assign to Inspector'}
                        </label>
                        <select
                          value={dispatchTaskType}
                          onChange={(e) => setDispatchTaskType(e.target.value as AdminTaskActionType)}
                          className="w-full h-9 px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                        >
                          {ADMIN_TASK_TEMPLATES.map((tpl) => (
                            <option key={tpl.key} value={tpl.key}>
                              {isAr ? tpl.titleAr : tpl.titleEn}
                            </option>
                          ))}
                        </select>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {(isAr ? activeTpl.processAr : activeTpl.processEn).map((st, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-sky-200/70 dark:border-sky-800/60 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-[#0054A6] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span>{st}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  {dispatchTab === 'inspectors' &&
                    areaInspectors.map((ins) => (
                      <div
                        key={ins.id}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                          ins.isLoggedIn
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25'
                            : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {render3DIcon('inspectors', 36)}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {isAr ? ins.nameAr || ins.name : ins.name}
                              </span>
                              {ins.isLoggedIn && (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-extrabold">
                                  {isAr ? 'متصل الآن' : 'Logged In'}
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {ins.id} · {ins.email}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(dispatchBusyId)}
                          onClick={() => void handleDispatchInspectorToSlot(ins.id)}
                          className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-110 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {dispatchBusyId === ins.id ? '...' : isAr ? 'إرسال مهمة' : 'Assign Task'}
                        </button>
                      </div>
                    ))}

                  {dispatchTab === 'robots' && (() => {
                    const activeRTpl =
                      ROBOT_TASK_TEMPLATES.find((t) => t.key === dispatchRobotTaskType) || ROBOT_TASK_TEMPLATES[0];
                    return (
                      <div className="p-2.5 rounded-xl bg-teal-50/80 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 space-y-1.5">
                        <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                          {isAr ? 'اختر مهمة الروبوت' : 'Select Autonomous Robot Mission'}
                        </label>
                        <select
                          value={dispatchRobotTaskType}
                          onChange={(e) => setDispatchRobotTaskType(e.target.value as RobotTaskActionType)}
                          className="w-full h-9 px-2.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none"
                        >
                          {ROBOT_TASK_TEMPLATES.map((tpl) => (
                            <option key={tpl.key} value={tpl.key}>
                              {isAr ? tpl.titleAr : tpl.titleEn}
                            </option>
                          ))}
                        </select>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {(isAr ? activeRTpl.processAr : activeRTpl.processEn).map((st, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-teal-200/70 dark:border-teal-800/60 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-teal-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span>{st}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  {dispatchTab === 'robots' &&
                    areaRobots.map((rob) => (
                      <div
                        key={rob.id}
                        className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {render3DIcon('robots', 36)}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {rob.id} · {rob.model}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              Battery {rob.battery1}% · {rob.zoneId}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(dispatchBusyId)}
                          onClick={() => void handleDispatchRobotToSlot(rob.id)}
                          className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {dispatchBusyId === rob.id ? '...' : isAr ? 'توجيه الروبوت' : 'Dispatch Robot'}
                        </button>
                      </div>
                    ))}

                  {dispatchTab === 'patrols' && (() => {
                    const activePTpl =
                      PATROL_TASK_TEMPLATES.find((t) => t.key === dispatchPatrolTaskType) || PATROL_TASK_TEMPLATES[0];
                    return (
                      <div className="p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/70 space-y-1.5">
                        <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                          {isAr ? 'اختر مهمة الدورية المتنقلة' : 'Select Mobile Patrol Mission'}
                        </label>
                        <select
                          value={dispatchPatrolTaskType}
                          onChange={(e) => setDispatchPatrolTaskType(e.target.value as PatrolTaskActionType)}
                          className="w-full h-9 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none"
                        >
                          {PATROL_TASK_TEMPLATES.map((tpl) => (
                            <option key={tpl.key} value={tpl.key}>
                              {isAr ? tpl.titleAr : tpl.titleEn}
                            </option>
                          ))}
                        </select>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {(isAr ? activePTpl.processAr : activePTpl.processEn).map((st, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-800/60 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span>{st}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  {dispatchTab === 'patrols' &&
                    areaPatrols.map((pt) => (
                      <div
                        key={pt.id}
                        className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {render3DIcon('patrols', 36)}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {pt.name}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {pt.vehicle}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(dispatchBusyId)}
                          onClick={() => void handleDispatchPatrolToSlot(pt.id)}
                          className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-110 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {dispatchBusyId === pt.id ? '...' : isAr ? 'توجيه الدورية' : 'Dispatch Patrol'}
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Clickable Map Asset Task Assignment Modal (Robot / Inspector / Patrol clicked directly on Map) */}
      <AdminTaskAssignModal
        open={Boolean(mapAssetModalTarget)}
        onClose={() => setMapAssetModalTarget(null)}
        state={state}
        initialAsset={mapAssetModalTarget}
        lang={lang}
      />
    </div>
  );
}
