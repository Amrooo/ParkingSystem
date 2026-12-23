import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ParkingHubState, ParkingZone, ScenarioInput, ScenarioResult, UserRole } from '../types/parkingHub';
import { TRANSLATIONS, pickLang, type Language } from '../i18n/translations';
import { VehiclesRegistryGrid } from './VehiclesRegistryGrid';
import { CityIntelligenceSection } from './CityIntelligenceSection';
import { FleetResourceManager } from './FleetResourceManager';
import { ZoneSlotEditorModal } from './ZoneSlotEditorModal';
import { exportDashboardToExcel } from '../utils/exportExcel';
import { authFetch } from '../utils/authClient';

interface AnalyticsScenariosViewProps {
  state: ParkingHubState;
  fullState?: ParkingHubState;
  lang?: Language;
  userRole?: UserRole;
  onOpenCreateArea?: () => void;
  onAssignZoneEntity?: (zoneId: string, entityId: string) => Promise<void>;
  onDeleteZone?: (zoneId: string) => Promise<void>;
  onFocusZoneInTwin?: (zoneId: string) => void;
  onRefreshState?: () => Promise<void> | void;
}

export function AnalyticsScenariosView({
  state,
  fullState,
  lang = 'en',
  userRole,
  onOpenCreateArea,
  onAssignZoneEntity,
  onDeleteZone,
  onFocusZoneInTwin,
  onRefreshState,
}: AnalyticsScenariosViewProps) {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';

  const [scenarioInput, setScenarioInput] = useState<ScenarioInput>({
    tariffDeltaPct: 20,
    addedSpaces: 120,
    evConversionCount: 16,
    enableDynamicGuidance: true,
  });
  const [scenarioResult, setScenarioResult] = useState<ScenarioResult | null>(null);
  const [exportedAt, setExportedAt] = useState<boolean>(false);
  const [entityFilterId, setEntityFilterId] = useState<string>('ALL');
  const [reassignBusyZoneId, setReassignBusyZoneId] = useState<string | null>(null);
  const [dispatchBusyId, setDispatchBusyId] = useState<string | null>(null);
  const [dispatchToast, setDispatchToast] = useState<string | null>(null);
  const [editingZone, setEditingZone] = useState<ParkingZone | null>(null);
  const [editorToast, setEditorToast] = useState<string | null>(null);

  const handleDispatchNearest = async (recId: string, zoneId: string, reason: string) => {
    setDispatchBusyId(recId);
    setDispatchToast(null);
    try {
      const res = await authFetch('/api/hub/ops/dispatch-nearest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zoneId, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      setDispatchToast(`Dispatched ${data.robot?.name || 'Patrol Unit'} (${data.distanceKm} km) to ${data.zoneCode}`);
    } catch (err) {
      setDispatchToast(err instanceof Error ? err.message : 'Dispatch failed');
    } finally {
      setDispatchBusyId(null);
    }
  };

  const entities = state.entities || [];
  const entityAnalytics = state.analytics.entityAnalytics || [];
  const zoneAnalytics = state.analytics.zoneAnalytics || [];

  const filteredZoneAnalytics = useMemo(() => {
    if (entityFilterId === 'ALL') return zoneAnalytics;
    return zoneAnalytics.filter((z) => z.entityId === entityFilterId);
  }, [zoneAnalytics, entityFilterId]);

  const portfolioTotals = useMemo(() => {
    const gross = entityAnalytics.reduce((acc, e) => acc + e.dailyGrossRevenueAed, 0);
    const entityShare = entityAnalytics.reduce((acc, e) => acc + e.entityPayoutAed, 0);
    const operatorShare = entityAnalytics.reduce((acc, e) => acc + e.operatorNetAed, 0);
    const totalBays = entityAnalytics.reduce((acc, e) => acc + e.totalBays, 0);
    return { gross, entityShare, operatorShare, totalBays };
  }, [entityAnalytics]);

  const handleExportWorkbook = () => {
    exportDashboardToExcel(state);
    setExportedAt(true);
    setTimeout(() => setExportedAt(false), 2400);
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/hub/scenarios/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scenarioInput),
    })
      .then((r) => r.json())
      .then((data: ScenarioResult) => {
        if (!cancelled) setScenarioResult(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    scenarioInput,
    state.activeConfigId,
    state.analytics.dailyRevenueAed,
    state.analytics.occupancyRatePct,
  ]);

  // Build SVG path for occupancy trend
  const points = state.analytics.occupancyTrend;
  const chartW = 600;
  const chartH = 180;
  const padX = 36;
  const padY = 20;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const pathD = points
    .map((pt, idx) => {
      const x = padX + (idx / Math.max(1, points.length - 1)) * innerW;
      const y = padY + innerH - (pt.occupancyPct / 100) * innerH;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const areaD = `${pathD} L ${(padX + innerW).toFixed(1)} ${(padY + innerH).toFixed(1)} L ${padX} ${(padY + innerH).toFixed(1)} Z`;

  return (
    <div className="space-y-4">
      {/* Admin Executive Portfolio Banner (Merged from Owner Role) */}
      {userRole === 'admin' && (
        <div className="rounded-3xl border border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] p-4 sm:p-5 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                {isAr ? 'لوحة الإدارة التنفيذية والإيرادات' : 'Executive Portfolio & Revenue Dashboard'}
              </div>
              <h2 className="mt-0.5 text-lg font-extrabold tracking-tight">
                {isAr ? 'ملخص الإيرادات ومحفظة المناطق والتعرفة' : 'Portfolio Revenue, Entity Payouts & Tariff Yield'}
              </h2>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl bg-white/12 px-3.5 py-2 backdrop-blur-sm">
                <div className="text-[10px] text-sky-100">{isAr ? 'إجمالي الإيراد اليومي' : 'Gross Daily'}</div>
                <div className="font-mono text-sm font-extrabold tabular-nums">
                  AED {portfolioTotals.gross.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/12 px-3.5 py-2 backdrop-blur-sm">
                <div className="text-[10px] text-sky-100">{isAr ? 'حصة الجهات' : 'Entity Payout'}</div>
                <div className="font-mono text-sm font-extrabold tabular-nums">
                  AED {portfolioTotals.entityShare.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/12 px-3.5 py-2 backdrop-blur-sm">
                <div className="text-[10px] text-sky-100">{isAr ? 'المناطق النشطة' : 'Active Zones'}</div>
                <div className="font-mono text-sm font-extrabold tabular-nums">
                  {state.zones.length}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Executive Dashboard Export Header */}
      <div className="p-[1.5px] rounded-[19.5px] bg-gradient-to-r from-sky-300/70 via-white/95 to-emerald-400/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/45 shadow-2xs">
        <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-[18px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
              {t.navAnalytics}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {pickLang(lang, {
                en: 'KPIs, Zone Utilization, Parking Bays, Violations, ANPR Captures & RMS Telemetry',
                ar: 'المؤشرات، إشغال المناطق، المواقف، المخالفات، قراءات اللوحات وأسطول RMS',
                ur: 'کے پی آئیز، زون کی تفصیل، پارکنگ بے، خلاف ورزیاں اور آر ایم ایس رپورٹ',
                ru: 'KPI, зоны, парковочные места, нарушения, ANPR и телеметрия RMS',
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenCreateArea && (
              <button
                type="button"
                onClick={onOpenCreateArea}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:from-[#004488] hover:to-[#0369A1] text-white shadow-sm shadow-[#0054A6]/20 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>
                  {pickLang(lang, {
                    en: 'Create Parking Area',
                    ar: 'إنشاء منطقة مواقف',
                    ur: 'نیا پارکنگ ایریا بنائیں',
                    ru: 'Создать парковку',
                  })}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportWorkbook}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-600/20 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
            >
              {exportedAt ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
              )}
              <span>
                {exportedAt
                  ? pickLang(lang, {
                      en: 'Exported .xlsx',
                      ar: 'تم التصدير (.xlsx)',
                      ur: 'برآمد ہو گیا (.xlsx)',
                      ru: 'Сохранено .xlsx',
                    })
                  : pickLang(lang, {
                      en: 'Export Excel (.xlsx)',
                      ar: 'تصدير إكسل (.xlsx)',
                      ur: 'ایکسل برآمد (.xlsx)',
                      ru: 'Экспорт Excel (.xlsx)',
                    })}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time Operational KPIs (Computed from Live System State) */}
      {(() => {
        const totalBays = state.spaces.length;
        const occupiedBays = state.spaces.filter((s) => s.status !== 'free').length;
        const occPct = totalBays > 0 ? Math.round((occupiedBays / totalBays) * 100) : 0;
        const freeBays = totalBays - occupiedBays;
        const openCases = state.cases.filter(
          (c) => ['awaiting_review', 'returned', 'disputed'].includes(c.stage)
        ).length;
        const confirmedCases = state.cases.filter((c) => c.stage === 'confirmed').length;
        const activeTasks = (state.opsIncidents || []).filter((i) => i.status !== 'closed').length;
        const closedTasks = (state.opsIncidents || []).filter((i) => i.status === 'closed').length;
        const activePermits = state.paymentsPermits.filter(
          (p) => p.status === 'active' && p.type !== 'Active Session'
        ).length;
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/75 via-white/90 to-sky-300/65 dark:from-emerald-500/45 dark:via-slate-700/80 dark:to-sky-500/40 shadow-2xs">
              <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {pickLang(lang, { en: 'Live Occupancy Rate', ar: 'نسبة الإشغال المباشرة' })}
                </div>
                <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {occPct}%
                </div>
                <div className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {occupiedBays}/{totalBays} {pickLang(lang, { en: `occupied · ${freeBays} free`, ar: `مشغول · ${freeBays} شاغر` })}
                </div>
              </div>
            </div>

            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-rose-300/75 via-white/90 to-amber-300/65 dark:from-rose-500/45 dark:via-slate-700/80 dark:to-amber-500/40 shadow-2xs">
              <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {pickLang(lang, { en: 'Active Violation Cases', ar: 'حالات المخالفات النشطة' })}
                </div>
                <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {openCases}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  {confirmedCases} {pickLang(lang, { en: 'confirmed fines', ar: 'مخالفة مؤكدة' })}
                </div>
              </div>
            </div>

            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-white/90 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-2xs">
              <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {pickLang(lang, { en: 'Field Tasks & Permits', ar: 'المهام الميدانية والتصاريح' })}
                </div>
                <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {activeTasks}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-[#0054A6] dark:text-sky-400 tabular-nums">
                  {closedTasks} {pickLang(lang, { en: `closed · ${activePermits} permits`, ar: `مغلقة · ${activePermits} تصريح` })}
                </div>
              </div>
            </div>

            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-amber-300/75 via-white/90 to-emerald-300/65 dark:from-amber-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-2xs">
              <div className="h-full bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t.anaDailyRev}</div>
                <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  AED {state.analytics.dailyRevenueAed.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {t.anaCoverage}: {state.analytics.inspectionCoveragePct.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Entity & Parking Area Portfolio Analysis */}
      <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-emerald-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
        <div className="bg-white/92 dark:bg-[#111827]/94 backdrop-blur-xl rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                <span>
                  {pickLang(lang, {
                    en: 'Parking Areas & Entity Portfolio Analysis',
                    ar: 'تحليل محفظة مناطق المواقف والجهات المالكة',
                    ur: 'پارکنگ ایرییاز اور ادارہ جاتی پورٹ فولیو تجزیہ',
                    ru: 'Анализ парковочных зон и организаций',
                  })}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {pickLang(lang, {
                  en: `${entities.length} Active Entities · ${state.zones.length} Parking Areas · ${portfolioTotals.totalBays} Provisioned Bays · AED ${portfolioTotals.entityShare.toLocaleString()} Entity / AED ${portfolioTotals.operatorShare.toLocaleString()} SAAED Split`,
                  ar: `${entities.length} جهات نشطة · ${state.zones.length} مناطق مواقف · ${portfolioTotals.totalBays} موقف · حصة الجهات ${portfolioTotals.entityShare.toLocaleString()} د.إ`,
                  ur: `${entities.length} ادارے · ${state.zones.length} زونز · ${portfolioTotals.totalBays} بے`,
                  ru: `${entities.length} организаций · ${state.zones.length} зон · ${portfolioTotals.totalBays} мест`,
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEntityFilterId('ALL')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                  entityFilterId === 'ALL'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {isAr ? 'كل الجهات' : 'All Entities'} ({state.zones.length})
              </button>
              {entityAnalytics.map((ent) => (
                <button
                  key={ent.entityId}
                  type="button"
                  onClick={() =>
                    setEntityFilterId((prev) => (prev === ent.entityId ? 'ALL' : ent.entityId))
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer border transition-colors ${
                    entityFilterId === ent.entityId
                      ? 'bg-[#0054A6] text-white border-[#0054A6]'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ent.colorHex }}
                  />
                  <span>{ent.code}</span>
                  <span className="font-mono text-[10px] opacity-80">({ent.zoneCount})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Entity Revenue & Occupancy Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {entityAnalytics.map((ent) => {
              const isSelected = entityFilterId === ent.entityId;
              return (
                <div
                  key={ent.entityId}
                  onClick={() =>
                    setEntityFilterId((prev) => (prev === ent.entityId ? 'ALL' : ent.entityId))
                  }
                  className={`rounded-2xl p-3 border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#0054A6] bg-sky-50/70 dark:bg-sky-950/30 shadow-sm'
                      : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/75 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: ent.colorHex }}
                        />
                        <span className="font-mono text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                          {ent.code}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate mt-0.5">
                        {ent.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {ent.type} · {ent.revenueSharePct}% Share
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                      {ent.zoneCount} {isAr ? 'مناطق' : 'Zones'}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <div className="flex justify-between text-[10.5px] font-mono tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {ent.occupiedBays}/{ent.totalBays} {isAr ? 'مشغول' : 'Occ.'}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {ent.occupancyPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, ent.occupancyPct)}%`,
                          backgroundColor: ent.colorHex,
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1 text-[10.5px] font-mono tabular-nums">
                    <div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-sans">
                        {isAr ? 'حصة الجهة' : 'Entity Payout'}
                      </div>
                      <div className="font-extrabold text-[#0054A6] dark:text-sky-400">
                        AED {ent.entityPayoutAed.toLocaleString()}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-sans">
                        {isAr ? 'حصة ساعد' : 'SAAED Net'}
                      </div>
                      <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        AED {ent.operatorNetAed.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Zone-by-Zone Financial, Entity Assignment & Spatial Coordinates Matrix */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="bg-slate-100/90 dark:bg-slate-800/85 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المنطقة' : 'Parking Area'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'الجهة المالكة' : 'Assigned Entity'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'الموقع الجغرافي' : 'Map Coordinates'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'توزيع المواقف' : 'Bays & Mix'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'الإشغال' : 'Occupancy'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'العائد اليومي' : 'Daily Rev / Split'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-xs">
                {filteredZoneAnalytics.map((za) => {
                  const zoneObj = state.zones.find((z) => z.id === za.zoneId);
                  return (
                    <tr
                      key={za.zoneId}
                      className="bg-white/80 dark:bg-slate-900/75 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-800 text-white font-mono text-[10.5px] font-extrabold">
                            {za.code}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {za.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {za.category} · {zoneObj?.tariffPeakAed ?? 6} AED/h
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        {onAssignZoneEntity ? (
                          <select
                            aria-label={`Assign entity for ${za.name}`}
                            disabled={reassignBusyZoneId === za.zoneId}
                            value={za.entityId}
                            onChange={async (e) => {
                              const nextEntId = e.target.value;
                              setReassignBusyZoneId(za.zoneId);
                              try {
                                await onAssignZoneEntity(za.zoneId, nextEntId);
                              } finally {
                                setReassignBusyZoneId(null);
                              }
                            }}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 max-w-[195px]"
                          >
                            {entities.map((ent) => (
                              <option key={ent.id} value={ent.id}>
                                {ent.name} ({ent.revenueSharePct}%)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: za.entityColorHex }}
                            />
                            <span>{za.entityName}</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        {zoneObj?.lat !== undefined && zoneObj?.lng !== undefined
                          ? `${zoneObj.lat.toFixed(4)}, ${zoneObj.lng.toFixed(4)}`
                          : '24.4945, 54.3695'}
                        {zoneObj?.footprintAreaSqm && (
                          <div className="text-[10px] text-slate-400">
                            {zoneObj.footprintAreaSqm.toLocaleString()} m²
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                          {za.totalBays} {isAr ? 'موقف' : 'Bays'}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {za.evBays > 0 ? `${za.evBays} EV · ` : ''}
                          {za.podBays > 0 ? `${za.podBays} POD · ` : ''}
                          {za.premiumBays > 0 ? `${za.premiumBays} Prem · ` : ''}
                          {za.freeBays} {isAr ? 'شاغر' : 'Free'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between font-mono text-[10.5px] font-bold tabular-nums">
                            <span className="text-slate-800 dark:text-slate-200">{za.occupancyPct}%</span>
                            {za.violationBays > 0 && (
                              <span className="text-rose-600 dark:text-rose-400">
                                {za.violationBays} viol
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, za.occupancyPct)}%`,
                                backgroundColor: za.entityColorHex,
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          AED {za.estimatedDailyRevenueAed.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {za.entityShareAed.toLocaleString()} Ent / {za.operatorShareAed.toLocaleString()} Ops
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {zoneObj && (
                            <button
                              type="button"
                              onClick={() => setEditingZone(zoneObj)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6] hover:text-white text-[#0054A6] dark:text-sky-300 text-[10.5px] font-bold transition-colors cursor-pointer"
                              title={isAr ? 'تعديل المنطقة ورسم المواقف' : 'Modify area, geofence & parking slots'}
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{isAr ? 'تعديل' : 'Edit / Slots'}</span>
                            </button>
                          )}
                          {onFocusZoneInTwin && (
                            <button
                              type="button"
                              onClick={() => onFocusZoneInTwin(za.zoneId)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-[#0054A6] hover:text-white dark:bg-slate-800 dark:hover:bg-[#0054A6] text-slate-700 dark:text-slate-200 text-[10.5px] font-bold transition-colors cursor-pointer"
                              title="Inspect on Digital Twin & Map"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>{isAr ? 'خريطة' : 'Map'}</span>
                            </button>
                          )}
                          {zoneObj?.isCustom && onDeleteZone && (
                            <button
                              type="button"
                              onClick={() => onDeleteZone(za.zoneId)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white dark:bg-rose-950/40 dark:text-rose-400 transition-colors cursor-pointer"
                              title="Delete custom parking area"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Fleet & Field Resources Command (Robots · Inspectors · Patrols) */}
      <FleetResourceManager
        state={fullState || state}
        lang={lang}
        userRole={userRole}
        onRefreshState={onRefreshState}
        onFocusZoneInTwin={onFocusZoneInTwin}
      />

      {/* City Intelligence: 7x24 Demand Heatmap, 24h Forecast, Revenue Leakage & Dynamic Pricing */}
      <CityIntelligenceSection
        intelligence={state.cityIntelligence}
        lang={lang}
        onFocusZone={onFocusZoneInTwin}
      />

      {editorToast && (
        <div className="fixed bottom-6 end-6 z-[1600] px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold shadow-2xl">
          {editorToast}
        </div>
      )}

      <ZoneSlotEditorModal
        open={Boolean(editingZone)}
        zone={editingZone}
        initialSpaces={
          editingZone ? state.spaces.filter((s) => s.zoneId === editingZone.id) : []
        }
        lang={lang}
        onClose={() => setEditingZone(null)}
        onSaved={(msg) => {
          setEditorToast(msg);
          window.setTimeout(() => setEditorToast(null), 4000);
          void onRefreshState?.();
        }}
      />

      {/* Advanced Paginated Vehicles Registry Grid (Date, Time & Numbers Filters) */}
      <VehiclesRegistryGrid state={state} lang={lang} />

      {/* Occupancy Trend + Operator Team Audit */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
        <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {t.anaTrendSub}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {t.anaTargetCeiling}
            </span>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
            {[25, 50, 75, 100].map((pct) => {
              const y = padY + innerH - (pct / 100) * innerH;
              return (
                <g key={pct}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={padX + innerW}
                    y2={y}
                    stroke="rgba(148, 163, 184, 0.15)"
                    strokeWidth="1"
                  />
                  <text
                    x={padX - 6}
                    y={y + 4}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}
            <path d={areaD} fill="rgba(2, 132, 199, 0.16)" />
            <path d={pathD} fill="none" stroke="#0284C7" strokeWidth="2.5" />
            {points.map((pt, idx) => {
              const x = padX + (idx / Math.max(1, points.length - 1)) * innerW;
              const y = padY + innerH - (pt.occupancyPct / 100) * innerH;
              return (
                <g key={pt.time}>
                  <circle cx={x} cy={y} r="3.5" fill="#0284C7" stroke="#0B1120" strokeWidth="1.5" />
                  <text
                    x={x}
                    y={chartH - 4}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pt.time}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        </div>

        {/* Team Activity Audit */}
        <div className="xl:col-span-5 p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-indigo-300/75 via-white/95 to-sky-300/65 dark:from-indigo-500/45 dark:via-slate-700/80 dark:to-sky-500/40 shadow-xs">
        <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl overflow-hidden">
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 max-h-64 overflow-y-auto">
            {state.analytics.operatorAudit.map((row) => (
              <div key={row.id} className="p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {row.operator}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {row.timestamp.slice(11, 19)} UTC
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{row.action}</p>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>

      {/* Policy & Tariff Scenario Simulator */}
      <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-emerald-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
      <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t.anaPeakTariff}
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {scenarioInput.tariffDeltaPct > 0 ? '+' : ''}
                  {scenarioInput.tariffDeltaPct}%
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={50}
                step={5}
                value={scenarioInput.tariffDeltaPct}
                onChange={(e) =>
                  setScenarioInput((prev) => ({
                    ...prev,
                    tariffDeltaPct: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#0054A6]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t.anaAddCapacity}
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  +{scenarioInput.addedSpaces} {t.baysUnit}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={300}
                step={20}
                value={scenarioInput.addedSpaces}
                onChange={(e) =>
                  setScenarioInput((prev) => ({
                    ...prev,
                    addedSpaces: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#0054A6]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t.anaConvertEv}
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {scenarioInput.evConversionCount} {t.baysUnit}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                step={4}
                value={scenarioInput.evConversionCount}
                onChange={(e) =>
                  setScenarioInput((prev) => ({
                    ...prev,
                    evConversionCount: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#0054A6]"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 cursor-pointer">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t.anaDynamicGuidance}
              </span>
              <input
                type="checkbox"
                checked={scenarioInput.enableDynamicGuidance}
                onChange={(e) =>
                  setScenarioInput((prev) => ({
                    ...prev,
                    enableDynamicGuidance: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-[#0054A6]"
              />
            </label>
          </div>

          {/* Forecast Outputs */}
          <div className="lg:col-span-7 space-y-4">
            {scenarioResult && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-br from-sky-300/75 via-slate-200/80 to-indigo-300/65 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-indigo-500/35">
                    <div className="h-full p-3.5 rounded-xl bg-slate-50/95 dark:bg-slate-900/90">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.anaOccForecast}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {scenarioResult.projectedOccupancyPct}%
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {isAr ? 'الأساس:' : 'from'} {scenarioResult.baselineOccupancyPct}%
                      </div>
                    </div>
                  </div>

                  <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-br from-teal-300/75 via-slate-200/80 to-sky-300/65 dark:from-teal-500/40 dark:via-slate-700/80 dark:to-sky-500/35">
                    <div className="h-full p-3.5 rounded-xl bg-slate-50/95 dark:bg-slate-900/90">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.anaDailyTurnover}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {scenarioResult.projectedTurnover}x
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {isAr ? 'الأساس:' : 'from'} {scenarioResult.baselineTurnover}x
                      </div>
                    </div>
                  </div>

                  <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-br from-emerald-300/75 via-slate-200/80 to-teal-300/65 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-teal-500/35">
                    <div className="h-full p-3.5 rounded-xl bg-slate-50/95 dark:bg-slate-900/90">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.anaDailyRev}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {Math.round(scenarioResult.projectedDailyRevenueAed / 1000)}k AED
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {isAr ? 'الأساس:' : 'from'} {Math.round(scenarioResult.baselineDailyRevenueAed / 1000)}k AED
                      </div>
                    </div>
                  </div>

                  <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-br from-blue-300/75 via-slate-200/80 to-sky-300/65 dark:from-blue-500/40 dark:via-slate-700/80 dark:to-sky-500/35">
                    <div className="h-full p-3.5 rounded-xl bg-slate-50/95 dark:bg-slate-900/90">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.anaCruisingTraffic}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {scenarioResult.trafficImpactPct > 0 ? '+' : ''}
                        {scenarioResult.trafficImpactPct}%
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        +{scenarioResult.serviceLevelDeltaPct}%
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-r from-[#0054A6]/50 via-sky-400/50 to-teal-400/40 dark:from-sky-500/45 dark:via-blue-500/35 dark:to-emerald-500/35">
                  <div className="p-4 rounded-xl bg-blue-50/90 dark:bg-slate-900/90 text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-bold text-[#0054A6] dark:text-sky-400">
                      {t.anaRecStrategy}{' '}
                    </span>
                    {scenarioResult.recommendation}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

