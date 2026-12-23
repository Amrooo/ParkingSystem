import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BatteryCharging,
  Bot,
  Car,
  Check,
  Edit3,
  Fuel,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  FieldInspectorUnit,
  ParkingHubState,
  PatrolUnit,
  RobotUnit,
  UserRole,
} from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

type ResourceKind = 'robots' | 'inspectors' | 'patrols';
type FilterTab = 'all' | ResourceKind;

interface FleetResourceManagerProps {
  state: ParkingHubState;
  lang?: Language;
  userRole?: UserRole;
  onRefreshState?: () => Promise<void> | void;
  onFocusZoneInTwin?: (zoneId: string) => void;
}

const ICON_MAP: Record<ResourceKind, string> = {
  robots: '/assets/icons/dispatch-robot-3d.png?v=2',
  inspectors: '/assets/icons/dispatch-inspector-3d.png?v=2',
  patrols: '/assets/icons/dispatch-patrol-3d.png?v=3',
};

const ROBOT_STATUSES: Array<{ value: RobotUnit['status']; labelEn: string; labelAr: string; cls: string }> = [
  { value: 'patrolling', labelEn: 'Patrolling', labelAr: 'في دورية', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60' },
  { value: 'reinspecting', labelEn: 'Re-inspecting', labelAr: 'إعادة تفتيش', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60' },
  { value: 'standby', labelEn: 'Standby', labelAr: 'جاهز', cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700' },
  { value: 'charging', labelEn: 'Charging', labelAr: 'قيد الشحن', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60' },
  { value: 'offline', labelEn: 'Offline', labelAr: 'غير متصل', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60' },
];

const INSPECTOR_STATUSES: Array<{ value: FieldInspectorUnit['status']; labelEn: string; labelAr: string; cls: string }> = [
  { value: 'available', labelEn: 'Available', labelAr: 'متاح', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60' },
  { value: 'busy', labelEn: 'On Task', labelAr: 'في مهمة', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60' },
  { value: 'break', labelEn: 'Break', labelAr: 'استراحة', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60' },
  { value: 'off_duty', labelEn: 'Off Duty', labelAr: 'خارج الخدمة', cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' },
];

const PATROL_STATUSES: Array<{ value: PatrolUnit['status']; labelEn: string; labelAr: string; cls: string }> = [
  { value: 'patrolling', labelEn: 'Patrolling', labelAr: 'في دورية', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60' },
  { value: 'dispatched', labelEn: 'Dispatched', labelAr: 'موجّهة', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60' },
  { value: 'standby', labelEn: 'Standby', labelAr: 'جاهزة', cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700' },
  { value: 'maintenance', labelEn: 'Maintenance', labelAr: 'صيانة', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60' },
  { value: 'offline', labelEn: 'Offline', labelAr: 'غير متصلة', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60' },
];

function getStatusClass(kind: ResourceKind, status: string): string {
  const list =
    kind === 'robots'
      ? ROBOT_STATUSES
      : kind === 'inspectors'
        ? INSPECTOR_STATUSES
        : PATROL_STATUSES;
  return list.find((s) => s.value === status)?.cls || 'bg-slate-100 text-slate-700 border-slate-200';
}

interface UnifiedResourceModalState {
  mode: 'create' | 'edit';
  kind: ResourceKind;
  id?: string;
  name: string;
  nameAr: string;
  secondary: string; // robot: model | inspector: email | patrol: plate
  tertiary: string; // robot: currentTask | inspector: '' | patrol: vehicleModel
  driverName: string;
  zoneId: string;
  status: string;
  batteryOrFuelPct: number;
}

export function FleetResourceManager({
  state,
  lang = 'en',
  userRole,
  onRefreshState,
  onFocusZoneInTwin,
}: FleetResourceManagerProps) {
  const isAr = lang === 'ar';
  const canManage = userRole === 'admin' || userRole === 'ops';

  const robots = state.robots || [];
  const inspectors = state.fieldInspectors || [];
  const patrols = state.patrolUnits || [];
  const zones = state.zones || [];

  const [tab, setTab] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [modal, setModal] = useState<UnifiedResourceModalState | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [showAllInspectors, setShowAllInspectors] = useState(false);

  const showFeedback = (kind: 'ok' | 'err', msg: string) => {
    setFeedback({ kind, msg });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.msg === msg ? null : prev));
    }, 3600);
  };

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modalBusy) setModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, modalBusy]);

  const zoneMap = useMemo(() => {
    const m = new Map<string, { code: string; name: string; areaId?: string }>();
    for (const z of zones) m.set(z.id, { code: z.code, name: z.name, areaId: z.areaId });
    return m;
  }, [zones]);

  const counts = useMemo(() => {
    const activeRobots = robots.filter((r) => r.status === 'patrolling' || r.status === 'reinspecting' || r.status === 'standby').length;
    const readyInspectors = inspectors.filter((i) => i.status === 'available' || i.status === 'busy').length;
    const onlineInspectors = inspectors.filter((i) => i.isLoggedIn).length;
    const activePatrols = patrols.filter((p) => p.status === 'patrolling' || p.status === 'dispatched' || p.status === 'standby').length;
    const totalAll = robots.length + inspectors.length + patrols.length;
    const readyAll = activeRobots + readyInspectors + activePatrols;
    const readinessPct = totalAll > 0 ? Math.round((readyAll / totalAll) * 100) : 0;
    return {
      activeRobots,
      readyInspectors,
      onlineInspectors,
      activePatrols,
      totalAll,
      readinessPct,
    };
  }, [robots, inspectors, patrols]);

  const q = search.trim().toLowerCase();

  const filteredRobots = useMemo(() => {
    return robots.filter((r) => {
      if (zoneFilter !== 'ALL' && r.zoneId !== zoneFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.model.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (zoneMap.get(r.zoneId)?.code || '').toLowerCase().includes(q)
      );
    });
  }, [robots, zoneFilter, q, zoneMap]);

  const filteredInspectors = useMemo(() => {
    return inspectors.filter((ins) => {
      if (zoneFilter !== 'ALL' && ins.zoneId !== zoneFilter) return false;
      if (!q) return true;
      return (
        ins.name.toLowerCase().includes(q) ||
        (ins.nameAr || '').toLowerCase().includes(q) ||
        ins.email.toLowerCase().includes(q) ||
        ins.id.toLowerCase().includes(q) ||
        (ins.zoneId ? (zoneMap.get(ins.zoneId)?.code || '').toLowerCase().includes(q) : false)
      );
    });
  }, [inspectors, zoneFilter, q, zoneMap]);

  const filteredPatrols = useMemo(() => {
    return patrols.filter((p) => {
      if (zoneFilter !== 'ALL' && p.zoneId !== zoneFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.plate.toLowerCase().includes(q) ||
        p.vehicleModel.toLowerCase().includes(q) ||
        (p.driverName || '').toLowerCase().includes(q) ||
        (zoneMap.get(p.zoneId)?.code || '').toLowerCase().includes(q)
      );
    });
  }, [patrols, zoneFilter, q, zoneMap]);

  const visibleInspectors = useMemo(() => {
    if (showAllInspectors || tab === 'inspectors' || q) return filteredInspectors;
    return filteredInspectors.slice(0, 6);
  }, [filteredInspectors, showAllInspectors, tab, q]);

  const handleQuickPatch = async (
    kind: ResourceKind,
    id: string,
    payload: Record<string, unknown>,
    successLabel: string
  ) => {
    const key = `${kind}:${id}`;
    setBusyKey(key);
    try {
      const res = await authFetch(`/api/hub/resources/${kind}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      showFeedback('ok', successLabel);
      await onRefreshState?.();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (kind: ResourceKind, id: string, label: string) => {
    const key = `${kind}:${id}`;
    setBusyKey(key);
    try {
      const res = await authFetch(`/api/hub/resources/${kind}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setConfirmDeleteKey(null);
      showFeedback('ok', isAr ? `تم حذف ${label}` : `Removed ${label}`);
      await onRefreshState?.();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDispatchRobot = async (robot: RobotUnit) => {
    const key = `robots:${robot.id}`;
    setBusyKey(key);
    try {
      const res = await authFetch('/api/hub/dispatch/robot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          robotId: robot.id,
          taskType: 'patrol',
          targetZoneId: robot.zoneId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      showFeedback(
        'ok',
        isAr
          ? `تم توجيه ${robot.name} إلى ${zoneMap.get(robot.zoneId)?.code || robot.zoneId}`
          : `Dispatched ${robot.name} to ${zoneMap.get(robot.zoneId)?.code || robot.zoneId}`
      );
      await onRefreshState?.();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Dispatch failed');
    } finally {
      setBusyKey(null);
    }
  };

  const openCreateModal = (defaultKind?: ResourceKind) => {
    const kind: ResourceKind =
      defaultKind || (tab === 'all' ? 'robots' : tab);
    const defaultZoneId = zoneFilter !== 'ALL' ? zoneFilter : zones[0]?.id || 'PZ_A1';
    setModalError(null);
    setModal({
      mode: 'create',
      kind,
      name: '',
      nameAr: '',
      secondary: '',
      tertiary: kind === 'patrols' ? 'SAAED Smart Patrol SUV · 360° ANPR' : '',
      driverName: '',
      zoneId: defaultZoneId,
      status: kind === 'inspectors' ? 'available' : 'standby',
      batteryOrFuelPct: 92,
    });
  };

  const openEditRobot = (r: RobotUnit) => {
    setModalError(null);
    setModal({
      mode: 'edit',
      kind: 'robots',
      id: r.id,
      name: r.name,
      nameAr: '',
      secondary: r.model,
      tertiary: r.currentTask,
      driverName: '',
      zoneId: r.zoneId,
      status: r.status,
      batteryOrFuelPct: Math.round((r.battery1 + r.battery2) / 2),
    });
  };

  const openEditInspector = (ins: FieldInspectorUnit) => {
    setModalError(null);
    setModal({
      mode: 'edit',
      kind: 'inspectors',
      id: ins.id,
      name: ins.name,
      nameAr: ins.nameAr,
      secondary: ins.email,
      tertiary: '',
      driverName: '',
      zoneId: ins.zoneId || zones[0]?.id || 'PZ_A1',
      status: ins.status,
      batteryOrFuelPct: 100,
    });
  };

  const openEditPatrol = (p: PatrolUnit) => {
    setModalError(null);
    setModal({
      mode: 'edit',
      kind: 'patrols',
      id: p.id,
      name: p.name,
      nameAr: '',
      secondary: p.plate,
      tertiary: p.vehicleModel,
      driverName: p.driverName || '',
      zoneId: p.zoneId,
      status: p.status,
      batteryOrFuelPct: p.batteryOrFuelPct,
    });
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    if (!modal.name.trim()) {
      setModalError(isAr ? 'الاسم مطلوب.' : 'Name is required.');
      return;
    }
    if (modal.kind === 'patrols' && !modal.secondary.trim()) {
      setModalError(isAr ? 'رقم لوحة الدورية مطلوب.' : 'Patrol plate number is required.');
      return;
    }
    setModalBusy(true);
    setModalError(null);
    try {
      const payload =
        modal.kind === 'robots'
          ? {
              name: modal.name.trim(),
              model: modal.secondary.trim() || 'Lynx M20 Quadruped',
              currentTask: modal.tertiary.trim() || undefined,
              zoneId: modal.zoneId,
              status: modal.status,
              battery1: modal.batteryOrFuelPct,
              battery2: Math.max(5, modal.batteryOrFuelPct - 2),
            }
          : modal.kind === 'inspectors'
            ? {
                name: modal.name.trim(),
                nameAr: modal.nameAr.trim() || modal.name.trim(),
                email: modal.secondary.trim() || undefined,
                zoneId: modal.zoneId,
                areaId: zoneMap.get(modal.zoneId)?.areaId,
                status: modal.status,
              }
            : {
                name: modal.name.trim(),
                plate: modal.secondary.trim().toUpperCase(),
                vehicleModel: modal.tertiary.trim() || 'SAAED Smart Patrol SUV · 360° ANPR',
                driverName: modal.driverName.trim() || undefined,
                zoneId: modal.zoneId,
                areaId: zoneMap.get(modal.zoneId)?.areaId,
                status: modal.status,
                batteryOrFuelPct: modal.batteryOrFuelPct,
              };

      const url =
        modal.mode === 'create'
          ? `/api/hub/resources/${modal.kind}`
          : `/api/hub/resources/${modal.kind}/${encodeURIComponent(modal.id!)}`;
      const res = await authFetch(url, {
        method: modal.mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setModal(null);
      showFeedback(
        'ok',
        modal.mode === 'create'
          ? isAr
            ? `تمت إضافة ${payload.name}`
            : `Added ${payload.name}`
          : isAr
            ? `تم تحديث ${payload.name}`
            : `Updated ${payload.name}`
      );
      await onRefreshState?.();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setModalBusy(false);
    }
  };

  const renderDeleteButton = (kind: ResourceKind, id: string, label: string) => {
    const key = `${kind}:${id}`;
    const isBusy = busyKey === key;
    if (confirmDeleteKey === key) {
      return (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleDelete(kind, id, label)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
            title={isAr ? 'تأكيد الحذف' : 'Confirm delete'}
          >
            <Check className="w-3 h-3" />
            <span>{isAr ? 'حذف' : 'Confirm'}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteKey(null)}
            className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            title={isAr ? 'إلغاء' : 'Cancel'}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        disabled={isBusy}
        onClick={() => setConfirmDeleteKey(key)}
        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-600 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
        title={isAr ? 'حذف الوحدة' : 'Remove resource'}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    );
  };

  return (
    <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-[#0054A6]/45 via-white/95 to-emerald-400/55 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
      <div className="bg-white/92 dark:bg-[#111827]/94 backdrop-blur-xl rounded-3xl p-4 sm:p-5 space-y-4">
        {/* Header + Readiness KPIs */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-2 tracking-tight">
              <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#0054A6] to-[#0284C7] text-white flex items-center justify-center shadow-xs">
                <Bot className="w-4 h-4" />
              </span>
              <span>
                {pickLang(lang, {
                  en: 'Fleet & Field Resources Command',
                  ar: 'إدارة الموارد والأسطول الميداني',
                })}
              </span>
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {pickLang(lang, {
                en: 'Manage autonomous robots, field inspectors, and mobile ANPR patrol vehicles across all zones.',
                ar: 'إدارة الروبوتات الذكية والمفتشين الميدانيين ودوريات المسح الذكي وتوزيعهم على المناطق.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span
                role="status"
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                    : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60'
                }`}
              >
                {feedback.msg}
              </span>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:from-[#004488] hover:to-[#0369A1] text-white shadow-sm shadow-[#0054A6]/20 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>
                  {pickLang(lang, {
                    en: 'Add Resource',
                    ar: 'إضافة مورد',
                  })}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/75 p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
              <img src={ICON_MAP.robots} alt="" className="w-8 h-8 object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'الروبوتات' : 'Robots'}
              </div>
              <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
                {counts.activeRobots}/{robots.length}
              </div>
              <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                {isAr ? 'نشطة / جاهزة' : 'Active / Ready'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/75 p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
              <img src={ICON_MAP.inspectors} alt="" className="w-8 h-8 object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'المفتشون' : 'Inspectors'}
              </div>
              <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
                {counts.readyInspectors}/{inspectors.length}
              </div>
              <div className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                {counts.onlineInspectors} {isAr ? 'متصل الآن' : 'online now'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/75 p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
              <img src={ICON_MAP.patrols} alt="" className="w-8 h-8 object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'الدوريات الذكية' : 'Smart Patrols'}
              </div>
              <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
                {counts.activePatrols}/{patrols.length}
              </div>
              <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                {isAr ? 'مجهزة بـ ANPR' : 'ANPR equipped'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50/80 to-sky-50/60 dark:from-emerald-950/30 dark:to-sky-950/20 p-3 flex flex-col justify-center">
            <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
              <span>{isAr ? 'جاهزية الأسطول' : 'Fleet Readiness'}</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                {counts.readinessPct}%
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-white/90 dark:bg-slate-800 overflow-hidden border border-slate-200/60 dark:border-slate-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0054A6] via-sky-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${counts.readinessPct}%` }}
              />
            </div>
            <div className="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {counts.totalAll} {isAr ? 'مورد مسجل' : 'total units'}
            </div>
          </div>
        </div>

        {/* Segmented Filter Tabs + Search + Zone Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
            {(
              [
                { id: 'all', label: isAr ? 'الكل' : 'All', count: counts.totalAll },
                { id: 'robots', label: isAr ? 'الروبوتات' : 'Robots', count: robots.length },
                { id: 'inspectors', label: isAr ? 'المفتشون' : 'Inspectors', count: inspectors.length },
                { id: 'patrols', label: isAr ? 'الدوريات' : 'Patrols', count: patrols.length },
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0054A6] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'بحث بالاسم، اللوحة، المنطقة...' : 'Search name, plate, zone...'}
                className="ps-8 pe-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 w-52 focus:outline-none focus:ring-2 focus:ring-[#0054A6]/30"
              />
            </div>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              aria-label={isAr ? 'تصفية حسب المنطقة' : 'Filter by zone'}
              className="py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">{isAr ? 'جميع المناطق' : 'All Zones'}</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code} — {z.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ROBOTS DATA GRID */}
        {(tab === 'all' || tab === 'robots') && (
          <div className="space-y-2">
            {tab === 'all' && (
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isAr ? 'أسطول الروبوتات الذكية' : 'Autonomous Robots'} ({filteredRobots.length})</span>
                </h4>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreateModal('robots')}
                    className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    + {isAr ? 'إضافة روبوت' : 'Add Robot'}
                  </button>
                )}
              </div>
            )}

            {filteredRobots.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-6 text-center text-xs text-slate-500">
                {isAr ? 'لا توجد روبوتات مطابقة.' : 'No robots match the current filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800">
                <table className="w-full text-start border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-slate-100/90 dark:bg-slate-800/85 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الروبوت والموديل' : 'Robot Unit'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المنطقة' : 'Zone'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'البطارية' : 'Battery'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المهمة / التحديد' : 'Task / Fix'}</th>
                      <th className="py-2.5 px-3 text-end">{isAr ? 'الإجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/75 dark:divide-slate-800 text-xs">
                    {filteredRobots.map((r) => {
                      const avgBat = Math.round((r.battery1 + r.battery2) / 2);
                      const isBusy = busyKey === `robots:${r.id}`;
                      return (
                        <tr
                          key={r.id}
                          className="bg-white/85 dark:bg-slate-900/75 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                                <img src={ICON_MAP.robots} alt={r.name} className="w-6.5 h-6.5 object-contain" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">{r.name}</span>
                                  {isBusy && <Loader2 className="w-3 h-3 animate-spin text-[#0054A6] shrink-0" />}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                                  {r.model} · <span className="font-mono">{r.id}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Status for ${r.name}`}
                              disabled={!canManage || isBusy}
                              value={r.status}
                              onChange={(e) =>
                                handleQuickPatch(
                                  'robots',
                                  r.id,
                                  { status: e.target.value },
                                  isAr ? `تم تحديث حالة ${r.name}` : `Updated ${r.name} status`
                                )
                              }
                              className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer disabled:cursor-default ${getStatusClass('robots', r.status)}`}
                            >
                              {ROBOT_STATUSES.map((s) => (
                                <option key={s.value} value={s.value}>
                                  {isAr ? s.labelAr : s.labelEn}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Zone for ${r.name}`}
                              disabled={!canManage || isBusy}
                              value={r.zoneId}
                              onChange={(e) =>
                                handleQuickPatch(
                                  'robots',
                                  r.id,
                                  { zoneId: e.target.value },
                                  isAr ? `تم نقل ${r.name}` : `Reassigned ${r.name}`
                                )
                              }
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 cursor-pointer disabled:cursor-default"
                            >
                              {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="w-28 space-y-1">
                              <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                  <BatteryCharging className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>{avgBat}%</span>
                                </span>
                                <span className="text-[10px] text-slate-400">{r.battery1}/{r.battery2}</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${avgBat >= 60 ? 'bg-emerald-500' : avgBat >= 30 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                  style={{ width: `${Math.min(100, avgBat)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[190px]">
                              {r.currentTask}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                              {r.gpsFix} · {r.lteSignalDbm} dBm
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-end">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canManage && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDispatchRobot(r)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6] text-[#0054A6] hover:text-white dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-[#0054A6] dark:hover:text-white text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Navigation className="w-3 h-3" />
                                  <span>{isAr ? 'توجيه' : 'Dispatch'}</span>
                                </button>
                              )}
                              {onFocusZoneInTwin && (
                                <button
                                  type="button"
                                  onClick={() => onFocusZoneInTwin(r.zoneId)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  title={isAr ? 'عرض على الخريطة' : 'View on Map'}
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditRobot(r)}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                    title={isAr ? 'تعديل' : 'Edit'}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {renderDeleteButton('robots', r.id, r.name)}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* INSPECTORS DATA GRID */}
        {(tab === 'all' || tab === 'inspectors') && (
          <div className="space-y-2">
            {tab === 'all' && (
              <div className="flex items-center justify-between pt-1">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>{isAr ? 'المفتشون الميدانيون' : 'Field Inspectors'} ({filteredInspectors.length})</span>
                </h4>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreateModal('inspectors')}
                    className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    + {isAr ? 'إضافة مفتش' : 'Add Inspector'}
                  </button>
                )}
              </div>
            )}

            {filteredInspectors.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-6 text-center text-xs text-slate-500">
                {isAr ? 'لا يوجد مفتشون مطابقون.' : 'No inspectors match the current filter.'}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800">
                  <table className="w-full text-start border-collapse min-w-[720px]">
                    <thead>
                      <tr className="bg-slate-100/90 dark:bg-slate-800/85 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3 text-start">{isAr ? 'المفتش' : 'Inspector'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'المنطقة' : 'Zone'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'الاتصال' : 'Presence'}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? 'المهام المنجزة' : 'Done Today'}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? 'الإجراءات' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/75 dark:divide-slate-800 text-xs">
                      {visibleInspectors.map((ins) => {
                        const isBusy = busyKey === `inspectors:${ins.id}`;
                        return (
                          <tr
                            key={ins.id}
                            className="bg-white/85 dark:bg-slate-900/75 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <div className="relative w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                                  <img src={ICON_MAP.inspectors} alt={ins.name} className="w-6.5 h-6.5 object-contain" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                      {isAr ? ins.nameAr || ins.name : ins.name}
                                    </span>
                                    {isBusy && <Loader2 className="w-3 h-3 animate-spin text-[#0054A6] shrink-0" />}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[210px]">
                                    {ins.email} · <span className="font-mono">{ins.id}</span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                aria-label={`Status for ${ins.name}`}
                                disabled={!canManage || isBusy}
                                value={ins.status}
                                onChange={(e) =>
                                  handleQuickPatch(
                                    'inspectors',
                                    ins.id,
                                    { status: e.target.value },
                                    isAr ? `تم تحديث حالة ${ins.nameAr || ins.name}` : `Updated ${ins.name} status`
                                  )
                                }
                                className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer disabled:cursor-default ${getStatusClass('inspectors', ins.status)}`}
                              >
                                {INSPECTOR_STATUSES.map((s) => (
                                  <option key={s.value} value={s.value}>
                                    {isAr ? s.labelAr : s.labelEn}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                aria-label={`Zone for ${ins.name}`}
                                disabled={!canManage || isBusy}
                                value={ins.zoneId || zones[0]?.id || ''}
                                onChange={(e) =>
                                  handleQuickPatch(
                                    'inspectors',
                                    ins.id,
                                    {
                                      zoneId: e.target.value,
                                      areaId: zoneMap.get(e.target.value)?.areaId,
                                    },
                                    isAr ? `تم تعيين المنطقة للمفتش ${ins.nameAr || ins.name}` : `Reassigned ${ins.name}`
                                  )
                                }
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 cursor-pointer disabled:cursor-default"
                              >
                                {zones.map((z) => (
                                  <option key={z.id} value={z.id}>
                                    {z.code}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    ins.isLoggedIn ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                                  }`}
                                />
                                <span className={ins.isLoggedIn ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                                  {ins.isLoggedIn ? (isAr ? 'متصل' : 'Online') : (isAr ? 'غير متصل' : 'Offline')}
                                </span>
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                              {ins.completedToday}
                            </td>
                            <td className="py-2.5 px-3 text-end">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {onFocusZoneInTwin && ins.zoneId && (
                                  <button
                                    type="button"
                                    onClick={() => onFocusZoneInTwin(ins.zoneId!)}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                    title={isAr ? 'عرض على الخريطة' : 'View on Map'}
                                  >
                                    <MapPin className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canManage && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditInspector(ins)}
                                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                      title={isAr ? 'تعديل' : 'Edit'}
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {renderDeleteButton('inspectors', ins.id, ins.name)}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {tab === 'all' && !q && filteredInspectors.length > 6 && (
                  <div className="flex justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowAllInspectors((prev) => !prev)}
                      className="px-3.5 py-1.5 rounded-xl text-[11.5px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {showAllInspectors
                        ? isAr
                          ? 'عرض عدد أقل'
                          : 'Show fewer inspectors'
                        : isAr
                          ? `عرض كل المفتشين (${filteredInspectors.length})`
                          : `Show all ${filteredInspectors.length} inspectors`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* PATROLS DATA GRID */}
        {(tab === 'all' || tab === 'patrols') && (
          <div className="space-y-2">
            {tab === 'all' && (
              <div className="flex items-center justify-between pt-1">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>{isAr ? 'دوريات المسح الذكي (ANPR)' : 'Smart ANPR Patrol Vehicles'} ({filteredPatrols.length})</span>
                </h4>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreateModal('patrols')}
                    className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    + {isAr ? 'إضافة دورية' : 'Add Patrol'}
                  </button>
                )}
              </div>
            )}

            {filteredPatrols.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-6 text-center text-xs text-slate-500">
                {isAr ? 'لا توجد دوريات مطابقة.' : 'No patrol vehicles match the current filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800">
                <table className="w-full text-start border-collapse min-w-[740px]">
                  <thead>
                    <tr className="bg-slate-100/90 dark:bg-slate-800/85 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الدورية والمركبة' : 'Patrol Unit'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'اللوحة' : 'Plate'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المنطقة' : 'Zone'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الوقود / الشحن' : 'Fuel / Charge'}</th>
                      <th className="py-2.5 px-3 text-end">{isAr ? 'المسح اليوم' : 'Scans / Cams'}</th>
                      <th className="py-2.5 px-3 text-end">{isAr ? 'الإجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/75 dark:divide-slate-800 text-xs">
                    {filteredPatrols.map((p) => {
                      const isBusy = busyKey === `patrols:${p.id}`;
                      return (
                        <tr
                          key={p.id}
                          className="bg-white/85 dark:bg-slate-900/75 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                                <img src={ICON_MAP.patrols} alt={p.name} className="w-6.5 h-6.5 object-contain" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">{p.name}</span>
                                  {isBusy && <Loader2 className="w-3 h-3 animate-spin text-[#0054A6] shrink-0" />}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                                  {p.driverName || p.vehicleModel}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-800 text-white font-mono text-[10.5px] font-bold whitespace-nowrap">
                              {p.plate}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Status for ${p.name}`}
                              disabled={!canManage || isBusy}
                              value={p.status}
                              onChange={(e) =>
                                handleQuickPatch(
                                  'patrols',
                                  p.id,
                                  { status: e.target.value },
                                  isAr ? `تم تحديث حالة ${p.name}` : `Updated ${p.name} status`
                                )
                              }
                              className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer disabled:cursor-default ${getStatusClass('patrols', p.status)}`}
                            >
                              {PATROL_STATUSES.map((s) => (
                                <option key={s.value} value={s.value}>
                                  {isAr ? s.labelAr : s.labelEn}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Zone for ${p.name}`}
                              disabled={!canManage || isBusy}
                              value={p.zoneId}
                              onChange={(e) =>
                                handleQuickPatch(
                                  'patrols',
                                  p.id,
                                  {
                                    zoneId: e.target.value,
                                    areaId: zoneMap.get(e.target.value)?.areaId,
                                  },
                                  isAr ? `تم نقل ${p.name}` : `Reassigned ${p.name}`
                                )
                              }
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 cursor-pointer disabled:cursor-default"
                            >
                              {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="w-28 space-y-1">
                              <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                  <Fuel className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                  <span>{p.batteryOrFuelPct}%</span>
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${p.batteryOrFuelPct >= 60 ? 'bg-indigo-500' : p.batteryOrFuelPct >= 30 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                  style={{ width: `${Math.min(100, p.batteryOrFuelPct)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                            <div className="font-bold text-slate-900 dark:text-white">{p.scansToday}</div>
                            <div className="text-[10px] text-slate-400">{p.anprCameras} cams</div>
                          </td>
                          <td className="py-2.5 px-3 text-end">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onFocusZoneInTwin && (
                                <button
                                  type="button"
                                  onClick={() => onFocusZoneInTwin(p.zoneId)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  title={isAr ? 'عرض على الخريطة' : 'View on Map'}
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditPatrol(p)}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                    title={isAr ? 'تعديل' : 'Edit'}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {renderDeleteButton('patrols', p.id, p.name)}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Resource Modal */}
      {typeof document !== 'undefined' &&
        modal &&
        createPortal(
          <div
            className="fixed inset-0 z-[1350] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !modalBusy && setModal(null)}
          >
            <form
              onSubmit={handleSubmitModal}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {modal.mode === 'create'
                    ? isAr
                      ? 'إضافة مورد جديد'
                      : 'Add Fleet Resource'
                    : isAr
                      ? 'تعديل بيانات المورد'
                      : 'Edit Resource'}
                </h3>
                <button
                  type="button"
                  onClick={() => !modalBusy && setModal(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5">
                {modal.mode === 'create' && (
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    {(
                      [
                        { id: 'robots', label: isAr ? 'روبوت' : 'Robot' },
                        { id: 'inspectors', label: isAr ? 'مفتش' : 'Inspector' },
                        { id: 'patrols', label: isAr ? 'دورية' : 'Patrol' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setModal((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  kind: opt.id,
                                  status: opt.id === 'inspectors' ? 'available' : 'standby',
                                  secondary: '',
                                  tertiary: opt.id === 'patrols' ? 'SAAED Smart Patrol SUV · 360° ANPR' : '',
                                }
                              : null
                          )
                        }
                        className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          modal.kind === opt.id
                            ? 'bg-[#0054A6] text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {modalError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300"
                  >
                    {modalError}
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {isAr ? 'الاسم' : 'Display Name'}
                  </span>
                  <input
                    required
                    value={modal.name}
                    onChange={(e) => setModal((p) => (p ? { ...p, name: e.target.value } : null))}
                    placeholder={
                      modal.kind === 'robots'
                        ? 'Lynx Patrol 07'
                        : modal.kind === 'inspectors'
                          ? 'Rashid Al Nuaimi'
                          : 'Smart ANPR Patrol 04'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </label>

                {modal.kind === 'inspectors' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {isAr ? 'الاسم بالعربية' : 'Arabic Name (Optional)'}
                    </span>
                    <input
                      value={modal.nameAr}
                      onChange={(e) => setModal((p) => (p ? { ...p, nameAr: e.target.value } : null))}
                      placeholder="راشد النعيمي"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {modal.kind === 'robots'
                      ? isAr ? 'الموديل' : 'Hardware Model'
                      : modal.kind === 'inspectors'
                        ? isAr ? 'البريد الإلكتروني' : 'Work Email'
                        : isAr ? 'رقم لوحة المركبة' : 'Vehicle Plate'}
                  </span>
                  <input
                    required={modal.kind === 'patrols'}
                    value={modal.secondary}
                    onChange={(e) => setModal((p) => (p ? { ...p, secondary: e.target.value } : null))}
                    placeholder={
                      modal.kind === 'robots'
                        ? 'Lynx M20 Quadruped'
                        : modal.kind === 'inspectors'
                          ? 'rashid.nuaimi@saaed.ae'
                          : 'AUH 72419'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </label>

                {modal.kind === 'patrols' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {isAr ? 'السائق' : 'Driver'}
                      </span>
                      <input
                        value={modal.driverName}
                        onChange={(e) => setModal((p) => (p ? { ...p, driverName: e.target.value } : null))}
                        placeholder="Saeed Al Suwaidi"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {isAr ? 'نسبة الوقود/الشحن %' : 'Fuel / Charge %'}
                      </span>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={modal.batteryOrFuelPct}
                        onChange={(e) =>
                          setModal((p) => (p ? { ...p, batteryOrFuelPct: Number(e.target.value) || 0 } : null))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
                      />
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {isAr ? 'المنطقة المعينة' : 'Assigned Zone'}
                    </span>
                    <select
                      value={modal.zoneId}
                      onChange={(e) => setModal((p) => (p ? { ...p, zoneId: e.target.value } : null))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.code} — {z.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {isAr ? 'الحالة' : 'Status'}
                    </span>
                    <select
                      value={modal.status}
                      onChange={(e) => setModal((p) => (p ? { ...p, status: e.target.value } : null))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {(modal.kind === 'robots'
                        ? ROBOT_STATUSES
                        : modal.kind === 'inspectors'
                          ? INSPECTOR_STATUSES
                          : PATROL_STATUSES
                      ).map((s) => (
                        <option key={s.value} value={s.value}>
                          {isAr ? s.labelAr : s.labelEn}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {modal.kind === 'robots' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {isAr ? 'المهمة الحالية' : 'Assigned Task Note'}
                    </span>
                    <input
                      value={modal.tertiary}
                      onChange={(e) => setModal((p) => (p ? { ...p, tertiary: e.target.value } : null))}
                      placeholder="Active patrol along main bays"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </label>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={modalBusy}
                  onClick={() => setModal(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0054A6] hover:bg-[#004488] text-white cursor-pointer disabled:opacity-60"
                >
                  {modalBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {modal.mode === 'create'
                      ? isAr ? 'حفظ وإضافة' : 'Create Resource'
                      : isAr ? 'حفظ التغييرات' : 'Save Changes'}
                  </span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
