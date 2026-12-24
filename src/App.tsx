import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  Brain,
  Camera,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Globe,
  Layers,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radio,
  Receipt,
  Search,
  ShieldAlert,
  Building2,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Smartphone,
  Sparkles,
  Sun,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import type { ParkingHubState, ParkingSystemConfig, PaymentPermitRecord } from './types/parkingHub';
import { DigitalTwinView } from './components/DigitalTwinView';
import { TasksStatusDashboardView } from './components/TasksStatusDashboardView';
import { InspectionCasesView } from './components/InspectionCasesView';
import { RobotsRmsView } from './components/RobotsRmsView';
import { CamerasAnprView } from './components/CamerasAnprView';
import { IntegrationHubView } from './components/IntegrationHubView';
import { AnalyticsScenariosView } from './components/AnalyticsScenariosView';
import { SmartOpsIntelligenceView } from './components/SmartOpsIntelligenceView';
import { EnterprisePlatformView } from './components/EnterprisePlatformView';
import { OperationsSuiteView } from './components/OperationsSuiteView';
import { CoverageControlCenterView } from './components/CoverageControlCenterView';
import { ConfiguratorView } from './components/ConfiguratorView';
import { PermitsBillingView } from './components/PermitsBillingView';
import { AnprWorkbenchView } from './components/AnprWorkbenchView';
import { EntityGisAreasView } from './components/EntityGisAreasView';
import { OpsWalkieTalkieModal } from './components/WalkieTalkieComms';
import { FieldInspectorApp } from './components/FieldInspectorApp';
import { DriverApp } from './driver/DriverApp';
import { ParkingAreaBuilderModal, type CreateZonePayload } from './components/ParkingAreaBuilderModal';
import { AdminTaskAssignModal } from './components/AdminTaskAssignModal';
import { TowingDispatchModal } from './components/TowingDispatchModal';
import { TowingManagerPortal } from './components/TowingManagerPortal';
import { AssetsLifecycleModal } from './components/AssetsLifecycleModal';
import { TowingRequestsDashboardView } from './components/TowingRequestsDashboardView';
import { AssetsManagementDashboardView } from './components/AssetsManagementDashboardView';
import { Icon3DAssignTask } from './components/Rich3DIcons';
import { Plate360LookupDrawer } from './components/Plate360LookupDrawer';
import { LoginScreen, type AuthenticatedOperator } from './components/LoginScreen';
import { NavMeaningIcon, SaaedLogo, SubsystemEmblem } from './components/BrandLogos';
import { ResilientImage } from './components/StatusText';
import { LanguageDropdown } from './components/LanguageDropdown';
import { ParkingAreaDropdown } from './components/ParkingAreaDropdown';
import { PortalNotificationsBell, type ClientPortalNotification } from './components/PortalNotificationsBell';
import { TRANSLATIONS, isRtlLanguage, pickLang, type Language } from './i18n/translations';
import { heroParkingBanner, operatorAvatar } from './assets/media';
import { authFetch, clearAuthSession, getAuthToken, getAuthUserSession, setAuthSession } from './utils/authClient';

