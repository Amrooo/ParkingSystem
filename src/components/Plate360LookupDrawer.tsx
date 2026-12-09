import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Maximize2,
  Minimize2,
  Receipt,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AnprRead,
  InspectionCase,
  ParkingSpace,
  ParkingZone,
  Plate360LookupResult,
} from '../types/parkingHub';
import { isRtlLanguage, type Language } from '../i18n/translations';
import { getExactViolationLabel } from '../utils/violationLabel';

interface VehicleQuickEntry {
  plate: string;
  vehicleLabel: string;
  zoneId: string;
  zoneCode: string;
  spaceId?: string;
  status: 'paid' | 'unpaid' | 'violation' | 'detected';
  caseId?: string;
}

interface Plate360LookupDrawerProps {
  open: boolean;
  lang?: Language;
  initialPlate?: string;
  zones: ParkingZone[];
  spaces?: ParkingSpace[];
  cases?: InspectionCase[];
  anprReads?: AnprRead[];
  onClose: () => void;
  onSelectCase?: (caseId: string) => void;
  onLocateSpace?: (spaceId: string, zoneId: string) => void;
}

export const Plate360LookupDrawer: React.FC<Plate360LookupDrawerProps> = ({
  open,
  lang = 'en',
  initialPlate = '',
  zones,
  spaces = [],
  cases = [],
  anprReads = [],
  onClose,
  onSelectCase,
  onLocateSpace,
}) => {
  const isRtl = isRtlLanguage(lang);
  const [query, setQuery] = useState(initialPlate);
  const [zoneId, setZoneId] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Plate360LookupResult | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const zoneCodeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const z of zones) map.set(z.id, z.code);
    return map;
  }, [zones]);

  // Build deduplicated live vehicle directory from parked bays, active cases, and recent ANPR reads
  const vehicleDirectory = useMemo<VehicleQuickEntry[]>(() => {
    const byKey = new Map<string, VehicleQuickEntry>();

    for (const sp of spaces) {
      if (!sp.plate || sp.status === 'free') continue;
      const key = sp.plate.replace(/\s+/g, '').toUpperCase();
      const linkedCase = cases.find(
        (c) => c.spaceId === sp.id || c.plate.replace(/\s+/g, '').toUpperCase() === key
      );
      byKey.set(key, {
        plate: sp.plate,
        vehicleLabel:
          sp.vehicleType ||
          (linkedCase ? getExactViolationLabel(linkedCase, sp.type, 'en') : 'Parked Vehicle'),
        zoneId: sp.zoneId,
        zoneCode: zoneCodeMap.get(sp.zoneId) || sp.zoneId,
        spaceId: sp.id,
        status:
          sp.status === 'violation'
            ? 'violation'
            : sp.paymentStatus === 'paid'
              ? 'paid'
              : 'unpaid',
        caseId: linkedCase?.id,
      });
    }

    for (const c of cases) {
      if (!c.plate) continue;
      const key = c.plate.replace(/\s+/g, '').toUpperCase();
      if (!byKey.has(key)) {
        byKey.set(key, {
          plate: c.plate,
          vehicleLabel: getExactViolationLabel(c, undefined, 'en'),
          zoneId: c.zoneId,
          zoneCode: zoneCodeMap.get(c.zoneId) || c.zoneId,
          spaceId: c.spaceId,
          status: c.stage === 'confirmed' || c.stage === 'disputed' ? 'violation' : 'unpaid',
          caseId: c.id,
        });
      }
    }

    for (const r of anprReads) {
      const p = r.correctedPlate || r.rawPlate;
      if (!p) continue;
      const key = p.replace(/\s+/g, '').toUpperCase();
      if (!byKey.has(key)) {
        byKey.set(key, {
          plate: p,
          vehicleLabel: r.vehicleType || `${r.sourceType} Read`,
          zoneId: r.zoneId,
          zoneCode: zoneCodeMap.get(r.zoneId) || r.zoneId,
          spaceId: r.spaceId || undefined,
          status:
            r.paymentCheck === 'Active Session' || r.paymentCheck === 'Valid Permit'
              ? 'paid'
              : 'detected',
        });
      }
    }

    return Array.from(byKey.values());
  }, [spaces, cases, anprReads, zoneCodeMap]);

  const filteredVehicles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicleDirectory
      .filter((v) => {
        if (zoneId && v.zoneId !== zoneId) return false;
        if (!q) return true;
        return (
          v.plate.toLowerCase().includes(q) ||
          v.plate.replace(/\s+/g, '').toLowerCase().includes(q.replace(/\s+/g, '')) ||
          v.vehicleLabel.toLowerCase().includes(q) ||
          v.zoneCode.toLowerCase().includes(q) ||
          (v.spaceId && v.spaceId.toLowerCase().includes(q)) ||
          (v.caseId && v.caseId.toLowerCase().includes(q))
        );
      })
      .slice(0, 18);
  }, [vehicleDirectory, query, zoneId]);

  const runLookup = async (plateText: string, selectedZoneId = zoneId) => {
    const trimmed = plateText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ plate: trimmed });
      if (selectedZoneId) qs.set('zoneId', selectedZoneId);
      const res = await fetch(`/api/hub/plates/lookup?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lookup failed');
      setResult(data.lookup);
      setExpanded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to lookup plate');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 160);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open && initialPlate) {
      setQuery(initialPlate);
      void runLookup(initialPlate, '');
    }
  }, [open, initialPlate]);

  const parkedMatch = useMemo(() => {
    if (!result) return null;
    const fp = result.canonicalPlate.replace(/\s+/g, '').toUpperCase();
    return spaces.find((s) => s.plate && s.plate.replace(/\s+/g, '').toUpperCase() === fp) || null;
  }, [result, spaces]);

  const statusTone =
    result?.liveStatus.compliant
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300';

  return (
    <AnimatePresence>
      {open && (
        <div dir="ltr" className="fixed inset-0 z-50 flex justify-end pointer-events-auto">
          {/* Smooth Fade Backdrop */}
          <motion.div
            key="vehicle-search-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[3px]"
          />

          {/* Smooth Right-Side Expandable Animated Drawer */}
          <motion.aside
            key="vehicle-search-panel"
            dir={isRtl ? 'rtl' : 'ltr'}
            initial={{ x: '100%', opacity: 0.6 }}
            animate={{
              x: 0,
              opacity: 1,
              width: expanded ? 'min(680px, calc(100vw - 24px))' : 'min(420px, calc(100vw - 24px))',
            }}
            exit={{ x: '100%', opacity: 0.6 }}
            transition={{
              x: { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 },
              width: { type: 'spring', stiffness: 280, damping: 30 },
              opacity: { duration: 0.18 },
            }}
            className="relative z-10 m-2 sm:m-3.5 flex h-[calc(100vh-16px)] sm:h-[calc(100vh-28px)] flex-col overflow-hidden rounded-[26px] border border-white/80 dark:border-slate-700/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl shadow-[0_24px_70px_rgba(15,23,42,0.28)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0054A6] to-sky-500 text-white shadow-sm shadow-sky-600/20">
                  <Car className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                    Vehicle & Plate Search
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Search plate, bay, or model for live 360° status
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  title={expanded ? 'Compact panel' : 'Expand panel'}
                  aria-label={expanded ? 'Compact panel' : 'Expand panel'}
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                >
                  {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="Close search"
                  aria-label="Close search"
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Search Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runLookup(query, zoneId);
              }}
              className="space-y-2 border-b border-slate-100 bg-slate-50/75 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50"
            >
              <div className="relative flex items-center gap-2">
                <Search className="pointer-events-none absolute start-3 h-4 w-4 text-slate-400" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Plate, vehicle, bay, or case ID..."
                  className="w-full rounded-xl border border-slate-200 bg-white ps-9 pe-8 py-2 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setResult(null);
                      setError(null);
                      inputRef.current?.focus();
                    }}
                    className="absolute end-2.5 rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">All Zones</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.code} · {z.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0054A6] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#004488] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                >
                  <Search className="h-3.5 w-3.5" />
                  {loading ? 'Searching...' : 'Lookup'}
                </button>
              </div>
            </form>

            {/* Body */}
            <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                  {error}
                </div>
              )}

              {/* Live Vehicle Directory (shown when no detailed vehicle dossier is open yet) */}
              {!result && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>
                      {query.trim() ? 'Matching Vehicles' : 'Active & Recent Vehicles'}
                    </span>
                    <span className="font-mono">{filteredVehicles.length}</span>
                  </div>

                  {filteredVehicles.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      No matching active vehicle found. Press <span className="font-bold">Lookup</span> to query historical records for <span className="font-mono font-semibold">{query || 'any plate'}</span>.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredVehicles.map((v) => {
                        const badgeClass =
                          v.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                            : v.status === 'violation'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60'
                              : v.status === 'unpaid'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
                        return (
                          <motion.button
                            key={`${v.plate}-${v.spaceId || v.zoneId}`}
                            type="button"
                            whileHover={{ x: 2 }}
                            whileTap={{ scale: 0.99 }}
                            onClick={() => {
                              setQuery(v.plate);
                              void runLookup(v.plate, v.zoneId);
                            }}
                            className="w-full text-start flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 hover:bg-sky-50/60 hover:border-sky-300/80 dark:bg-slate-900/60 dark:hover:bg-slate-800/80 px-3 py-2.5 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-extrabold tracking-wide text-slate-900 dark:text-white">
                                  {v.plate}
                                </span>
                                <span className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${badgeClass}`}>
                                  {v.status}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {v.vehicleLabel} · {v.zoneCode}
                                {v.spaceId ? ` / ${v.spaceId}` : ''}
                              </div>
                            </div>
                            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          </motion.button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Full 360° Vehicle Dossier */}
              {result && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                      Back to vehicles
                    </button>

                    {parkedMatch && onLocateSpace && (
                      <button
                        type="button"
                        onClick={() => {
                          onLocateSpace(parkedMatch.id, parkedMatch.zoneId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-[#0054A6] hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Locate Bay {parkedMatch.id}
                      </button>
                    )}
                  </div>

                  {/* Live Verdict Card */}
                  <div className={`rounded-2xl border p-4 ${statusTone}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-lg font-extrabold tracking-wide">
                            {result.canonicalPlate}
                          </span>
                          <span className="rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-800 dark:bg-slate-900/80 dark:text-slate-100">
                            {result.liveStatus.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium">{result.liveStatus.summary}</p>
                      </div>
                      {result.liveStatus.compliant ? (
                        <CheckCircle2 className="h-6 w-6 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-6 w-6 shrink-0" />
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                      <div className="rounded-xl bg-white/75 px-2 py-1.5 dark:bg-slate-900/60">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {result.anprReads.length}
                        </div>
                        <div className="text-[10px] text-slate-500">ANPR Reads</div>
                      </div>
                      <div className="rounded-xl bg-white/75 px-2 py-1.5 dark:bg-slate-900/60">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {result.paymentsPermits.length + result.paidPlates.length}
                        </div>
                        <div className="text-[10px] text-slate-500">Paid / Permits</div>
                      </div>
                      <div className="rounded-xl bg-white/75 px-2 py-1.5 dark:bg-slate-900/60">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {result.cases.length}
                        </div>
                        <div className="text-[10px] text-slate-500">Cases</div>
                      </div>
                      <div className="rounded-xl bg-white/75 px-2 py-1.5 dark:bg-slate-900/60">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {result.receipts.length}
                        </div>
                        <div className="text-[10px] text-slate-500">Receipts</div>
                      </div>
                    </div>
                  </div>

                  {/* Citations / Cases */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <FileText className="h-3.5 w-3.5 text-rose-500" />
                      Enforcement Cases ({result.cases.length})
                    </div>
                    {result.cases.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No inspection cases or citations recorded for this vehicle.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {result.cases.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap font-semibold text-slate-900 dark:text-white">
                                <span>{c.id}</span>
                                <span className="text-slate-400">·</span>
                                <span>{getExactViolationLabel(c, undefined, 'en')}</span>
                                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  {c.stage.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-slate-500">
                                {c.zoneId} / {c.spaceId} · AED {c.fineAed ?? 0} ·{' '}
                                {c.settlementStatus || 'unpaid'}
                              </div>
                            </div>
                            {onSelectCase && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectCase(c.id);
                                  onClose();
                                }}
                                className="shrink-0 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer"
                              >
                                Open Case
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Permits & Paid-Plates Register */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Permits & Paid Register (
                      {result.paymentsPermits.length + result.paidPlates.length})
                    </div>
                    {result.paymentsPermits.length === 0 && result.paidPlates.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No active sessions, permits, or paid-register records found.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {result.paidPlates.map((pp) => (
                          <div
                            key={pp.reference}
                            className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/50 px-3 py-2 text-xs dark:border-emerald-900/40 dark:bg-emerald-950/20"
                          >
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {pp.provider || 'Paid Register'} · {pp.reference}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Zone {pp.zoneId} · Valid until{' '}
                                {new Date(pp.validUntil).toLocaleString()}
                              </div>
                            </div>
                            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:bg-slate-900 dark:text-emerald-300">
                              {pp.status}
                            </span>
                          </div>
                        ))}
                        {result.paymentsPermits.map((pm, idx) => (
                          <div
                            key={`${pm.plate}-${pm.type}-${idx}`}
                            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {pm.type}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Zone {pm.zoneId} · Valid until{' '}
                                {new Date(pm.validUntil).toLocaleString()}
                              </div>
                            </div>
                            <span className="rounded bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {pm.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Recent ANPR Sightings */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Camera className="h-3.5 w-3.5 text-sky-600" />
                      Recent ANPR Sightings ({result.anprReads.length})
                    </div>
                    {result.anprReads.length === 0 ? (
                      <p className="text-xs text-slate-400">No ANPR sightings recorded.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {result.anprReads.slice(0, 10).map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-1.5 text-xs dark:border-slate-800"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-semibold text-slate-900 dark:text-white shrink-0">
                                {r.correctedPlate || r.rawPlate}
                              </span>
                              <span className="text-[11px] text-slate-500 truncate">
                                {r.sourceType} · {r.zoneId}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {Math.round(r.confidence * 100)}%
                              </span>
                              <Clock className="h-3 w-3" />
                              <span>{new Date(r.timestamp).toLocaleTimeString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Receipts */}
                  {result.receipts.length > 0 && (
                    <section className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                      <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        <Receipt className="h-3.5 w-3.5 text-indigo-600" />
                        Payment Receipts ({result.receipts.length})
                      </div>
                      <div className="space-y-1.5">
                        {result.receipts.map((rec) => (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {rec.title}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {rec.referenceCode} · {rec.paymentMethod}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold text-slate-900 dark:text-white">
                                AED {rec.totalAed.toFixed(2)}
                              </div>
                              {rec.refunded && (
                                <span className="text-[10px] font-bold uppercase text-amber-600">
                                  Refunded
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </motion.div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
