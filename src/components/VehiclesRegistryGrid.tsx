import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  ArrowDownUp,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSearch,
  FileSpreadsheet,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { AnprRead, ParkingHubState, ParkingSpace } from '../types/parkingHub';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { SlotVehicleProfileModal, UaeLicensePlate, parseUaePlate } from './UaePlateAndDossier';
import { exportVehicleReadsToExcel } from '../utils/exportExcel';
import { authFetch } from '../utils/authClient';

interface VehiclesRegistryGridProps {
  state: ParkingHubState;
  lang?: Language;
  compact?: boolean;
}

type SortField = 'timestamp' | 'confidence' | 'plate';
type SortDir = 'asc' | 'desc';

function toLocalDateStr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTimeStr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00:00';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

function toLocalTimeSecondsStr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00:00:00';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${min}:${sec}`;
}

function getRelativeDayStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function VehiclesRegistryGrid({
  state,
  lang = 'en',
  compact = false,
}: VehiclesRegistryGridProps) {
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);

  const [numberQuery, setNumberQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [checkFilter, setCheckFilter] = useState<'ALL' | AnprRead['paymentCheck']>('ALL');
  const [sortField, setSortField] = useState<SortField>('timestamp');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [pageSize, setPageSize] = useState<number>(compact ? 6 : 8);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [dossierRead, setDossierRead] = useState<AnprRead | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const todayStr = useMemo(() => getRelativeDayStr(0), []);
  const yesterdayStr = useMemo(() => getRelativeDayStr(1), []);

  // Merge unified observedVehicles (Robot RMS + Field Inspector + Customer App after system plate correction)
  // with raw anprReads so EVERY triggered vehicle appears in ONE cohesive paginated grid!
  const unifiedReads = useMemo<AnprRead[]>(() => {
    const byKey = new Map<string, AnprRead>();
    const normKey = (plate: string, zoneId: string) =>
      `${plate.replace(/[^A-Z0-9]/gi, '').toUpperCase()}|${zoneId}`;

    // 1. Seed from unified observedVehicles (highest priority — already carries corrected canonical plate, photo & status)
    for (const ov of state.observedVehicles || []) {
      const paymentCheck: AnprRead['paymentCheck'] =
        ov.status === 'paid'
          ? 'Active Session'
          : ov.activeViolationType === 'Restricted zone'
            ? 'Restricted Zone'
            : 'Not Found';
      const sourceType: AnprRead['sourceType'] =
        ov.source === 'robot_rms'
          ? 'Robot'
          : ov.source === 'field_inspector'
            ? 'Mobile Vehicle'
            : 'Camera';
      const synth: AnprRead = {
        id: ov.activeCaseId || ov.caseIds[0] || ov.id,
        timestamp: ov.lastSeenAt,
        rawPlate: ov.rawPlate || ov.plate,
        correctedPlate: ov.plate,
        exactMatchVerified: !ov.plateCorrected && !ov.lowConfidenceException,
        confidence: typeof ov.confidence === 'number' ? ov.confidence : 0.98,
        sourceType,
        sourceId:
          ov.source === 'robot_rms'
            ? `RMS · ${ov.sourceId || 'Robot'}`
            : ov.source === 'field_inspector'
              ? `Inspector · ${ov.sourceId || 'Field'}`
              : ov.source === 'customer_app'
                ? 'Customer App'
                : ov.sourceId || 'ANPR',
        zoneId: ov.zoneId,
        spaceId: ov.spaceId,
        vehicleType: ov.vehicleModel || (ov.towingRequired ? 'Towing Eligible' : 'Passenger Vehicle'),
        paymentCheck,
        imageUrl: ov.photoUrl || '',
      };
      byKey.set(normKey(ov.plate, ov.zoneId), synth);
    }

    // 2. Include any additional ANPR reads not already represented
    for (const r of state.anprReads) {
      const effective = r.correctedPlate || r.rawPlate;
      const k = normKey(effective, r.zoneId);
      if (!byKey.has(k)) {
        byKey.set(k, r);
      }
    }

    return Array.from(byKey.values());
  }, [state.observedVehicles, state.anprReads]);

  const filteredAndSortedReads = useMemo(() => {
    const q = numberQuery.trim().toLowerCase();
    const list = unifiedReads.filter((r) => {
      if (zoneFilter !== 'ALL' && r.zoneId !== zoneFilter) return false;
      if (checkFilter !== 'ALL' && r.paymentCheck !== checkFilter) return false;

      const localDate = toLocalDateStr(r.timestamp);
      const localTime = toLocalTimeStr(r.timestamp);

      if (dateFilter && localDate !== dateFilter) return false;
      if (timeFrom && localTime < timeFrom) return false;
      if (timeTo && localTime > timeTo) return false;

      if (q) {
        const effectivePlate = (r.correctedPlate || r.rawPlate).toLowerCase();
        const parsedNum = parseUaePlate(r.correctedPlate || r.rawPlate).number.toLowerCase();
        const matches =
          effectivePlate.includes(q) ||
          r.rawPlate.toLowerCase().includes(q) ||
          parsedNum.includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.spaceId || '').toLowerCase().includes(q) ||
          r.vehicleType.toLowerCase().includes(q) ||
          r.sourceId.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'timestamp') {
        cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      } else if (sortField === 'confidence') {
        cmp = a.confidence - b.confidence;
      } else {
        const pa = parseUaePlate(a.correctedPlate || a.rawPlate).number;
        const pb = parseUaePlate(b.correctedPlate || b.rawPlate).number;
        cmp = pa.localeCompare(pb);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [
    unifiedReads,
    numberQuery,
    dateFilter,
    timeFrom,
    timeTo,
    zoneFilter,
    checkFilter,
    sortField,
    sortDir,
  ]);

  const totalItems = filteredAndSortedReads.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [numberQuery, dateFilter, timeFrom, timeTo, zoneFilter, checkFilter, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const paginatedReads = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedReads.slice(start, start + pageSize);
  }, [filteredAndSortedReads, currentPage, pageSize]);

  const hasActiveFilters = Boolean(
    numberQuery.trim() || dateFilter || timeFrom || timeTo || zoneFilter !== 'ALL' || checkFilter !== 'ALL'
  );

  const resetFilters = () => {
    setNumberQuery('');
    setDateFilter('');
    setTimeFrom('');
    setTimeTo('');
    setZoneFilter('ALL');
    setCheckFilter('ALL');
    setCurrentPage(1);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const applyShiftPreset = (from: string, to: string) => {
    if (timeFrom === from && timeTo === to) {
      setTimeFrom('');
      setTimeTo('');
    } else {
      setTimeFrom(from);
      setTimeTo(to);
    }
  };

  // Build ParkingSpace context for modal inspection when user clicks a row
  const dossierModalData = useMemo(() => {
    if (!dossierRead) return null;
    const plate = dossierRead.correctedPlate || dossierRead.rawPlate;
    const matchedSpace = dossierRead.spaceId
      ? state.spaces.find((s) => s.id === dossierRead.spaceId)
      : undefined;

    const normPlate = plate.replace(/\s+/g, '').toUpperCase();
    const linkedCase =
      state.cases.find(
        (c) =>
          c.plate.replace(/\s+/g, '').toUpperCase() === normPlate &&
          (!dossierRead.spaceId || c.spaceId === dossierRead.spaceId)
      ) ||
      state.cases.find((c) => c.plate.replace(/\s+/g, '').toUpperCase() === normPlate);

    const matchedSpaceSamePlate =
      matchedSpace &&
      (matchedSpace.plate || '').replace(/\s+/g, '').toUpperCase() === normPlate;
    const readPhotoUrl =
      dossierRead.imageUrl ||
      linkedCase?.initialObservation?.imageUrl ||
      (matchedSpaceSamePlate ? matchedSpace?.photoUrl : undefined);

    const syntheticSpace: ParkingSpace = matchedSpace
      ? {
          ...matchedSpace,
          plate,
          photoUrl: readPhotoUrl,
          vehicleType: dossierRead.vehicleType,
          confidence: dossierRead.confidence,
          lastObservedAt: dossierRead.timestamp,
          status:
            dossierRead.paymentCheck === 'Restricted Zone'
              ? 'violation'
              : dossierRead.paymentCheck === 'Not Found'
                ? 'awaiting_review'
                : 'occupied',
          paymentStatus:
            dossierRead.paymentCheck === 'Active Session'
              ? 'paid'
              : dossierRead.paymentCheck === 'Valid Permit'
                ? 'permit'
                : dossierRead.paymentCheck === 'Restricted Zone'
                  ? 'unpaid'
                  : 'grace_period',
        }
      : {
          id: dossierRead.spaceId || 'GATE-IN',
          code: dossierRead.spaceId || 'GATE',
          zoneId: dossierRead.zoneId,
          type: 'Standard',
          status:
            dossierRead.paymentCheck === 'Restricted Zone'
              ? 'violation'
              : dossierRead.paymentCheck === 'Not Found'
                ? 'awaiting_review'
                : 'occupied',
          x: 0,
          y: 0,
          w: 44,
          h: 22,
          angle: 0,
          plate,
          vehicleType: dossierRead.vehicleType,
          motionState: 'stationary',
          paymentStatus:
            dossierRead.paymentCheck === 'Active Session'
              ? 'paid'
              : dossierRead.paymentCheck === 'Valid Permit'
                ? 'permit'
                : 'unpaid',
          lastObservedAt: dossierRead.timestamp,
          sourceSystem: 'ANPR',
          sourceId: dossierRead.sourceId,
          confidence: dossierRead.confidence,
        };

    const zone = state.zones.find((z) => z.id === dossierRead.zoneId);
    return { space: syntheticSpace, zone, linkedCase };
  }, [dossierRead, state.spaces, state.cases, state.zones]);

  const handleDispatchFromModal = async (spaceId: string) => {
    const candidate = state.robots.find((r) => r.status !== 'offline') || state.robots[0];
    if (!candidate) return;
    setBusyAction('robot');
    try {
      const res = await authFetch('/api/hub/dispatch/robot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          robotId: candidate.id,
          taskType: 'reinspect',
          targetZoneId: dossierRead?.zoneId || state.zones[0]?.id || 'PZ_A1',
          targetSpaceId: spaceId,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        console.error('Robot dispatch failed:', data.error || res.status);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateFromModal = async (spaceId: string, plate: string) => {
    setBusyAction('anpr');
    try {
      const res = await authFetch('/api/hub/ingest/anpr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate,
          confidence: 0.985,
          sourceType: 'Camera',
          sourceId: state.cameras[0]?.id || 'CAM-A01',
          zoneId: dossierRead?.zoneId || state.zones[0]?.id || 'PZ_A1',
          spaceId,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        console.error('ANPR ingest failed:', data.error || res.status);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start < maxButtons - 1) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i += 1) pages.push(i);
    return pages;
  }, [currentPage, totalPages]);

  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
    <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl overflow-hidden">
      {/* Header & Multi-Criteria Filter Toolbar */}
      <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
              {isAr ? 'سجل المركبات واللوحات الذكي' : 'Vehicles & Plate Recognition Grid'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr
                ? 'تصفية متقدمة حسب رقم اللوحة أو الموقف، التاريخ، الفترة الزمنية، والمنطقة'
                : 'Filter captured UAE vehicles by plate numbers, date, time window, zone & compliance'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {totalItems} {isAr ? 'مركبة' : 'vehicles'}
            </span>
            <button
              type="button"
              onClick={() => exportVehicleReadsToExcel(filteredAndSortedReads)}
              disabled={filteredAndSortedReads.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/12 hover:bg-emerald-600 text-emerald-700 hover:text-white dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors cursor-pointer disabled:opacity-45"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>
                {pickLang(lang, {
                  en: 'Export Excel',
                  ar: 'تصدير إكسل',
                  ur: 'ایکسل برآمد',
                  ru: 'Excel',
                })}
              </span>
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isAr ? 'مسح' : 'Reset'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls: Clean 2-row responsive toolbar — zero clipped inputs or dropdowns */}
        <div className="space-y-2">
          {/* Row 1: Plate Search + Zone + Compliance Status */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={numberQuery}
                onChange={(e) => setNumberQuery(e.target.value)}
                placeholder={
                  isAr ? 'بحث برقم اللوحة، الموقف، أو الطراز...' : 'Filter by plate number, slot, ID...'
                }
                className="w-full ps-8 pe-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              />
            </div>

            <div className="relative w-[130px] shrink-0">
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                aria-label={isAr ? 'تصفية حسب المنطقة' : 'Filter by zone'}
                className="w-full appearance-none ps-2.5 pe-7 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="ALL">{isAr ? 'كل المناطق' : 'All Zones'}</option>
                {state.zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
            </div>

            <div className="relative w-[144px] shrink-0">
              <select
                value={checkFilter}
                onChange={(e) => setCheckFilter(e.target.value as 'ALL' | AnprRead['paymentCheck'])}
                aria-label={isAr ? 'تصفية حسب حالة السداد' : 'Filter by status'}
                className="w-full appearance-none ps-2.5 pe-7 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="ALL">{isAr ? 'كل الحالات' : 'All Status'}</option>
                <option value="Active Session">{isAr ? 'جلسة نشطة' : 'Active Session'}</option>
                <option value="Valid Permit">{isAr ? 'تصريح ساري' : 'Valid Permit'}</option>
                <option value="Not Found">{isAr ? 'غير مسدد / تحقق' : 'Not Found'}</option>
                <option value="Restricted Zone">{isAr ? 'منطقة محظورة' : 'Restricted Zone'}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Row 2: Date Picker + Quick Day Chips + Time Window + Shift Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-[138px] shrink-0">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label={isAr ? 'تاريخ الرصد' : 'Filter by date'}
                className="w-full ps-8 pe-2 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() => setDateFilter((d) => (d === todayStr ? '' : todayStr))}
              className={`px-2 py-1.5 text-[11px] font-bold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                dateFilter === todayStr
                  ? 'bg-[#0054A6] border-[#0054A6] text-white'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
              }`}
            >
              {isAr ? 'اليوم' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => setDateFilter((d) => (d === yesterdayStr ? '' : yesterdayStr))}
              className={`px-2 py-1.5 text-[11px] font-bold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                dateFilter === yesterdayStr
                  ? 'bg-[#0054A6] border-[#0054A6] text-white'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
              }`}
            >
              {isAr ? 'أمس' : 'Yesterday'}
            </button>

            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="relative w-[104px] shrink-0">
                <Clock className="w-3 h-3 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="time"
                  value={timeFrom}
                  onChange={(e) => setTimeFrom(e.target.value)}
                  aria-label={isAr ? 'من الساعة' : 'Time from'}
                  className="w-full ps-7 pe-1.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono tabular-nums"
                />
              </div>
              <span className="text-xs text-slate-400 font-mono">→</span>
              <div className="relative w-[94px] shrink-0">
                <input
                  type="time"
                  value={timeTo}
                  onChange={(e) => setTimeTo(e.target.value)}
                  aria-label={isAr ? 'إلى الساعة' : 'Time to'}
                  className="w-full px-2 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono tabular-nums"
                />
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {(
                  [
                    ['06:00', '12:00', isAr ? 'صباحاً' : 'AM'],
                    ['12:00', '18:00', isAr ? 'ظهراً' : 'PM'],
                    ['18:00', '23:59', isAr ? 'مساءً' : 'Eve'],
                  ] as const
                ).map(([from, to, label]) => {
                  const active = timeFrom === from && timeTo === to;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => applyShiftPreset(from, to)}
                      className={`px-2 py-1.5 text-[10px] font-bold rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F2942] border-[#0F2942] text-white'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Zero-Horizontal-Scroll Sortable Grid Table */}
      <div className="w-full overflow-hidden">
        <table className="w-full table-fixed text-start border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/75 dark:bg-slate-900/60">
              <th className="w-[38%] sm:w-[33%] py-2.5 ps-3.5 pe-2 font-semibold text-start">
                <button
                  type="button"
                  onClick={() => toggleSort('plate')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer max-w-full"
                >
                  <span className="truncate">{isAr ? 'اللوحة والمركبة' : 'UAE Plate & Vehicle'}</span>
                  <ArrowDownUp className="w-3 h-3 shrink-0" />
                </button>
              </th>
              <th className="w-[22%] sm:w-[14%] py-2.5 px-2 font-semibold text-start">
                <button
                  type="button"
                  onClick={() => toggleSort('timestamp')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer max-w-full"
                >
                  <span className="truncate">{isAr ? 'التاريخ' : 'Date & Time'}</span>
                  <ArrowDownUp className="w-3 h-3 shrink-0" />
                </button>
              </th>
              <th className="w-[18%] sm:w-[13%] py-2.5 px-2 font-semibold text-start truncate">
                {isAr ? 'الموقف' : 'Zone / Slot'}
              </th>
              <th className="hidden sm:table-cell sm:w-[15%] py-2.5 px-2 font-semibold text-start truncate">
                {isAr ? 'المصدر' : 'Source'}
              </th>
              <th className="hidden md:table-cell md:w-[8%] py-2.5 px-2 font-semibold text-end">
                <button
                  type="button"
                  onClick={() => toggleSort('confidence')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>{isAr ? 'الدقة' : 'Conf.'}</span>
                  <ArrowDownUp className="w-3 h-3 shrink-0" />
                </button>
              </th>
              <th className="w-[22%] sm:w-[17%] py-2.5 ps-2 pe-3.5 font-semibold text-start truncate">
                {isAr ? 'الحالة' : 'Compliance'}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/75 dark:divide-slate-800/80">
            {paginatedReads.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                >
                  {isAr
                    ? 'لا توجد مركبات مطابقة لمعايير التصفية الحالية.'
                    : 'No vehicles match the selected date, time, or number filters.'}
                </td>
              </tr>
            ) : (
              paginatedReads.map((read) => {
                const effectivePlate = read.correctedPlate || read.rawPlate;
                const localDate = toLocalDateStr(read.timestamp);
                const localTime = toLocalTimeSecondsStr(read.timestamp);
                const isViolationRow = read.paymentCheck === 'Restricted Zone';
                const isReviewRow = read.paymentCheck === 'Not Found';

                return (
                  <tr
                    key={read.id}
                    onClick={() => setDossierRead(read)}
                    className={`transition-colors cursor-pointer ${
                      isViolationRow
                        ? 'bg-rose-50/45 dark:bg-rose-950/20 hover:bg-rose-50/80 dark:hover:bg-rose-950/35'
                        : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/45'
                    }`}
                  >
                    <td className="py-2.5 ps-3.5 pe-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="shrink-0">
                          <UaeLicensePlate plate={effectivePlate} size="sm" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            title={read.vehicleType}
                            className="text-[11.5px] font-bold text-slate-800 dark:text-slate-200 truncate"
                          >
                            {read.vehicleType}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            <span className="tabular-nums shrink-0">{read.id}</span>
                            {read.correctedPlate && (
                              <span className="text-amber-600 dark:text-amber-400 truncate">
                                · raw {read.rawPlate}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                        {localDate}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {localTime}
                      </div>
                    </td>

                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      <div className="text-[11.5px] font-bold text-slate-800 dark:text-slate-200 truncate">
                        {read.spaceId || 'GATE'}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {read.zoneId}
                      </div>
                    </td>

                    <td className="hidden sm:table-cell py-2.5 px-2 font-mono">
                      <div
                        title={read.sourceId}
                        className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate"
                      >
                        {read.sourceId}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {read.sourceType}
                      </div>
                    </td>

                    <td className="hidden md:table-cell py-2.5 px-2 text-end font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {(read.confidence * 100).toFixed(1)}%
                    </td>

                    <td className="py-2.5 ps-2 pe-3.5">
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span
                          title={read.paymentCheck}
                          className={`inline-flex items-center gap-1 text-[11px] font-bold min-w-0 truncate ${
                            isViolationRow
                              ? 'text-[#E11D48] dark:text-rose-400'
                              : isReviewRow
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isViolationRow && <ShieldAlert className="w-3.5 h-3.5 shrink-0" />}
                          <span className="truncate">
                            {isViolationRow
                              ? isAr
                                ? 'محظورة'
                                : 'Restricted'
                              : read.paymentCheck === 'Active Session'
                                ? isAr
                                  ? 'جلسة نشطة'
                                  : 'Active'
                                : read.paymentCheck === 'Valid Permit'
                                  ? isAr
                                    ? 'تصريح ساري'
                                    : 'Permit'
                                  : isAr
                                    ? 'غير مسدد'
                                    : 'Not Found'}
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDossierRead(read);
                          }}
                          title={isAr ? 'عرض ملف المركبة' : 'Inspect Vehicle Dossier'}
                          aria-label={isAr ? 'عرض ملف المركبة' : 'Inspect Vehicle Dossier'}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-[#0054A6] text-slate-600 hover:text-white dark:bg-slate-800 dark:hover:bg-sky-600 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        >
                          <FileSearch className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400 font-mono tabular-nums">
          <span>
            {isAr
              ? `عرض ${startIdx}–${endIdx} من ${totalItems}`
              : `Showing ${startIdx}–${endIdx} of ${totalItems}`}
          </span>
          <label className="inline-flex items-center gap-1.5">
            <span>{isAr ? 'لكل صفحة:' : 'Rows:'}</span>
            <div className="relative">
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="appearance-none ps-2.5 pe-7 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                {[6, 8, 12, 20].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
            </div>
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
            <span>{pickLang(lang, { en: 'Prev', ar: 'السابق', ur: 'پچھلا', ru: 'Назад' })}</span>
          </button>

          {pageNumbers.map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              onClick={() => setCurrentPage(pageNum)}
              className={`min-w-[30px] h-8 px-2 rounded-xl font-mono font-bold tabular-nums transition-all cursor-pointer ${
                currentPage === pageNum
                  ? 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white shadow-xs'
                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {pageNum}
            </button>
          ))}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <span>{pickLang(lang, { en: 'Next', ar: 'التالي', ur: 'اگلا', ru: 'Далее' })}</span>
            <ChevronRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Vehicle Intelligence Dossier Modal */}
      <AnimatePresence>
        {dossierRead && dossierModalData && (
          <SlotVehicleProfileModal
            key={dossierRead.id}
            space={dossierModalData.space}
            zone={dossierModalData.zone}
            linkedCase={dossierModalData.linkedCase}
            lang={lang}
            onClose={() => setDossierRead(null)}
            onDispatchRobot={handleDispatchFromModal}
            onSimulateAnpr={handleSimulateFromModal}
            onOpenCase={() => setDossierRead(null)}
            busyAction={busyAction}
          />
        )}
      </AnimatePresence>
    </div>
    </div>
  );
}