type NavTab =
  | 'digital_twin'
  | 'inspection'
  | 'tasks_status'
  | 'robots'
  | 'cameras_anpr'
  | 'gis_areas'
  | 'anpr_workbench'
  | 'permits_billing'
  | 'towing_requests'
  | 'assets_management'
  | 'smart_ops'
  | 'enterprise_platform'
  | 'operations_suite'
  | 'coverage_control'
  | 'analytics'
  | 'configurator';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [operator, setOperator] = useState<AuthenticatedOperator | null>(() => getAuthUserSession());
  const [activeTab, setActiveTab] = useState<NavTab>('digital_twin');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [hubState, setHubState] = useState<ParkingHubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [analyticsSubTab, setAnalyticsSubTab] = useState<'kpi' | 'smart_ops'>('kpi');
  const [gisAnprSubTab, setGisAnprSubTab] = useState<'gis' | 'anpr'>('gis');
  const [coverageOpsSubTab, setCoverageOpsSubTab] = useState<'coverage' | 'suite'>('coverage');
  const [permitsSubTab, setPermitsSubTab] = useState<'permits' | 'reserved'>('permits');
  const [darkMode, setDarkMode] = useState(false);
  const [areaBuilderOpen, setAreaBuilderOpen] = useState(false);
  const [taskAssignOpen, setTaskAssignOpen] = useState(false);
  const [towingQueueOpen, setTowingQueueOpen] = useState(false);
  const [assetsModalOpen, setAssetsModalOpen] = useState(false);
  const [plate360Open, setPlate360Open] = useState(false);
  const [walkieTalkieOpen, setWalkieTalkieOpen] = useState(false);
  const [focusedZoneId, setFocusedZoneId] = useState<string | null>(null);
  const [focusedSpaceId, setFocusedSpaceId] = useState<string | null>(null);
  const [focusedCaseId, setFocusedCaseId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((tone: 'ok' | 'err', text: string) => {
    setToast({ tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPlate360Open((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (plate360Open) setPlate360Open(false);
        else if (walkieTalkieOpen) setWalkieTalkieOpen(false);
        else if (areaBuilderOpen) setAreaBuilderOpen(false);
        else if (sidebarOpen) setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [areaBuilderOpen, plate360Open, sidebarOpen, walkieTalkieOpen]);

  const t = TRANSLATIONS[lang];
  const isRtl = isRtlLanguage(lang);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    let active = true;
    authFetch('/api/auth/me')
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          clearAuthSession();
          setOperator(null);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            setAuthSession(token, data.user);
            setOperator(data.user);
          }
        }
      })
      .catch(() => {
        // keep restored session during temporary offline/network hiccups
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dir = isRtl ? 'rtl' : 'ltr';
    root.lang = lang;
  }, [isRtl, lang]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const handleSelectLanguage = useCallback((nextLang: Language) => {
    setLang(nextLang);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/hub/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ParkingHubState = await res.json();
      setHubState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach ParkHub API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
    const es = new EventSource('/api/hub/stream');
    es.onopen = () => setSseConnected(true);
    es.onmessage = (evt) => {
      try {
        const parsed: ParkingHubState = JSON.parse(evt.data);
        setHubState(parsed);
        setLoading(false);
        setError(null);
      } catch {
        // ignore keepalive parse errors
      }
    };
    es.onerror = () => {
      setSseConnected(false);
    };
    return () => {
      es.close();
    };
  }, [fetchState]);

  useEffect(() => {
    const areas = hubState?.parkingAreas;
    if (!areas || areas.length === 0 || selectedAreaId === 'ALL') return;
    if (!selectedAreaId || !areas.some((a) => a.id === selectedAreaId)) {
      const pilotArea = areas.find(
        (a) => a.id === 'PA-04' || /pilot/i.test(a.name) || /pilot/i.test(a.code)
      );
      setSelectedAreaId((pilotArea || areas[0]).id);
    }
  }, [hubState?.parkingAreas, selectedAreaId]);

  const handleDispatchRobot = async (payload: {
    robotId: string;
    taskType: 'patrol' | 'reinspect' | 'return_dock';
    targetZoneId: string;
    targetSpaceId?: string;
    caseId?: string;
  }) => {
    try {
      const res = await authFetch('/api/hub/dispatch/robot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', data.error || `Robot dispatch failed (HTTP ${res.status})`);
        return;
      }
      showToast(
        'ok',
        pickLang(lang, {
          en: `Robot ${payload.robotId} dispatched (${payload.taskType.replace('_', ' ')})`,
          ar: `تم إرسال الروبوت ${payload.robotId}`,
        })
      );
      await fetchState();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to dispatch robot');
    }
  };

  const handleCameraAction = async (payload: {
    cameraId: string;
    action: 'capture_frame' | 'toggle_anpr' | 'recover';
    spaceId?: string;
    plateOverride?: string;
  }) => {
    try {
      const res = await authFetch('/api/hub/dispatch/camera', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', data.error || `Camera command failed (HTTP ${res.status})`);
        return;
      }
      showToast(
        'ok',
        pickLang(lang, {
          en: `Camera ${payload.cameraId}: ${payload.action.replace('_', ' ')} done`,
          ar: `تم تنفيذ أمر الكاميرا ${payload.cameraId}`,
        })
      );
      await fetchState();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Camera command failed');
    }
  };

  const handleIngestAnpr = async (payload: {
    plate: string;
    confidence: number;
    sourceType: 'Camera' | 'Robot' | 'Mobile Vehicle';
    sourceId: string;
    zoneId: string;
    spaceId: string;
    vehicleType?: string;
    imageUrl?: string;
  }) => {
    try {
      const res = await authFetch('/api/hub/ingest/anpr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('err', data.error || `ANPR read ingest failed (HTTP ${res.status})`);
        return;
      }
      showToast(
        'ok',
        pickLang(lang, {
          en: `Recorded ANPR read for ${payload.plate}`,
          ar: `تم تسجيل قراءة اللوحة ${payload.plate}`,
        })
      );
      await fetchState();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'ANPR ingest failed');
    }
  };

  const handleCaseDecision = async (
    caseId: string,
    payload: {
      decision: 'confirm' | 'reject' | 'defer';
      correctedPlate?: string;
      violationType?: ParkingHubState['cases'][number]['violationType'];
      notes?: string;
    }
  ) => {
    const res = await authFetch(`/api/hub/cases/${caseId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        operatorName: operator?.fullName || 'Amro Ahmed',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Decision failed (HTTP ${res.status})`);
    }
    await fetchState();
  };

  const handleAdvanceGrace = async (caseId: string) => {
    await authFetch(`/api/hub/cases/${caseId}/advance-grace`, {
      method: 'POST',
    });
    await fetchState();
  };

  const handleSaveConfig = async (payload: {
    config: ParkingSystemConfig;
    confirmAndApply: boolean;
    actor: string;
  }) => {
    const res = await authFetch('/api/hub/config/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Configuration rejected (HTTP ${res.status})`);
    }
    if (data.state) setHubState(data.state);
  };

  const handleActivateConfig = async (payload: { configId: string; actor: string }) => {
    const res = await authFetch('/api/hub/config/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Activation rejected (HTTP ${res.status})`);
    }
    if (data.state) setHubState(data.state);
  };

  const handleUpsertPermit = async (payload: {
    plate: string;
    type: PaymentPermitRecord['type'];
    zoneId: string;
    validUntil?: string;
    status: 'active' | 'expired';
    actor: string;
  }) => {
    const res = await authFetch('/api/hub/permits/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.state) setHubState(data.state);
      showToast(
        'ok',
        pickLang(lang, {
          en: `Saved ${payload.type} for ${payload.plate}`,
          ar: `تم حفظ التصريح للمركبة ${payload.plate}`,
        })
      );
    } else {
      showToast('err', data.error || `Unable to save permit (HTTP ${res.status})`);
      await fetchState();
    }
  };

  const handleSettleCase = async (payload: {
    caseId: string;
    mode: 'paid_early' | 'paid_full' | 'waived';
    actor: string;
  }) => {
    const res = await authFetch(`/api/hub/cases/${payload.caseId}/settle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: payload.mode, actor: payload.actor }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.state) setHubState(data.state);
      showToast(
        'ok',
        pickLang(lang, {
          en: `Case ${payload.caseId} updated (${payload.mode.replace('_', ' ')})`,
          ar: `تم تسوية الحالة ${payload.caseId}`,
        })
      );
    } else {
      showToast('err', data.error || `Unable to settle case (HTTP ${res.status})`);
      await fetchState();
    }
  };

  const handleOpenCase = (caseId: string) => {
    setSelectedCaseId(caseId);
    setActiveTab('inspection');
  };

  const handleLocateSpace = (zoneId: string, spaceId: string, caseId?: string) => {
    const zoneAreaId = hubState?.zones.find((z) => z.id === zoneId)?.areaId;
    if (zoneAreaId) {
      setSelectedAreaId(zoneAreaId);
    } else {
      setSelectedAreaId('ALL');
    }
    setFocusedZoneId(zoneId);
    setFocusedSpaceId(spaceId);
    setFocusedCaseId(caseId || null);
    setActiveTab('digital_twin');
  };

  const handleCreateZone = async (
    payload: CreateZonePayload
  ): Promise<{ ok: boolean; zoneId?: string; areaId?: string; error?: string }> => {
    try {
      const res = await authFetch('/api/hub/zones/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || `HTTP ${res.status}` };
      }
      if (data.state) setHubState(data.state);
      return { ok: true, zoneId: data.zone?.id, areaId: data.area?.id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const handleAssignZoneEntity = async (zoneId: string, entityId: string) => {
    const res = await authFetch(`/api/hub/zones/${zoneId}/assign-entity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityId, actor: operator?.fullName || 'Amro Ahmed' }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.state) setHubState(data.state);
      showToast(
        'ok',
        pickLang(lang, { en: `Zone ${zoneId} entity updated`, ar: `تم تحديث جهة المنطقة ${zoneId}` })
      );
    } else {
      showToast('err', data.error || `Failed to assign entity (HTTP ${res.status})`);
      await fetchState();
    }
  };

  const handleDeleteZone = async (zoneId: string) => {
    const res = await authFetch(`/api/hub/zones/${zoneId}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.state) setHubState(data.state);
      if (focusedZoneId === zoneId) setFocusedZoneId(null);
      showToast('ok', pickLang(lang, { en: `Zone ${zoneId} removed`, ar: `تم حذف المنطقة ${zoneId}` }));
    } else {
      showToast('err', data.error || `Unable to delete zone (HTTP ${res.status})`);
      await fetchState();
    }
  };

  const handleSignOut = () => {
    const activeToken = getAuthToken();
    clearAuthSession();
    try {
      window.sessionStorage.removeItem('saaed_inspector_draft_v1');
    } catch {
      // ignore
    }
    setOperator(null);
    setActiveTab('digital_twin');
    if (activeToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      }).catch(() => {});
    }
    try {
      window.history.replaceState(null, '', '/');
    } catch {
      // ignore
    }
  };

  const scopedHubState = useMemo<ParkingHubState | null>(() => {
    if (!hubState) return null;
    const areas = hubState.parkingAreas || [];
    if (!selectedAreaId || selectedAreaId === 'ALL' || areas.length === 0) {
      return hubState;
    }

    const zones = hubState.zones.filter((z) => z.areaId === selectedAreaId);
    const zoneIds = new Set(zones.map((z) => z.id));
    const spaces = hubState.spaces.filter((s) => zoneIds.has(s.zoneId));
    const robots = hubState.robots.filter((r) => zoneIds.has(r.zoneId));
    const cameras = hubState.cameras.filter((c) => zoneIds.has(c.zoneId));
    const anprReads = hubState.anprReads.filter((r) => zoneIds.has(r.zoneId));
    const cases = hubState.cases.filter((c) => zoneIds.has(c.zoneId));
    const paymentsPermits = hubState.paymentsPermits.filter((p) => zoneIds.has(p.zoneId));

    const totalBays = spaces.length;
    const occupiedBays = spaces.filter((s) => s.status !== 'free').length;
    const occupancyRatePct = totalBays > 0 ? Number(((occupiedBays / totalBays) * 100).toFixed(1)) : 0;

    const zoneAnalytics = (hubState.analytics.zoneAnalytics || []).filter((za) =>
      zoneIds.has(za.zoneId)
    );
    const dailyRevenueAed = zoneAnalytics.reduce(
      (acc, za) => acc + za.estimatedDailyRevenueAed,
      0
    );

    const entityAnalytics = (hubState.analytics.entityAnalytics || [])
      .map((ent) => {
        const entZones = zoneAnalytics.filter((za) => za.entityId === ent.entityId);
        if (entZones.length === 0) return null;
        const zBays = entZones.reduce((acc, za) => acc + za.totalBays, 0);
        const zFree = entZones.reduce((acc, za) => acc + za.freeBays, 0);
        const zOccupied = Math.max(0, zBays - zFree);
        const zViolations = entZones.reduce((acc, za) => acc + za.violationBays, 0);
        const zGross = entZones.reduce((acc, za) => acc + za.estimatedDailyRevenueAed, 0);
        const zEntityPayout = entZones.reduce((acc, za) => acc + za.entityShareAed, 0);
        const zOpNet = entZones.reduce((acc, za) => acc + za.operatorShareAed, 0);
        const entZoneIds = new Set(entZones.map((za) => za.zoneId));
        const openCasesCount = cases.filter(
          (c) => entZoneIds.has(c.zoneId) && !['confirmed', 'rejected'].includes(c.stage)
        ).length;
        return {
          ...ent,
          zoneCount: entZones.length,
          totalBays: zBays,
          occupiedBays: zOccupied,
          freeBays: zFree,
          violationBays: zViolations,
          occupancyPct: zBays > 0 ? Number(((zOccupied / zBays) * 100).toFixed(1)) : 0,
          dailyGrossRevenueAed: zGross,
          entityPayoutAed: zEntityPayout,
          operatorNetAed: zOpNet,
          openCasesCount,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const anprTotalReads = anprReads.length;
    const anprRawCorrect = anprReads.filter((r) => r.exactMatchVerified).length;
    const anprExactMatchRate =
      anprTotalReads > 0
        ? Number(((anprRawCorrect / anprTotalReads) * 100).toFixed(2))
        : hubState.analytics.anprExactMatchRate;

    return {
      ...hubState,
      zones,
      spaces,
      robots,
      cameras,
      anprReads,
      cases,
      paymentsPermits,
      analytics: {
        ...hubState.analytics,
        occupancyRatePct,
        dailyRevenueAed,
        anprTotalReads: anprTotalReads > 0 ? anprTotalReads : hubState.analytics.anprTotalReads,
        anprRawCorrect: anprTotalReads > 0 ? anprRawCorrect : hubState.analytics.anprRawCorrect,
        anprExactMatchRate,
        zoneAnalytics,
        entityAnalytics,
      },
    };
  }, [hubState, selectedAreaId]);

  const sidebarStats = useMemo(() => {
    const target = scopedHubState || hubState;
    if (!target) {
      return {
        freeBays: 0,
        occupiedBays: 0,
        activeRobots: 0,
        totalRobots: 0,
        avgBattery: 0,
        onlineCams: 0,
        totalCams: 0,
        anprAccuracy: 96.62,
        openCases: 0,
      };
    }
    const freeBays = target.spaces.filter((s) => s.status === 'free').length;
    const occupiedBays = target.spaces.length - freeBays;
    const activeRobots = target.robots.filter((r) => r.status !== 'offline').length;
    const totalRobots = target.robots.length;
    const avgBattery = totalRobots
      ? Math.round(target.robots.reduce((acc, r) => acc + r.battery1, 0) / totalRobots)
      : 0;
    const onlineCams = target.cameras.filter((c) => c.status === 'online').length;
    const totalCams = target.cameras.length;
    const anprAccuracy = target.analytics.anprExactMatchRate;
    const allCasesSource = hubState?.cases || target.cases;
    const openCases = allCasesSource.filter((c) => !['confirmed', 'rejected'].includes(c.stage)).length;

    return {
      freeBays,
      occupiedBays,
      activeRobots,
      totalRobots,
      avgBattery,
      onlineCams,
      totalCams,
      anprAccuracy,
      openCases,
    };
  }, [scopedHubState, hubState]);

  const navItems: Array<{
    id: NavTab;
    label: string;
    breadcrumb: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'digital_twin',
      label: t.navDigitalTwin,
      breadcrumb: t.navDigitalTwin,
      icon: MapPin,
    },
    {
      id: 'inspection',
      label: t.navInspection,
      breadcrumb: t.navInspection,
      icon: ClipboardCheck,
    },
    {
      id: 'robots',
      label: t.navRobots,
      breadcrumb: t.navRobots,
      icon: Bot,
    },
    {
      id: 'cameras_anpr',
      label: t.navCameras,
      breadcrumb: t.navCameras,
      icon: Camera,
    },
    {
      id: 'gis_areas',
      label: pickLang(lang, { en: 'Entity GIS Areas', ar: 'مناطق GIS الواردة' }),
      breadcrumb: pickLang(lang, {
        en: 'Entity GIS Areas Activation',
        ar: 'تفعيل مناطق GIS الواردة',
      }),
      icon: Layers,
    },
    {
      id: 'anpr_workbench',
      label: pickLang(lang, { en: 'ANPR Test & Teach', ar: 'اختبار وتعليم ANPR' }),
      breadcrumb: pickLang(lang, { en: 'ANPR Test & Teach Workbench', ar: 'اختبار وتعليم محرك ANPR' }),
      icon: Brain,
    },
    {
      id: 'permits_billing',
      label: t.navPermitsBilling,
      breadcrumb: t.navPermitsBilling,
      icon: Receipt,
    },
    {
      id: 'analytics',
      label: t.navAnalytics,
      breadcrumb: t.navAnalytics,
      icon: Activity,
    },
    {
      id: 'configurator',
      label: t.navConfigurator,
      breadcrumb: t.navConfigurator,
      icon: SlidersHorizontal,
    },
  ];

  // Start from the animated SAAED Smart Parking Login Screen
  if (!operator) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="login-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
        >
          <LoginScreen
            lang={lang}
            onChangeLang={handleSelectLanguage}
            onLoginSuccess={(op) => {
              const areas = hubState?.parkingAreas || [];
              const pilotArea = areas.find(
                (a) => a.id === 'PA-04' || /pilot/i.test(a.name) || /pilot/i.test(a.code)
              );
              if (pilotArea) setSelectedAreaId(pilotArea.id);
              if (op.role === 'owner') {
                setActiveTab('analytics');
              } else if (op.role === 'admin' && window.location.pathname.startsWith('/anpr')) {
                setActiveTab('anpr_workbench');
              } else {
                setActiveTab('digital_twin');
              }
              setOperator(op);
            }}
          />
        </motion.div>
      </AnimatePresence>
    );
  }

  // Standalone Field Inspector Mobile App (UC-69..UC-80)
  if (operator.role === 'inspector') {
    return (
      <FieldInspectorApp
        user={operator}
        lang={lang}
        onChangeLang={handleSelectLanguage}
        onSignOut={handleSignOut}
      />
    );
  }

  // Dedicated Towing Manager Command Portal (Strictly scoped to Customer Towing Requests & Fleet Dispatch)
  if (operator.role === 'towing_manager') {
    return (
      <TowingManagerPortal
        user={operator}
        lang={lang}
        onChangeLang={handleSelectLanguage}
        onSignOut={handleSignOut}
      />
    );
  }

  // Driver role guard (UC-03: Driver cannot access Ops/Owner/Robots/Journey/Payments portals)
  if (operator.role === 'driver') {
    const attemptedRestricted = /^\/(ops|owner|robots|journey|payments|anpr)/i.test(
      window.location.pathname
    );
    if (!attemptedRestricted) {
      return (
        <DriverApp
          embeddedSession={{
            user: operator,
            initialLang: lang === 'ar' ? 'ar' : 'en',
            onSignOut: handleSignOut,
          }}
        />
      );
    }
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="min-h-screen bg-[#EEF4FA] dark:bg-[#080C14] flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#0F2942] dark:text-white">
            {pickLang(lang, { en: '403 — Access Denied', ar: '403 — رفض الوصول' })}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {pickLang(lang, {
              en: 'Customer accounts are restricted from Operations, Owner, Robotics, Journey, and Payment Admin consoles (HTTP 403).',
              ar: 'حسابات العملاء غير مصرح لها بدخول غرفة العمليات أو لوحة المالك أو الروبوتات أو المدفوعات (403).',
            })}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <a
              href="/customer"
              className="px-5 py-2.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold"
            >
              {pickLang(lang, { en: 'Open Customer App', ar: 'فتح تطبيق المتعاملين' })}
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              {t.signOut}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Role-based allowed tabs (Admin = all; Owner = executive analytics/GIS/integrations; Ops = operational only)
  const allowedTabSet = new Set<NavTab>(
    operator.role === 'admin'
      ? [
          'digital_twin',
          'inspection',
          'tasks_status',
          'robots',
          'cameras_anpr',
          'gis_areas',
          'anpr_workbench',
          'permits_billing',
          'towing_requests',
          'assets_management',
          'smart_ops',
          'enterprise_platform',
          'operations_suite',
          'coverage_control',
          'analytics',
          'configurator',
        ]
      : operator.role === 'owner'
        ? ['analytics', 'gis_areas']
        : ['digital_twin', 'inspection', 'tasks_status', 'robots', 'cameras_anpr', 'gis_areas', 'towing_requests', 'assets_management', 'smart_ops', 'operations_suite', 'coverage_control', 'analytics']
  );

  const effectiveTab: NavTab = allowedTabSet.has(activeTab)
    ? activeTab
    : operator.role === 'owner'
      ? 'analytics'
      : 'digital_twin';

  const pathForbiddenForOps =
    operator.role === 'ops' && /^\/anpr\/(test|teach)/i.test(window.location.pathname);

  const currentNav = navItems.find((n) => n.id === effectiveTab) || navItems[0];

  return (
    <motion.div
      key="hub-workspace"
      dir={isRtl ? 'rtl' : 'ltr'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="relative h-screen w-screen overflow-hidden flex p-2 sm:p-3.5 gap-3 bg-[#E6EDF7] text-slate-900 dark:bg-[#080C14] dark:text-slate-100"
    >
      {/* Full-Screen Login Hero Smart Parking Photography + Multi-Stop Directional Fading Gradient Backdrop */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src={heroParkingBanner}
          alt=""
          className="w-full h-full object-cover object-center scale-105 opacity-75 dark:opacity-30"
        />
        <div
          className="absolute inset-0 dark:hidden"
          style={{
            background:
              'linear-gradient(115deg, rgba(255,255,255,0.84) 0%, rgba(236,244,252,0.68) 48%, rgba(0,84,166,0.34) 100%)',
          }}
        />
        <div
          className="hidden dark:block absolute inset-0"
          style={{
            background:
              'linear-gradient(115deg, rgba(8,12,20,0.88) 0%, rgba(15,23,42,0.82) 50%, rgba(0,84,166,0.36) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 55% 42%, rgba(255,255,255,0.22) 0%, rgba(15,41,66,0.20) 100%)',
          }}
        />
      </div>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Floating Left Navigation Menu with Deepened Abstract Backdrop */}
      <aside
        className={`fixed inset-y-3 start-3 z-40 w-72 ${
          sidebarCollapsed ? 'lg:w-[88px]' : 'lg:w-72'
        } p-[1.5px] rounded-[29.5px] bg-gradient-to-b from-sky-300/80 via-slate-300/75 to-teal-300/70 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-emerald-500/35 flex flex-col shrink-0 transition-[width,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:static lg:translate-x-0 shadow-[0_24px_60px_rgba(15,41,66,0.16)] ${
          sidebarOpen
            ? 'translate-x-0'
            : isRtl
              ? 'translate-x-[110%] lg:translate-x-0'
              : '-translate-x-[110%] lg:translate-x-0'
        }`}
      >
        <div className="relative flex-1 min-h-0 bg-gradient-to-b from-[#DCE7F4] via-[#C7D8EB] to-[#B9CEE4] dark:from-[#060B15] dark:via-[#091120] dark:to-[#050912] rounded-[28px] flex flex-col overflow-hidden">
          {/* Deepened Abstract Geometric & Mesh Background Layer behind Navigation Tabs */}
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
            <div
              className="absolute -top-16 -start-14 w-60 h-60 rounded-full opacity-80 dark:opacity-30 blur-2xl"
              style={{
                background: 'radial-gradient(circle, rgba(14,116,184,0.28) 0%, rgba(125,211,252,0.16) 55%, transparent 100%)',
              }}
            />
            <div
              className="absolute top-1/2 -end-16 w-56 h-56 rounded-full opacity-75 dark:opacity-25 blur-2xl"
              style={{
                background: 'radial-gradient(circle, rgba(13,148,136,0.24) 0%, rgba(94,234,212,0.12) 58%, transparent 100%)',
              }}
            />
            <div
              className="absolute -bottom-16 -start-10 w-64 h-64 rounded-full opacity-75 dark:opacity-28 blur-2xl"
              style={{
                background: 'radial-gradient(circle, rgba(30,64,124,0.26) 0%, rgba(100,138,194,0.12) 62%, transparent 100%)',
              }}
            />

            <svg
              viewBox="0 0 320 900"
              preserveAspectRatio="xMidYMid slice"
              className="w-full h-full opacity-80 dark:opacity-22"
              fill="none"
            >
              <defs>
                <linearGradient id="sidebarRibbonA" x1="0" y1="0" x2="320" y2="680" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.6" />
                  <stop offset="55%" stopColor="#E0F2FE" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id="sidebarRibbonB" x1="320" y1="180" x2="0" y2="900" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#7DA6CE" stopOpacity="0.46" />
                  <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.18" />
                </linearGradient>
              </defs>

              {/* Soft Architectural Organic Sweeps */}
              <path
                d="M-30 140 C 70 95, 210 190, 350 115 L 350 320 C 215 390, 95 275, -30 350 Z"
                fill="url(#sidebarRibbonA)"
              />
              <path
                d="M-30 560 C 95 495, 225 630, 350 535 L 350 760 C 220 825, 80 715, -30 785 Z"
                fill="url(#sidebarRibbonB)"
              />

              {/* Subtle Abstract Precision Contours */}
              <path
                d="M-20 120 Q 150 55 340 165"
                stroke="#0369A1"
                strokeOpacity="0.28"
                strokeWidth="1.2"
              />
              <path
                d="M-20 148 Q 160 88 340 195"
                stroke="#475569"
                strokeOpacity="0.2"
                strokeWidth="1"
              />
              <circle
                cx="265"
                cy="390"
                r="118"
                stroke="#475569"
                strokeOpacity="0.2"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <circle
                cx="265"
                cy="390"
                r="76"
                stroke="#0284C7"
                strokeOpacity="0.28"
                strokeWidth="1"
              />
              <path
                d="M-15 690 C 95 620, 210 740, 340 650"
                stroke="#0F766E"
                strokeOpacity="0.26"
                strokeWidth="1.2"
              />
              <path
                d="M24 840 L 145 790 L 295 855"
                stroke="#475569"
                strokeOpacity="0.2"
                strokeWidth="1"
              />
            </svg>
            <div
              className="absolute inset-0 dark:hidden"
              style={{
                background:
                  'linear-gradient(180deg, rgba(15,41,66,0.03) 0%, rgba(15,41,66,0.08) 55%, rgba(15,41,66,0.14) 100%)',
              }}
            />
            <div
              className="hidden dark:block absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(2,6,23,0.18) 0%, rgba(2,6,23,0.34) 60%, rgba(2,6,23,0.48) 100%)',
              }}
            />
          </div>

          {/* Official SAAED Brand Header — Centered Logo over Abstract Canvas + Anchored Toggle */}
          <div
            className={`relative z-10 h-14 lg:h-[60px] border-b border-slate-300/65 dark:border-slate-800/80 bg-white/62 dark:bg-slate-900/50 backdrop-blur-xs flex items-center justify-center ${
              sidebarCollapsed ? 'lg:px-2.5' : 'px-4'
            } shrink-0 transition-all duration-300`}
          >
            {(!sidebarCollapsed || sidebarOpen) && (
              <div
                className={`relative flex flex-col items-center justify-center min-w-0 ${
                  sidebarCollapsed ? 'lg:hidden' : ''
                }`}
              >
                <SaaedLogo className="relative z-10 h-9 drop-shadow-[0_4px_7px_rgba(71,85,105,0.16)]" />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-20 h-2 rounded-full bg-gradient-to-r from-transparent via-slate-400/24 to-transparent blur-sm dark:via-slate-500/25"
                />
              </div>
            )}

          <div
            className={`${
              sidebarCollapsed
                ? 'lg:static lg:translate-y-0'
                : 'lg:absolute lg:end-3 lg:top-1/2 lg:-translate-y-1/2'
            } absolute end-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 shrink-0`}
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              title={
                sidebarCollapsed
                  ? isRtl
                    ? 'توسيع القائمة الجانبية'
                    : 'Expand side menu'
                  : isRtl
                    ? 'طي القائمة الجانبية'
                    : 'Collapse side menu'
              }
              aria-label={sidebarCollapsed ? 'Expand side menu' : 'Collapse side menu'}
              className="hidden lg:flex w-8 h-8 rounded-xl bg-white/85 dark:bg-slate-800/90 border border-white/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white hover:text-[#0054A6] dark:hover:text-sky-400 items-center justify-center shadow-2xs transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className={`w-4 h-4 ${isRtl ? '-scale-x-100' : ''}`} />
              ) : (
                <PanelLeftClose className={`w-4 h-4 ${isRtl ? '-scale-x-100' : ''}`} />
              )}
            </motion.button>

            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Menu with Calm Low-Noise Surface Cards (Zero vertical scroll on desktop full-screen) */}
        <div className={`relative z-10 flex-1 min-h-0 ${sidebarCollapsed ? 'p-2' : 'px-2.5 py-2'} space-y-1.5 overflow-y-auto lg:overflow-hidden no-scrollbar transition-all duration-300`}>
          {operator.role !== 'owner' && (
          <div className="space-y-1">
            {allowedTabSet.has('digital_twin') && (
              <SubsystemEmblem
                compact
                collapsed={sidebarCollapsed}
                code="PMS"
                title={t.navDigitalTwin}
                liveStat={`${sidebarStats.freeBays} ${t.freeLabel} · ${sidebarStats.occupiedBays} ${t.occupiedShort}`}
                isActive={activeTab === 'digital_twin'}
                onClick={() => {
                  setActiveTab('digital_twin');
                  setSidebarOpen(false);
                }}
              />
            )}

            {allowedTabSet.has('cameras_anpr') && (
              <SubsystemEmblem
                compact
                collapsed={sidebarCollapsed}
                code="VMS"
                title={t.navCameras}
                liveStat={`${sidebarStats.onlineCams}/${sidebarStats.totalCams} ${t.streamsLabel}`}
                isActive={activeTab === 'cameras_anpr'}
                onClick={() => {
                  setActiveTab('cameras_anpr');
                  setSidebarOpen(false);
                }}
              />
            )}

            {allowedTabSet.has('inspection') && (
              <SubsystemEmblem
                compact
                collapsed={sidebarCollapsed}
                code="ANPR"
                title={t.navInspection}
                liveStat={`${sidebarStats.anprAccuracy.toFixed(2)}% · ${sidebarStats.openCases} ${t.casesLabel}`}
                badgeCount={sidebarStats.openCases}
                isActive={activeTab === 'inspection'}
                onClick={() => {
                  setActiveTab('inspection');
                  setSidebarOpen(false);
                }}
              />
            )}
            {allowedTabSet.has('tasks_status') && !sidebarCollapsed && (activeTab === 'inspection' || activeTab === 'tasks_status') && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('tasks_status');
                  setSidebarOpen(false);
                }}
                className={`w-full ms-3 max-w-[calc(100%-0.75rem)] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                  activeTab === 'tasks_status'
                    ? 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white border-sky-400/50 shadow-md shadow-[#0054A6]/25'
                    : 'bg-white/75 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0054A6]/50 hover:text-[#0054A6]'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeTab === 'tasks_status' ? 'bg-emerald-300' : 'bg-[#0054A6]'}`} />
                  <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{pickLang(lang, { en: 'Tasks Status', ar: 'حالة المهام' })}</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] font-black tabular-nums ${
                    activeTab === 'tasks_status'
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {(hubState?.opsIncidents || []).filter((t) => t.status !== 'closed').length}
                </span>
              </button>
            )}
          </div>
          )}

          <div className="pt-1.5 border-t border-slate-400/25 dark:border-slate-700/75 space-y-1">
            {(
              [
                {
                  id: 'gis_areas' as const,
                  code: 'HUB' as const,
                  badgeCode: 'GIS',
                  label: pickLang(lang, { en: 'GIS, Cameras & ANPR', ar: 'مناطق GIS والكاميرات و ANPR' }),
                  sub: pickLang(lang, {
                    en: `${(hubState?.incomingGisAreas || []).filter((a) => a.status === 'pending_activation').length} pending · Cameras & ONNX Lab`,
                    ar: `${(hubState?.incomingGisAreas || []).filter((a) => a.status === 'pending_activation').length} بانتظار التفعيل · كاميرات ومختبر ANPR`,
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#0E7490] via-[#0891B2] to-[#0284C7] border-cyan-300/40 shadow-[0_8px_22px_rgba(8,145,178,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#0E7490]',
                  icon: Layers,
                },
                {
                  id: 'permits_billing' as const,
                  code: 'BIL' as const,
                  badgeCode: 'BIL',
                  label: t.navPermitsBilling,
                  sub: pickLang(lang, {
                    en: 'Permits, Passes & Refunds',
                    ar: 'التصاريح والمدفوعات والاسترداد',
                    ur: 'پرمٹس، پاسز اور جرمانے',
                    ru: 'Пропуска и оплата штрафов',
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#115E59] via-[#0D9488] to-[#059669] border-teal-300/40 shadow-[0_8px_22px_rgba(13,148,136,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#115E59]',
                  icon: Receipt,
                },
                {
                  id: 'towing_requests' as const,
                  code: 'HUB' as const,
                  badgeCode: 'TOW',
                  label: pickLang(lang, { en: 'Towing Requests', ar: 'طلبات السحب' }),
                  sub: pickLang(lang, {
                    en: '6-Stage Grid · Public & Ops',
                    ar: 'شبكة 6 مراحل · جمهور وعمليات',
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#F59E0B] border-amber-300/40 shadow-[0_8px_22px_rgba(217,119,6,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#B45309]',
                  icon: Truck,
                },
                {
                  id: 'assets_management' as const,
                  code: 'RMS' as const,
                  badgeCode: 'AST',
                  label: pickLang(lang, { en: 'Parking Assets Management', ar: 'إدارة أصول المواقف' }),
                  sub: pickLang(lang, {
                    en: `Robots (${sidebarStats.activeRobots}/${sidebarStats.totalRobots}), Patrols & Drones`,
                    ar: `روبوتات RMS، دوريات، درونز وأصول`,
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#14B8A6] border-teal-300/40 shadow-[0_8px_22px_rgba(13,148,136,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#0F766E]',
                  icon: Wrench,
                },
                {
                  id: 'coverage_control' as const,
                  code: 'KPI' as const,
                  badgeCode: '100%',
                  label: pickLang(lang, { en: 'Coverage & Operations', ar: 'التغطية والعمليات' }),
                  sub: pickLang(lang, {
                    en: '100% Plan · Heatmaps & Feedback',
                    ar: 'التغطية 100% · خرائط حرارية وشكاوى',
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] border-sky-300/40 shadow-[0_8px_22px_rgba(2,132,199,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#0054A6]',
                  icon: Target,
                },
                {
                  id: 'enterprise_platform' as const,
                  code: 'HUB' as const,
                  badgeCode: 'API',
                  label: pickLang(lang, { en: 'Platform & API', ar: 'المنصة و API' }),
                  sub: pickLang(lang, {
                    en: 'Tenants, Adapters & PDPL',
                    ar: 'المستأجرون والمحولات و PDPL',
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#0F2942] via-[#1E3A8A] to-[#2563EB] border-blue-300/40 shadow-[0_8px_22px_rgba(37,99,235,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#1E3A8A]',
                  icon: Building2,
                },
                {
                  id: 'analytics' as const,
                  code: 'KPI' as const,
                  badgeCode: 'KPI',
                  label: pickLang(lang, { en: 'Analytics & AI', ar: 'التحليلات والذكاء الاصطناعي' }),
                  sub: pickLang(lang, {
                    en: 'City KPIs, Leakage & Copilot',
                    ar: 'المؤشرات والتوقعات والمساعد الذكي',
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#EA580C] border-amber-300/40 shadow-[0_8px_22px_rgba(217,119,6,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#B45309]',
                  icon: Activity,
                },
                {
                  id: 'configurator' as const,
                  code: 'CFG' as const,
                  badgeCode: 'CFG',
                  label: t.navConfigurator,
                  sub: pickLang(lang, {
                    en: 'Zones, Tariffs & Hours',
                    ar: 'المناطق والتعرفة والساعات',
                    ur: 'ٹیرف، گریس اور جرمانے کے اصول',
                    ru: 'Тарифы, льготы и правила',
                  }),
                  activeCardBg: 'bg-gradient-to-r from-[#065F46] via-[#059669] to-[#10B981] border-emerald-300/40 shadow-[0_8px_22px_rgba(5,150,105,0.36)]',
                  badgeTextOnWhite: 'bg-white text-[#065F46]',
                  icon: SlidersHorizontal,
                },
              ]
            )
              .filter((item) => allowedTabSet.has(item.id))
              .map((item) => {
              const active = activeTab === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  title={sidebarCollapsed ? `${item.label} · ${item.sub}` : undefined}
                  whileHover={{ x: sidebarCollapsed ? 0 : isRtl ? -2 : 2 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`group relative w-full text-start flex items-center ${
                    sidebarCollapsed ? 'justify-center py-2.5 px-1.5' : 'gap-2.5 px-2.5 py-2.5'
                  } rounded-xl border transition-all duration-200 cursor-pointer ${
                    active
                      ? `${item.activeCardBg} text-white`
                      : 'bg-white/75 hover:bg-white/95 dark:bg-slate-900/55 dark:hover:bg-slate-800/85 border-white/60 hover:border-white/90 dark:border-slate-800/75 dark:hover:border-slate-700'
                  }`}
                >
                  {active && !sidebarCollapsed && (
                    <span
                      className="absolute start-0 top-2 bottom-2 w-[3.5px] rounded-e-full bg-white/90 shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                      aria-hidden="true"
                    />
                  )}

                  <div
                    className={`relative w-8 h-8 rounded-lg shrink-0 flex items-center justify-center border transition-all duration-200 ${
                      active
                        ? 'bg-white border-white/80 shadow-sm'
                        : 'bg-slate-100/80 group-hover:bg-white dark:bg-slate-800/70 dark:group-hover:bg-slate-800 border-slate-200/70 dark:border-slate-700/60 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
                    }`}
                  >
                    <div className="relative z-10 scale-[0.8]">
                      <NavMeaningIcon code={item.code} isActive={active} />
                    </div>
                    <span
                      className={`absolute -bottom-1 -end-1 z-20 px-1 py-0.2 rounded font-mono text-[7px] font-extrabold tracking-tight leading-tight transition-colors ${
                        active
                          ? `${item.badgeTextOnWhite} shadow-xs ring-1 ring-black/5`
                          : 'bg-white/95 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.badgeCode || item.code}
                    </span>
                  </div>

                  {!sidebarCollapsed && (
                    <>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`text-[11.5px] font-bold truncate leading-tight transition-colors duration-200 ${
                              active
                                ? 'text-white'
                                : 'text-slate-800 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white'
                            }`}
                          >
                            {item.label}
                          </span>
                        </div>
                        <div
                          className={`text-[9.5px] font-mono font-medium truncate leading-tight mt-0.5 transition-colors duration-200 ${
                            active
                              ? 'text-white/85'
                              : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                          }`}
                        >
                          {item.sub}
                        </div>
                      </div>
                      <div className="w-5 shrink-0 self-center flex items-center justify-center">
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-all duration-200 rtl:rotate-180 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 ${
                            active
                              ? 'text-white'
                              : 'text-slate-400/90 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-sky-400'
                          }`}
                        />
                      </div>
                    </>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Bottom Operator Profile, Theme Switch & Sign Out */}
        <div className="relative z-10 p-2 border-t border-slate-300/65 dark:border-slate-800/80 space-y-1.5 bg-white/58 dark:bg-slate-900/50 backdrop-blur-xs shrink-0">
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center gap-1.5">
              <LanguageDropdown
                lang={lang}
                onChangeLang={handleSelectLanguage}
                variant="sidebar_compact"
                align="start"
                openDirection="up"
              />
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setDarkMode((prev) => !prev)}
                title={darkMode ? t.daylightTheme : t.darkTheme}
                className="w-10 h-9 flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-2xs"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-500" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-800" />
                )}
              </motion.button>
              <div className="relative group" title={`${isRtl ? operator.fullNameAr : operator.fullName} · ${isRtl ? operator.roleTitleAr : operator.roleTitle}`}>
                <ResilientImage
                  src={operatorAvatar}
                  alt={operator.fullName}
                  className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                />
              </div>
              <button
                onClick={handleSignOut}
                title={t.signOut}
                aria-label={t.signOut}
                className="w-10 h-8 flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                <LanguageDropdown
                  lang={lang}
                  onChangeLang={handleSelectLanguage}
                  variant="sidebar"
                  align="start"
                  openDirection="up"
                />

                <motion.button
                  whileHover={{ y: -1, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setDarkMode((prev) => !prev)}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-2xs"
                >
                  {darkMode ? (
                    <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-slate-800 shrink-0" />
                  )}
                  <span className="truncate">{darkMode ? t.daylightTheme : t.darkTheme}</span>
                </motion.button>
              </div>

              <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <ResilientImage
                    src={operatorAvatar}
                    alt={operator.fullName}
                    className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate leading-tight">
                      {isRtl ? operator.fullNameAr : operator.fullName}
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                      {isRtl ? operator.roleTitleAr : operator.roleTitle}
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleSignOut}
                  title={t.signOut}
                  aria-label={t.signOut}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
        </div>
      </aside>

      {/* Main Frosted-Glass Console Shell with Sleek Gradient Border */}
      <div className="relative z-10 flex-1 min-w-0 h-full p-[1.5px] rounded-[29.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/75 dark:to-emerald-500/40 shadow-[0_24px_70px_rgba(15,23,42,0.14)]">
        <div className="w-full h-full flex flex-col overflow-hidden bg-white/50 dark:bg-[#0F172A]/66 backdrop-blur-2xl rounded-[28px]">
        {/* Clean Responsive Top Header Bar */}
        <header className="h-16 sm:h-[72px] px-3 sm:px-5 bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0 z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </button>
            <h1 className="text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              {currentNav.breadcrumb}
            </h1>
          </div>

          {/* Right Header Controls — Single-Elevation Flat Toolbar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(operator.role === 'admin' || operator.role === 'ops') && (
              <motion.button
                type="button"
                whileHover={{ y: -1, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setTaskAssignOpen(true)}
                title={pickLang(lang, {
                  en: 'Assign Task to Field Inspector / Robot / Patrol',
                  ar: 'إسناد مهمة لمفتش أو روبوت أو دورية',
                })}
                className="inline-flex items-center gap-2 h-9 ps-1.5 pe-3.5 text-xs font-extrabold rounded-full bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:brightness-110 text-white shadow-[0_6px_18px_-4px_rgba(0,84,166,0.55)] ring-1 ring-white/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Icon3DAssignTask className="w-6 h-6 shrink-0 drop-shadow-xs" />
                <span className="hidden lg:inline tracking-tight">
                  {pickLang(lang, {
                    en: 'Assign Task',
                    ar: 'إسناد مهمة',
                  })}
                </span>
              </motion.button>
            )}

            <button
              type="button"
              onClick={() => setAreaBuilderOpen(true)}
              title={pickLang(lang, {
                en: 'Create Parking Area & Assign Entity',
                ar: 'إنشاء منطقة مواقف وتعيين الجهة',
                ur: 'نیا پارکنگ ایریا بنائیں',
                ru: 'Создать парковку и назначить организацию',
              })}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs font-bold rounded-xl bg-sky-500/10 hover:bg-sky-500/18 border border-sky-500/25 text-[#0054A6] dark:text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">
                {pickLang(lang, {
                  en: 'New Area',
                  ar: 'منطقة جديدة',
                  ur: 'نیا ایریا',
                  ru: 'Новая зона',
                })}
              </span>
            </button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setPlate360Open((prev) => !prev)}
              aria-label={pickLang(lang, {
                en: 'Search Vehicles & Plates (Ctrl+K)',
                ar: 'بحث عن المركبات واللوحات (Ctrl+K)',
                ur: 'گاڑیاں اور پلیٹس تلاش کریں',
                ru: 'Поиск транспорта и номеров',
              })}
              title={pickLang(lang, {
                en: 'Search Vehicles & Plates (Ctrl+K)',
                ar: 'بحث عن المركبات واللوحات (Ctrl+K)',
                ur: 'گاڑیاں اور پلیٹس تلاش کریں',
                ru: 'Поиск транспорта и номеров',
              })}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-xl border transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
                plate360Open
                  ? 'bg-[#0054A6] border-[#0054A6] text-white shadow-sm shadow-[#0054A6]/25'
                  : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Search className="w-4 h-4 shrink-0" />
              <kbd className="hidden xl:inline-flex items-center font-mono text-[10px] font-medium opacity-70">
                ⌘K
              </kbd>
            </motion.button>

            <button
              type="button"
              onClick={() => setWalkieTalkieOpen(true)}
              title={pickLang(lang, {
                en: 'Operations Room Walkie-Talkie & Inspector Radio',
                ar: 'جهاز اللاسلكي والنداء الصوتي مع المفتشين',
              })}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-xl bg-[#0054A6]/10 hover:bg-[#0054A6]/18 border border-[#0054A6]/25 text-[#0054A6] dark:text-sky-300 text-xs font-extrabold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="hidden xl:inline">{pickLang(lang, { en: 'Radio PTT', ar: 'لاسلكي' })}</span>
            </button>

            <PortalNotificationsBell
              lang={lang}
              viewerRole={operator.role}
              variant="hub"
              onSelectNotification={(n: ClientPortalNotification) => {
                const combined = `${n.title || ''} ${n.message || ''}`;
                if (/(walkie|voice|operations chat|inspector support|رسالة صوتية|محادثة)/i.test(combined)) {
                  setWalkieTalkieOpen(true);
                  return;
                }
                if ((n.category === 'citation' || n.category === 'appeal') && allowedTabSet.has('inspection')) {
                  if (n.entityId) setSelectedCaseId(n.entityId);
                  setActiveTab('inspection');
                } else if (n.category === 'robot' && allowedTabSet.has('robots')) {
                  setActiveTab('robots');
                } else if (n.category === 'payment') {
                  if (allowedTabSet.has('permits_billing')) setActiveTab('permits_billing');
                  else if (allowedTabSet.has('analytics')) setActiveTab('analytics');
                } else if (allowedTabSet.has('digital_twin')) {
                  if (n.zoneId) {
                    const z = hubState?.zones.find((item) => item.id === n.zoneId);
                    if (z?.areaId) setSelectedAreaId(z.areaId);
                    setFocusedZoneId(n.zoneId);
                  }
                  if (n.spaceId) setFocusedSpaceId(n.spaceId);
                  setActiveTab('digital_twin');
                }
              }}
            />

            <a
              href="/customer"
              aria-label={pickLang(lang, {
                en: 'Open SAAED Customer App',
                ar: 'فتح تطبيق المتعاملين (ساعد)',
                ur: 'کسٹمر موبائل ایپ کھولیں',
                ru: 'Открыть приложение клиента',
              })}
              title={pickLang(lang, {
                en: 'Open SAAED Customer App',
                ar: 'فتح تطبيق المتعاملين (ساعد)',
                ur: 'کسٹمر موبائل ایپ کھولیں',
                ru: 'Открыть приложение клиента',
              })}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#0054A6]/10 hover:bg-[#0054A6]/18 border border-[#0054A6]/25 text-[#0054A6] dark:text-sky-300 transition-colors shrink-0"
            >
              <Smartphone className="w-4 h-4 text-[#0054A6] dark:text-sky-400 shrink-0" />
            </a>

            {hubState && (hubState.parkingAreas?.length ?? 0) > 0 && (
              <ParkingAreaDropdown
                lang={lang}
                areas={hubState.parkingAreas || []}
                zones={hubState.zones}
                spaces={hubState.spaces}
                selectedAreaId={selectedAreaId}
                onSelectArea={(areaId) => {
                  setSelectedAreaId(areaId);
                  setFocusedZoneId(null);
                }}
                onDeleteArea={
                  operator.role === 'admin' || operator.role === 'ops'
                    ? async (area) => {
                        const res = await authFetch(`/api/hub/areas/${encodeURIComponent(area.id)}`, {
                          method: 'DELETE',
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showToast('err', data.error || 'Unable to delete parking area');
                          return;
                        }
                        if (data.state) {
                          setHubState(data.state);
                          const nextAreas = data.state.parkingAreas || [];
                          if (selectedAreaId === area.id) {
                            setSelectedAreaId(nextAreas[0]?.id || 'ALL');
                            setFocusedZoneId(null);
                          }
                        } else {
                          await fetchState();
                        }
                        showToast(
                          'ok',
                          pickLang(lang, {
                            en: `Deleted area ${area.name}`,
                            ar: `تم حذف المنطقة ${area.nameAr || area.name}`,
                          })
                        );
                      }
                    : undefined
                }
              />
            )}
          </div>
        </header>

        {/* Locked Viewport Workspace */}
        <main
          className={`flex-1 min-h-0 ${
            effectiveTab === 'inspection' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'
          } p-2.5 sm:p-4 pb-20 md:pb-4 max-w-[1640px] w-full mx-auto`}
        >
          {loading && !hubState ? (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-2xl bg-white/70 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : error && !hubState ? (
            <div className="p-6 rounded-2xl border border-red-500/40 bg-red-500/10 text-sm text-red-700 dark:text-red-300 flex items-center justify-between">
              <span>Failed to connect to ParkHub API: {error}</span>
              <button
                onClick={fetchState}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white"
              >
                Retry
              </button>
            </div>
          ) : scopedHubState ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={`${effectiveTab}-${selectedAreaId}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={
                  effectiveTab === 'digital_twin'
                    ? 'h-full'
                    : effectiveTab === 'inspection'
                      ? 'h-full flex-1 min-h-0 flex flex-col overflow-hidden'
                      : 'min-h-full pb-4'
                }
              >
                {pathForbiddenForOps && (
                  <div className="p-6 rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-center space-y-2 mb-4">
                    <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
                    <div className="text-sm font-extrabold text-rose-800 dark:text-rose-200">
                      {pickLang(lang, {
                        en: '403 Forbidden — Admin Access Required',
                        ar: '403 مرفوض — صلاحية مدير النظام مطلوبة لاختبار وتعليم ANPR',
                      })}
                    </div>
                  </div>
                )}
                {effectiveTab === 'digital_twin' && allowedTabSet.has('digital_twin') && (
                  <DigitalTwinView
                    state={scopedHubState}
                    lang={lang}
                    onNavigateTab={(tab) => setActiveTab(tab)}
                    onDispatchRobot={handleDispatchRobot}
                    onTriggerCameraCapture={handleCameraAction}
                    onOpenCase={handleOpenCase}
                    onOpenCreateArea={() => setAreaBuilderOpen(true)}
                    onAssignZoneEntity={handleAssignZoneEntity}
                    onDeleteZone={handleDeleteZone}
                    initialFocusZoneId={focusedZoneId}
                    initialFocusSpaceId={focusedSpaceId}
                    initialFocusCaseId={focusedCaseId}
                  />
                )}
                {effectiveTab === 'inspection' && allowedTabSet.has('inspection') && (
                  <InspectionCasesView
                    state={hubState || scopedHubState}
                    lang={lang}
                    initialSelectedCaseId={selectedCaseId}
                    onCaseDecision={handleCaseDecision}
                    onAdvanceGrace={handleAdvanceGrace}
                    onDispatchRobot={handleDispatchRobot}
                    onOpenBilling={() => setActiveTab('permits_billing')}
                    onRefreshState={fetchState}
                    onLocateSpace={handleLocateSpace}
                  />
                )}
                {effectiveTab === 'robots' && allowedTabSet.has('robots') && (
                  <AssetsManagementDashboardView
                    state={scopedHubState}
                    lang={lang}
                    initialSubTab="robots"
                    onDispatchRobot={handleDispatchRobot}
                    onToast={(tone, msg) => showToast(tone, msg)}
                  />
                )}
                {effectiveTab === 'cameras_anpr' && allowedTabSet.has('cameras_anpr') && (
                  <CamerasAnprView
                    state={scopedHubState}
                    lang={lang}
                    onCameraAction={handleCameraAction}
                    onIngestAnpr={handleIngestAnpr}
                    onRefreshState={fetchState}
                  />
                )}
                {effectiveTab === 'gis_areas' && allowedTabSet.has('gis_areas') && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setGisAnprSubTab('gis')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          gisAnprSubTab === 'gis'
                            ? 'bg-gradient-to-r from-[#0E7490] to-[#0284C7] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'GIS Areas & Cameras', ar: 'مناطق GIS والكاميرات' })}</span>
                      </button>
                      {operator.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => setGisAnprSubTab('anpr')}
                          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                            gisAnprSubTab === 'anpr'
                              ? 'bg-gradient-to-r from-[#3730A3] to-[#6366F1] text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Brain className="w-3.5 h-3.5" />
                          <span>{pickLang(lang, { en: 'ANPR Test & Teach', ar: 'اختبار وتعليم ANPR' })}</span>
                        </button>
                      )}
                    </div>
                    {gisAnprSubTab === 'anpr' && operator.role === 'admin' ? (
                      <AnprWorkbenchView
                        state={hubState || scopedHubState}
                        lang={lang}
                        onRefreshState={fetchState}
                      />
                    ) : (
                      <EntityGisAreasView
                        state={hubState || scopedHubState}
                        lang={lang}
                        onRefreshState={fetchState}
                        onLocateZone={(zId) => {
                          setFocusedZoneId(zId);
                          setActiveTab('digital_twin');
                        }}
                      />
                    )}
                  </div>
                )}
                {effectiveTab === 'permits_billing' && allowedTabSet.has('permits_billing') && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setPermitsSubTab('permits')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          permitsSubTab === 'permits'
                            ? 'bg-gradient-to-r from-[#115E59] to-[#059669] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Permits, Sessions & Billing', ar: 'التصاريح والجلسات والفوترة' })}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermitsSubTab('reserved')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          permitsSubTab === 'reserved'
                            ? 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Reserved Parkings (Shops / Gov / Imams)', ar: 'حجز المواقف (محلات / حكومي / أئمة)' })}</span>
                      </button>
                    </div>
                    {permitsSubTab === 'reserved' ? (
                      <OperationsSuiteView
                        lang={lang}
                        zones={scopedHubState.zones}
                        spaces={scopedHubState.spaces}
                        visibleTabs={['reservations']}
                        defaultTab="reservations"
                        hideHeader
                      />
                    ) : (
                      <PermitsBillingView
                        state={scopedHubState}
                        lang={lang}
                        operatorName={operator.fullName}
                        onUpsertPermit={handleUpsertPermit}
                        onSettleCase={handleSettleCase}
                        onOpenCase={handleOpenCase}
                        onOpenConfigurator={() => setActiveTab('configurator')}
                        onRefreshState={fetchState}
                      />
                    )}
                  </div>
                )}
                {effectiveTab === 'tasks_status' && allowedTabSet.has('tasks_status') && (
                  <TasksStatusDashboardView
                    state={scopedHubState}
                    lang={lang}
                    onRefresh={() => void fetchState()}
                  />
                )}
                {effectiveTab === 'towing_requests' && allowedTabSet.has('towing_requests') && (
                  <TowingRequestsDashboardView
                    lang={lang}
                    operatorName={operator.fullName}
                    onToast={(tone, msg) => showToast(tone, msg)}
                  />
                )}
                {effectiveTab === 'assets_management' && allowedTabSet.has('assets_management') && (
                  <AssetsManagementDashboardView
                    state={scopedHubState}
                    lang={lang}
                    initialSubTab="robots"
                    onDispatchRobot={handleDispatchRobot}
                    onToast={(tone, msg) => showToast(tone, msg)}
                  />
                )}
                {effectiveTab === 'smart_ops' && allowedTabSet.has('smart_ops') && (
                  <SmartOpsIntelligenceView lang={lang} />
                )}
                {effectiveTab === 'coverage_control' && allowedTabSet.has('coverage_control') && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setCoverageOpsSubTab('coverage')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          coverageOpsSubTab === 'coverage'
                            ? 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Target className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Coverage 100% & Scheduling', ar: 'التغطية 100% والجدولة' })}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverageOpsSubTab('suite')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          coverageOpsSubTab === 'suite'
                            ? 'bg-gradient-to-r from-[#0F766E] to-[#059669] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Parking Heatmaps & Feedback', ar: 'الخرائط الحرارية وشكاوى الجمهور' })}</span>
                      </button>
                    </div>
                    {coverageOpsSubTab === 'suite' ? (
                      <OperationsSuiteView
                        lang={lang}
                        zones={scopedHubState.zones}
                        spaces={scopedHubState.spaces}
                        visibleTabs={['heatmaps', 'feedback']}
                        defaultTab="heatmaps"
                        hideHeader
                      />
                    ) : (
                      <CoverageControlCenterView lang={lang} />
                    )}
                  </div>
                )}
                {effectiveTab === 'enterprise_platform' && allowedTabSet.has('enterprise_platform') && (
                  <EnterprisePlatformView lang={lang} />
                )}
                {effectiveTab === 'analytics' && allowedTabSet.has('analytics') && (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setAnalyticsSubTab('kpi')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          analyticsSubTab === 'kpi'
                            ? 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Activity className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'City KPIs & Areas', ar: 'مؤشرات المدينة والمناطق' })}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnalyticsSubTab('smart_ops')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          analyticsSubTab === 'smart_ops'
                            ? 'bg-gradient-to-r from-[#4338CA] to-[#6366F1] text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Smart Ops AI & Copilot', ar: 'العمليات الذكية والمساعد' })}</span>
                      </button>
                    </div>
                    {analyticsSubTab === 'smart_ops' ? (
                      <SmartOpsIntelligenceView lang={lang} />
                    ) : (
                      <AnalyticsScenariosView
                        state={scopedHubState}
                        fullState={hubState || scopedHubState}
                        lang={lang}
                        userRole={operator.role}
                        onOpenCreateArea={() => setAreaBuilderOpen(true)}
                        onAssignZoneEntity={handleAssignZoneEntity}
                        onDeleteZone={handleDeleteZone}
                        onRefreshState={fetchState}
                        onFocusZoneInTwin={(zId) => {
                          setFocusedZoneId(zId);
                          setActiveTab('digital_twin');
                        }}
                      />
                    )}
                  </div>
                )}
                {effectiveTab === 'configurator' && allowedTabSet.has('configurator') && (
                  <ConfiguratorView
                    state={scopedHubState}
                    lang={lang}
                    operatorName={operator.fullName}
                    onChangeLang={handleSelectLanguage}
                    onSaveConfig={handleSaveConfig}
                    onActivateConfig={handleActivateConfig}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          ) : null}
        </main>

        {/* Adaptive Mobile Bottom Dock Navigation (Phones < 768px, filtered strictly by role permissions) */}
        {(() => {
          const mobileItems: Array<{
            id: NavTab;
            icon: React.ComponentType<{ className?: string }>;
            label: string;
            badge?: number;
          }> = (
            [
              { id: 'digital_twin' as const, icon: MapPin, label: pickLang(lang, { en: 'Twin', ar: 'الخريطة', ur: 'نقشہ', ru: 'Карта' }) },
              { id: 'inspection' as const, icon: ClipboardCheck, label: pickLang(lang, { en: 'Cases', ar: 'الحالات', ur: 'کیسز', ru: 'Дела' }), badge: sidebarStats.openCases },
              { id: 'permits_billing' as const, icon: Receipt, label: pickLang(lang, { en: 'Billing', ar: 'الفوترة', ur: 'بلنگ', ru: 'Счета' }) },
              { id: 'robots' as const, icon: Bot, label: 'RMS' },
              { id: 'gis_areas' as const, icon: Layers, label: 'GIS' },
              { id: 'analytics' as const, icon: Activity, label: pickLang(lang, { en: 'KPI', ar: 'المؤشرات', ur: 'KPI', ru: 'KPI' }) },
            ]
          )
            .filter((item) => allowedTabSet.has(item.id))
            .slice(0, 5);

          const gridColClass =
            mobileItems.length === 3
              ? 'grid-cols-3'
              : mobileItems.length === 4
                ? 'grid-cols-4'
                : 'grid-cols-5';

          return (
            <nav
              aria-label="Mobile quick navigation"
              className="md:hidden fixed inset-x-3 bottom-3 z-30 p-[1.5px] rounded-2xl bg-gradient-to-r from-sky-400/70 via-white/90 to-emerald-400/70 dark:from-sky-500/45 dark:via-slate-700 dark:to-emerald-500/45 shadow-[0_12px_32px_rgba(15,23,42,0.22)]"
            >
              <div className={`grid ${gridColClass} gap-1 p-1 rounded-[14.5px] bg-white/92 dark:bg-[#0F172A]/95 backdrop-blur-2xl`}>
                {mobileItems.map((btn) => {
                  const Icon = btn.icon;
                  const active = effectiveTab === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setActiveTab(btn.id)}
                      className={`relative flex flex-col items-center justify-center py-1.5 min-h-[44px] rounded-xl text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-br from-[#0F2942] to-[#0054A6] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="mt-0.5 truncate max-w-full px-0.5">{btn.label}</span>
                      {typeof btn.badge === 'number' && btn.badge > 0 && (
                        <span className="absolute top-0.5 end-2 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-600 text-white font-mono text-[8.5px] font-extrabold tabular-nums flex items-center justify-center">
                          {btn.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          );
        })()}
        </div>
      </div>

      {/* Create Parking Area From Scratch + Entity Assignment + Yandex Map Picker Modal */}
      {hubState && (
        <>
          <ParkingAreaBuilderModal
            open={areaBuilderOpen}
            onClose={() => setAreaBuilderOpen(false)}
            state={hubState}
            activeAreaId={selectedAreaId}
            operatorName={operator.fullName}
            lang={lang}
            onCreateZone={handleCreateZone}
            onCreatedSelectZone={(zId, aId) => {
              if (aId) setSelectedAreaId(aId);
              setFocusedZoneId(zId);
              setActiveTab('digital_twin');
            }}
          />
          <AdminTaskAssignModal
            open={taskAssignOpen}
            onClose={() => setTaskAssignOpen(false)}
            state={hubState}
            selectedAreaId={selectedAreaId}
            lang={lang}
            onAssigned={(msg) => {
              showToast('ok', msg);
              void fetchState();
            }}
          />
          <TowingDispatchModal
            open={towingQueueOpen}
            onClose={() => setTowingQueueOpen(false)}
            lang={lang}
            operatorName={operator.fullName}
            onToast={(tone, msg) => showToast(tone, msg)}
          />
          <AssetsLifecycleModal
            open={assetsModalOpen}
            onClose={() => setAssetsModalOpen(false)}
            lang={lang}
            onToast={(tone, msg) => showToast(tone, msg)}
          />
          <Plate360LookupDrawer
            open={plate360Open}
            lang={lang}
            zones={hubState.zones}
            spaces={hubState.spaces}
            cases={hubState.cases}
            anprReads={hubState.anprReads}
            onClose={() => setPlate360Open(false)}
            onSelectCase={(caseId) => {
              setSelectedCaseId(caseId);
              setActiveTab('inspection');
            }}
            onLocateSpace={(spaceId, zId) => {
              const targetZone = hubState.zones.find((z) => z.id === zId);
              if (targetZone?.areaId) setSelectedAreaId(targetZone.areaId);
              setFocusedZoneId(zId);
              setFocusedSpaceId(spaceId);
              setActiveTab('digital_twin');
            }}
          />
        </>
      )}
      <OpsWalkieTalkieModal
        open={walkieTalkieOpen}
        onClose={() => setWalkieTalkieOpen(false)}
        lang={lang}
        inspectors={hubState?.fieldInspectors || []}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            key="hub-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`fixed bottom-20 md:bottom-5 end-4 z-50 max-w-sm flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-lg text-xs font-semibold backdrop-blur-xl ${
              toast.tone === 'ok'
                ? 'bg-emerald-950/92 text-emerald-50 border-emerald-500/40'
                : 'bg-rose-950/92 text-rose-50 border-rose-500/40'
            }`}
          >
            <span className="leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded-md hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
