import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import type { Language } from '../i18n/translations';
import type { ParkingSpace, ParkingZone } from '../types/parkingHub';
import { ParkingHeatmapMap } from './ParkingHeatmapMap';

export type OpsSuiteTab = 'heatmaps' | 'reservations' | 'feedback' | 'fleet';

interface OperationsSuiteViewProps {
  lang?: Language;
  zones: ParkingZone[];
  spaces?: ParkingSpace[];
  visibleTabs?: OpsSuiteTab[];
  defaultTab?: OpsSuiteTab;
  hideHeader?: boolean;
}

export const OperationsSuiteView: React.FC<OperationsSuiteViewProps> = ({
  lang = 'en',
  zones,
  spaces = [],
  visibleTabs = ['heatmaps', 'reservations', 'feedback', 'fleet'],
  defaultTab,
  hideHeader = false,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<OpsSuiteTab>(defaultTab || visibleTabs[0] || 'heatmaps');

  useEffect(() => {
    if (!visibleTabs.includes(tab)) {
      setTab(defaultTab || visibleTabs[0] || 'heatmaps');
    }
  }, [visibleTabs, defaultTab]);
  const [heatMode, setHeatMode] = useState<'pressure' | 'compliance' | 'non_compliance' | 'status'>('pressure');
  const [toast, setToast] = useState<string | null>(null);

  const [heatZones, setHeatZones] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<any[]>([]);
  const [handovers, setHandovers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);

  // Reservation form
  const [rName, setRName] = useState('');
  const [rType, setRType] = useState('mosque_imam');
  const [rZone, setRZone] = useState(zones[0]?.id || 'PZ_A1');
  const [rBays, setRBays] = useState(2);
  const [rPlates, setRPlates] = useState('');

  // Handover form
  const [hVehicle, setHVehicle] = useState('PATROL-AUH-01');
  const [hAction, setHAction] = useState<'handover' | 'receive'>('handover');
  const [hDriver, setHDriver] = useState('');
  const [hOdo, setHOdo] = useState(43000);
  const [hFuel, setHFuel] = useState(90);
  const [hNotes, setHNotes] = useState('');
  const [checklist, setChecklist] = useState({
    brakes: true,
    tires: true,
    lights: true,
    anprCameras: true,
    gpsTracker: true,
    radioComms: true,
    firstAidKit: true,
  });

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3000);
  };

  const loadAll = async () => {
    const [hm, resv, fb, fh] = await Promise.all([
      authFetch('/api/hub/suite/heatmaps').then((r) => r.json()).catch(() => ({})),
      authFetch('/api/hub/suite/reservations').then((r) => r.json()).catch(() => ({})),
      authFetch('/api/hub/suite/feedback').then((r) => r.json()).catch(() => ({})),
      authFetch('/api/hub/suite/fleet-handovers').then((r) => r.json()).catch(() => ({})),
    ]);
    if (hm.ok) setHeatZones(hm.zones || []);
    if (resv.ok) setReservations(resv.reservations || []);
    if (fb.ok) setFeedback(fb.feedback || []);
    if (fh.ok) {
      setHandovers(fh.handovers || []);
      setVehicles(fh.vehicles || []);
      if (fh.vehicles?.[0]?.id && !hVehicle) setHVehicle(fh.vehicles[0].id);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const heatBg = (pct: number, invertGood = false) => {
    if (invertGood) {
      if (pct >= 80) return 'from-emerald-500 to-teal-600';
      if (pct >= 50) return 'from-amber-400 to-orange-500';
      return 'from-rose-500 to-red-600';
    }
    if (pct >= 70) return 'from-rose-500 to-red-600';
    if (pct >= 40) return 'from-amber-400 to-orange-500';
    return 'from-emerald-500 to-teal-600';
  };

  const typeLabel = (t: string) => {
    if (t === 'mosque_imam') return isAr ? 'إمام مسجد' : 'Mosque Imam';
    if (t === 'government') return isAr ? 'جهة حكومية' : 'Government';
    if (t === 'vip') return 'VIP';
    return isAr ? 'صاحب محل / منشأة' : 'Shop / Facility';
  };

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4 pb-8">
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-[#0F2942] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0054A6]" />
              <span>
                {isAr
                  ? 'مركز العمليات: الخرائط الحرارية، الحجوزات، الشكاوى والأسطول'
                  : 'Operations Suite: Heatmaps, Reserved, Feedback & Fleet'}
              </span>
            </h1>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      )}

      {toast && (
        <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Tabs (hidden when embedded as a single focused domain tab) */}
      {visibleTabs.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {([
            { id: 'heatmaps' as const, label: isAr ? 'الخرائط الحرارية' : 'Heatmaps', icon: Flame },
            { id: 'reservations' as const, label: isAr ? 'حجز المواقف (محلات / حكومي / أئمة)' : 'Reserved Parkings', icon: Building2 },
            { id: 'feedback' as const, label: isAr ? 'شكاوى ومقترحات الجمهور' : 'Public Feedback', icon: MessageSquare },
            { id: 'fleet' as const, label: isAr ? 'تسليم واستلام وفحص الأسطول' : 'Fleet Handover & Safety', icon: Car },
          ])
            .filter((t) => visibleTabs.includes(t.id))
            .map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#0F2942] text-white dark:bg-sky-500 shadow-sm'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </div>
      )}

      {/* 1. HEATMAPS */}
      {tab === 'heatmaps' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'pressure', label: isAr ? 'مواقع الضغط (الإشغال)' : 'Demand Pressure' },
              { id: 'compliance', label: isAr ? 'مواقع الانضباط' : 'Compliance' },
              { id: 'non_compliance', label: isAr ? 'عدم الالتزام' : 'Non-Compliance' },
              { id: 'status', label: isAr ? 'خرائط حالة المواقف' : 'Bay Status' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setHeatMode(m.id as any)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  heatMode === m.id
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <ParkingHeatmapMap
            zones={zones}
            spaces={spaces}
            metrics={heatZones}
            mode={heatMode}
            isAr={isAr}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {heatZones.map((z) => {
              const pct =
                heatMode === 'pressure'
                  ? z.pressurePct
                  : heatMode === 'compliance'
                    ? z.compliancePct
                    : heatMode === 'non_compliance'
                      ? z.nonCompliancePct
                      : z.pressurePct;
              const grad = heatBg(pct, heatMode === 'compliance');
              return (
                <div key={z.zoneId} className="rounded-xl p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-[10.5px] font-black text-[#0054A6]">{z.code}</div>
                    <div className="text-xs font-extrabold truncate text-slate-900 dark:text-white">{z.name}</div>
                    <div className="text-[10.5px] text-slate-500">
                      {z.free} free · {z.compliant} paid · {z.nonCompliant} unpaid
                    </div>
                  </div>
                  <div className={`px-2.5 py-1 rounded-full text-white font-mono text-xs font-black bg-gradient-to-r ${grad} shrink-0`}>
                    {pct}%
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. RESERVED PARKING */}
      {tab === 'reservations' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rName.trim()) return;
              const r = await authFetch('/api/hub/suite/reservations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  beneficiaryName: rName,
                  beneficiaryType: rType,
                  zoneId: rZone,
                  baysReserved: rBays,
                  plates: rPlates,
                }),
              });
              const j = await r.json();
              if (j.ok) {
                setRName('');
                setRPlates('');
                notify(isAr ? 'تم حفظ الحجز المخصص' : 'Reservation added');
                loadAll();
              }
            }}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
          >
            <input value={rName} onChange={(e) => setRName(e.target.value)} placeholder={isAr ? 'اسم الجهة / المحل / الإمام' : 'Beneficiary name'} className="sm:col-span-2 h-9 px-3 rounded-xl border text-xs font-bold" />
            <select value={rType} onChange={(e) => setRType(e.target.value)} className="h-9 px-2 rounded-xl border text-xs font-bold">
              <option value="mosque_imam">{isAr ? 'أئمة المساجد' : 'Mosque Imam'}</option>
              <option value="shop">{isAr ? 'أصحاب المحلات' : 'Shop / Facility'}</option>
              <option value="government">{isAr ? 'جهة حكومية' : 'Government Entity'}</option>
              <option value="vip">VIP</option>
            </select>
            <select value={rZone} onChange={(e) => setRZone(e.target.value)} className="h-9 px-2 rounded-xl border text-xs font-bold">
              {zones.map((z) => <option key={z.id} value={z.id}>{z.code || z.id}</option>)}
            </select>
            <input type="number" min={1} value={rBays} onChange={(e) => setRBays(Number(e.target.value))} className="h-9 px-2 rounded-xl border text-xs font-mono font-bold" placeholder="Bays" />
            <button type="submit" className="h-9 rounded-xl bg-[#0054A6] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'حجز' : 'Reserve'}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {reservations.map((resv) => (
              <div key={resv.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-[#0054A6] text-[10px] font-extrabold">
                      {typeLabel(resv.beneficiaryType)}
                    </span>
                    <div className="text-sm font-black mt-1 text-slate-900 dark:text-white">{resv.beneficiaryName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await authFetch(`/api/hub/suite/reservations/${resv.id}`, { method: 'DELETE' });
                      loadAll();
                    }}
                    className="text-rose-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 flex justify-between font-mono">
                  <span>{resv.zoneId} · {resv.baysReserved} bays</span>
                  <span>{resv.validTo}</span>
                </div>
                {resv.plates?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {resv.plates.map((p: string) => (
                      <span key={p} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold">{p}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. PUBLIC COMPLAINTS, FEEDBACK & SUGGESTIONS */}
      {tab === 'feedback' && (
        <div className="space-y-3">
          {feedback.map((fb) => (
            <div key={fb.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${fb.kind === 'complaint' ? 'bg-rose-100 text-rose-700' : fb.kind === 'suggestion' ? 'bg-sky-100 text-[#0054A6]' : 'bg-emerald-100 text-emerald-700'}`}>
                    {fb.kind}
                  </span>
                  <span className="text-xs font-mono text-slate-400">{fb.id} · {fb.zoneId || 'General'}</span>
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white">{fb.subject}</div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{fb.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={fb.status}
                  onChange={async (e) => {
                    await authFetch(`/api/hub/suite/feedback/${fb.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    notify(isAr ? 'تم تحديث الحالة' : 'Status updated');
                    loadAll();
                  }}
                  className="h-9 px-3 rounded-xl border text-xs font-bold"
                >
                  <option value="open">{isAr ? 'مفتوحة' : 'Open'}</option>
                  <option value="in_progress">{isAr ? 'قيد المعالجة' : 'In Progress'}</option>
                  <option value="resolved">{isAr ? 'تم الحل' : 'Resolved'}</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. FLEET HANDOVER & SAFETY INSPECTION */}
      {tab === 'fleet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!hDriver.trim()) return;
              const r = await authFetch('/api/hub/suite/fleet-handovers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  vehicleId: hVehicle,
                  action: hAction,
                  driverName: hDriver,
                  odometerKm: hOdo,
                  fuelOrBatteryPct: hFuel,
                  checklist,
                  notes: hNotes,
                }),
              });
              const j = await r.json();
              if (j.ok) {
                setHDriver('');
                setHNotes('');
                notify(isAr ? 'تم توثيق سجل المركبة وفحص السلامة' : 'Vehicle handover & safety check logged');
                loadAll();
              }
            }}
            className="lg:col-span-5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-sm font-extrabold flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#0054A6]" />
              <span>{isAr ? 'استلام / تسليم وفحص سلامة المركبة' : 'Handover / Receive & Safety Check'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={hVehicle} onChange={(e) => setHVehicle(e.target.value)} className="h-9 px-2 rounded-xl border text-xs font-bold">
                {(vehicles.length ? vehicles : [{ id: 'PATROL-AUH-01', name: 'PATROL-AUH-01' }]).map((v) => (
                  <option key={v.id} value={v.id}>{v.id}</option>
                ))}
              </select>
              <select value={hAction} onChange={(e) => setHAction(e.target.value as any)} className="h-9 px-2 rounded-xl border text-xs font-bold">
                <option value="handover">{isAr ? 'تسليم للسائق' : 'Handover'}</option>
                <option value="receive">{isAr ? 'استلام من السائق' : 'Receive Back'}</option>
              </select>
            </div>
            <input value={hDriver} onChange={(e) => setHDriver(e.target.value)} placeholder={isAr ? 'اسم السائق' : 'Driver name'} className="w-full h-9 px-3 rounded-xl border text-xs font-bold" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={hOdo} onChange={(e) => setHOdo(Number(e.target.value))} placeholder="Odometer km" className="h-9 px-3 rounded-xl border text-xs font-mono font-bold" />
              <input type="number" min={0} max={100} value={hFuel} onChange={(e) => setHFuel(Number(e.target.value))} placeholder="Fuel/Bat %" className="h-9 px-3 rounded-xl border text-xs font-mono font-bold" />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {(Object.keys(checklist) as Array<keyof typeof checklist>).map((k) => (
                <label key={k} className="flex items-center gap-1.5 p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checklist[k]}
                    onChange={(e) => setChecklist((prev) => ({ ...prev, [k]: e.target.checked }))}
                  />
                  <span className="capitalize font-semibold">{k.replace(/([A-Z])/g, ' $1')}</span>
                </label>
              ))}
            </div>
            <input value={hNotes} onChange={(e) => setHNotes(e.target.value)} placeholder={isAr ? 'ملاحظات السلامة والأجهزة' : 'Safety & device notes'} className="w-full h-9 px-3 rounded-xl border text-xs" />
            <button type="submit" className="w-full h-9 rounded-xl bg-[#0F2942] text-white text-xs font-bold cursor-pointer">
              {isAr ? 'توثيق السجل' : 'Save Handover Log'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {handovers.map((h) => (
              <div key={h.id} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-xs font-black">
                    {h.vehicleId} · {h.action === 'handover' ? (isAr ? 'تسليم' : 'HANDOVER') : (isAr ? 'استلام' : 'RECEIVE')}
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${h.overallCondition === 'pass' ? 'bg-emerald-100 text-emerald-700' : h.overallCondition === 'attention' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'}`}>
                    {h.overallCondition}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>{h.driverName}</strong> · {h.odometerKm} km · {h.fuelOrBatteryPct}%
                </div>
                {h.notes && <div className="text-[11px] text-slate-500">{h.notes}</div>}
                <div className="text-[10px] font-mono text-slate-400">
                  {new Date(h.loggedAt).toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
