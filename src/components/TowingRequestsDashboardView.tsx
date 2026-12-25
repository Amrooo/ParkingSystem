import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  MapPin,
  Navigation,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Star,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import { pickLang, type Language } from '../i18n/translations';
import { Icon3DTowingTruck } from './Rich3DIcons';

type TowingStage = 'submitted' | 'approved' | 'assigned' | 'arrived' | 'in_action' | 'closed' | 'rejected';

interface TowingTruck {
  id: string;
  name: string;
  nameAr: string;
  plate: string;
  driverName: string;
  driverNameAr: string;
  phone: string;
  status: 'available' | 'dispatched';
}

interface TowingReq {
  id: string;
  requesterType: 'public' | 'operations';
  customerName: string;
  plate: string;
  serviceLabel: string;
  serviceLabelAr: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffAddress?: string;
  notes?: string;
  subtotalAed: number;
  vatAed: number;
  totalAed: number;
  paymentMethod: string;
  paymentReference: string;
  status: TowingStage;
  assignedTruckId?: string | null;
  assignedTruckName?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhone?: string | null;
  dispatchNote?: string | null;
  actionSummary?: string | null;
  etaMin?: number | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: string | null;
  createdAt: string;
}

const SIX_STAGES: Array<{ key: TowingStage; en: string; ar: string }> = [
  { key: 'submitted', en: 'Submitted', ar: 'تقديم' },
  { key: 'approved', en: 'Approved', ar: 'اعتماد' },
  { key: 'assigned', en: 'Assigned', ar: 'إسناد' },
  { key: 'arrived', en: 'Arrived', ar: 'وصول' },
  { key: 'in_action', en: 'Action', ar: 'إجراء' },
  { key: 'closed', en: 'Closed', ar: 'إغلاق' },
];

export function TowingRequestsDashboardView({
  lang,
  operatorName,
  zones = [],
  onToast,
}: {
  lang: Language;
  operatorName: string;
  zones?: Array<{ id: string; code?: string; name: string; lat?: number; lng?: number }>;
  onToast?: (tone: 'ok' | 'err', msg: string) => void;
}) {
  const isAr = lang === 'ar';
  const [requests, setRequests] = useState<TowingReq[]>([]);
  const [fleet, setFleet] = useState<TowingTruck[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'active' | 'closed'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'public' | 'operations'>('all');
  const [search, setSearch] = useState('');
  const [detailReq, setDetailReq] = useState<TowingReq | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [opsPlate, setOpsPlate] = useState('');
  const [opsService, setOpsService] = useState<'towing' | 'battery' | 'tire' | 'fuel' | 'lockout'>('towing');
  const [opsAddress, setOpsAddress] = useState('Abu Dhabi Corniche — Zone PZ_A1');
  const [opsDropoff, setOpsDropoff] = useState('');
  const [opsNotes, setOpsNotes] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState('TOW-01');
  const [busy, setBusy] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      const res = await authFetch('/api/towing/requests');
      const data = await res.json();
      if (Array.isArray(data.requests)) {
        setRequests(data.requests);
        setDetailReq((prev) =>
          prev ? data.requests.find((r: TowingReq) => r.id === prev.id) || prev : null
        );
      }
      if (Array.isArray(data.fleet)) setFleet(data.fleet);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    const t = window.setInterval(() => void loadQueue(), 5000);
    return () => window.clearInterval(t);
  }, [loadQueue]);

  const kpis = useMemo(() => {
    const pending = requests.filter((r) => r.status === 'submitted' || r.status === 'approved').length;
    const active = requests.filter((r) => ['assigned', 'arrived', 'in_action'].includes(r.status)).length;
    const closed = requests.filter((r) => r.status === 'closed').length;
    const availFleet = fleet.filter((f) => f.status === 'available').length;
    const revenue = requests.filter((r) => r.status !== 'rejected').reduce((s, r) => s + (r.totalAed || 0), 0);
    return { pending, active, closed, availFleet, totalFleet: fleet.length || 3, revenue };
  }, [requests, fleet]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (sourceFilter !== 'all' && r.requesterType !== sourceFilter) return false;
      if (statusFilter === 'pending' && r.status !== 'submitted' && r.status !== 'approved') return false;
      if (statusFilter === 'active' && !['assigned', 'arrived', 'in_action'].includes(r.status)) return false;
      if (statusFilter === 'closed' && !['closed', 'rejected'].includes(r.status)) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.plate.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.pickupAddress.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, sourceFilter, search]);

  const handleSubmitOpsOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opsPlate.trim()) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/hub/towing/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: opsPlate.trim().toUpperCase(),
          serviceKey: opsService,
          pickupLat: 24.4945,
          pickupLng: 54.3695,
          pickupAddress: opsAddress.trim() || 'Operations Pinned Zone',
          dropoffAddress: opsDropoff.trim() || undefined,
          notes: opsNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit support order');
      onToast?.('ok', pickLang(lang, { en: `Support order ${data.request?.id} submitted & live-tracked.`, ar: `تم إرسال طلب الدعم ${data.request?.id} بنجاح.` }));
      setOpsPlate('');
      setOpsNotes('');
      setShowCreate(false);
      await loadQueue();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to submit support order');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignFromDetail = async (reqItem: TowingReq) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(reqItem.id)}/approve-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ truckId: selectedTruckId, etaMin: 12, actor: operatorName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      onToast?.('ok', pickLang(lang, { en: `Assigned ${data.truck?.name || selectedTruckId} to ${reqItem.plate}.`, ar: `تم إسناد وتوجيه ${data.truck?.nameAr || selectedTruckId}.` }));
      await loadQueue();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Dispatch failed');
    } finally {
      setBusy(false);
    }
  };

  const handleStageUpdate = async (reqId: string, status: 'arrived' | 'in_action' | 'closed' | 'rejected') => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(reqId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Update failed');
      onToast?.('ok', pickLang(lang, { en: `Request ${reqId} moved to ${status.replace(/_/g, ' ')}.`, ar: `تم تحديث حالة الطلب ${reqId}.` }));
      await loadQueue();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const badgeFor = (status: TowingStage) => {
    switch (status) {
      case 'submitted': return 'bg-amber-500 text-white';
      case 'approved': return 'bg-orange-500 text-white';
      case 'assigned': return 'bg-[#0054A6] text-white';
      case 'arrived': return 'bg-teal-600 text-white';
      case 'in_action': return 'bg-violet-600 text-white';
      case 'closed': return 'bg-emerald-600 text-white';
      default: return 'bg-rose-600 text-white';
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Icon3DTowingTruck className="w-10 h-10 shrink-0 drop-shadow-sm" />
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F2942] dark:text-white">
            {pickLang(lang, { en: 'Towing Requests', ar: 'طلبات القطر والونش' })}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{pickLang(lang, { en: 'New Ops Towing Request', ar: 'طلب قطر جديد (عمليات)' })}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: isAr ? 'بانتظار الاعتماد / الإسناد' : 'Pending / Approved', value: kpis.pending, icon: Clock, accent: 'text-amber-600' },
          { label: isAr ? 'قيد التنفيذ الميداني' : 'Active In-Field', value: kpis.active, icon: Navigation, accent: 'text-[#0054A6] dark:text-sky-400' },
          { label: isAr ? 'أسطول الونش المتاح' : 'Fleet Ready', value: `${kpis.availFleet} / ${kpis.totalFleet}`, icon: Truck, accent: 'text-emerald-600' },
          { label: isAr ? 'المغلقة والإيرادات' : 'Closed & Revenue', value: `AED ${kpis.revenue.toFixed(0)}`, icon: Wallet, accent: 'text-indigo-600 dark:text-indigo-400' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>{k.label}</span>
                <Icon className={`w-4 h-4 ${k.accent}`} />
              </div>
              <div className="mt-1.5 text-2xl font-black text-[#0F2942] dark:text-white">{k.value}</div>
            </div>
          );
        })}
      </div>

      {/* Create Operations Towing Request Drawer */}
      {showCreate && (
        <form
          onSubmit={handleSubmitOpsOrder}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border-2 border-[#0054A6]/30 shadow-sm space-y-3"
        >
          <div className="text-xs font-extrabold text-[#0054A6] dark:text-sky-400">
            {pickLang(lang, { en: 'Create Operations Support / Towing Request', ar: 'إنشاء طلب قطر / دعم من غرفة العمليات' })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              required
              value={opsPlate}
              onChange={(e) => setOpsPlate(e.target.value)}
              placeholder={isAr ? 'رقم اللوحة (AD 12 45891)' : 'Vehicle Plate (e.g. AD 12 45891)'}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            />
            <select
              value={opsService}
              onChange={(e) => setOpsService(e.target.value as any)}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="towing">{isAr ? 'قطر وونش مركبات' : 'Flatbed Towing'}</option>
              <option value="battery">{isAr ? 'شحن البطارية' : 'Battery Jump-Start'}</option>
              <option value="tire">{isAr ? 'تبديل إطار' : 'Flat Tire Change'}</option>
              <option value="fuel">{isAr ? 'تزويد وقود' : 'Emergency Fuel'}</option>
              <option value="lockout">{isAr ? 'فتح المركبة' : 'Lockout Unlock'}</option>
            </select>
            <select
              value={opsAddress}
              onChange={(e) => setOpsAddress(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="">{isAr ? 'من: اختر منطقة الاستلام' : 'From: Pickup Parking Area'}</option>
              {zones.map((z) => {
                const label = `${z.code || z.id} — ${z.name}`;
                return <option key={`from-${z.id}`} value={label}>{label}</option>;
              })}
              <option value="Abu Dhabi Corniche — Zone PZ_A1">Abu Dhabi Corniche — Zone PZ_A1</option>
            </select>
            <select
              value={opsDropoff}
              onChange={(e) => setOpsDropoff(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="">{isAr ? 'إلى: وجهة القطر / منطقة مواقف' : 'To: Drop-off Area / Impound Yard'}</option>
              {zones.map((z) => {
                const label = `${z.code || z.id} — ${z.name}`;
                return <option key={`to-${z.id}`} value={label}>{label}</option>;
              })}
              <option value="SAAED Recovery Impound Yard — Musaffah">SAAED Recovery Impound Yard — Musaffah</option>
              <option value="Nearest Authorized Service Center">Nearest Authorized Service Center</option>
            </select>
          </div>
          <input
            type="text"
            value={opsNotes}
            onChange={(e) => setOpsNotes(e.target.value)}
            placeholder={isAr ? 'ملاحظات تشغيلية...' : 'Operational notes...'}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 text-xs font-bold text-slate-500 cursor-pointer">
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer">
              {isAr ? 'إرسال للتتبع المباشر' : 'Submit & Track Live'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all' as const, en: `All (${requests.length})`, ar: `الكل (${requests.length})` },
            { id: 'pending' as const, en: `Pending (${kpis.pending})`, ar: `معلق (${kpis.pending})` },
            { id: 'active' as const, en: `Active (${kpis.active})`, ar: `نشط (${kpis.active})` },
            { id: 'closed' as const, en: `Closed (${kpis.closed})`, ar: `مغلق (${kpis.closed})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                statusFilter === f.id
                  ? 'bg-[#0054A6] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isAr ? f.ar : f.en}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-1 sm:flex-initial">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'بحث بالرقم أو اللوحة...' : 'Search ID, plate, customer...'}
              className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as any)}
            className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
          >
            <option value="all">{isAr ? 'جميع الجهات' : 'All Sources'}</option>
            <option value="public">{isAr ? 'الجمهور' : 'Public'}</option>
            <option value="operations">{isAr ? 'العمليات' : 'Operations'}</option>
          </select>
        </div>
      </div>

      {/* Responsive Grid of Towing Requests */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200/80 dark:border-slate-800 text-center space-y-2 text-slate-500">
          <Icon3DTowingTruck className="w-14 h-14 mx-auto opacity-60" />
          <div className="text-sm font-extrabold text-slate-700 dark:text-slate-300">
            {pickLang(lang, { en: 'No towing requests match this filter.', ar: 'لا توجد طلبات قطر مطابقة لهذا التصنيف.' })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((r) => {
            const stageIdx = SIX_STAGES.findIndex((s) => s.key === r.status);
            return (
              <motion.div
                key={r.id}
                layout
                whileHover={{ y: -2 }}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-[#0054A6]/40 transition-all flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs font-black text-slate-900 dark:text-white">{r.id}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10.5px] font-extrabold">
                        {r.plate}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold ${r.requesterType === 'operations' ? 'bg-indigo-100 text-indigo-800' : 'bg-sky-100 text-sky-800'}`}>
                        {r.requesterType === 'operations' ? (isAr ? 'العمليات' : 'Ops') : isAr ? 'الجمهور' : 'Public'}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${badgeFor(r.status)}`}>
                      {r.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                      {isAr ? r.serviceLabelAr : r.serviceLabel}
                    </div>
                    <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {r.totalAed > 0 ? `AED ${r.totalAed.toFixed(2)}` : isAr ? 'أمر عمليات' : 'Ops Order'}
                    </span>
                  </div>

                  {/* 6-Stage Mini Progress */}
                  {r.status !== 'rejected' && (
                    <div className="grid grid-cols-6 gap-1">
                      {SIX_STAGES.map((st, idx) => (
                        <div key={st.key} className="space-y-0.5">
                          <div className={`h-1.5 rounded-full ${stageIdx === idx ? 'bg-[#0054A6] animate-pulse' : stageIdx > idx ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
                          <div className="text-[8.5px] font-bold text-center text-slate-400 truncate">{isAr ? st.ar : st.en}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span className="truncate">{r.pickupAddress}</span>
                  </div>

                  {r.assignedTruckName && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 truncate">
                      {r.assignedTruckId} · {r.assignedTruckName} ({r.assignedDriverName})
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10.5px] text-slate-500 truncate">{r.customerName}</span>
                    {typeof r.rating === 'number' && r.rating > 0 && (
                      <span
                        title={r.ratingComment || `${r.rating}/5`}
                        className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 text-[10px] font-black tabular-nums"
                      >
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {r.rating}/5
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailReq(r)}
                    className="px-3 py-1.5 rounded-xl bg-[#0054A6]/10 hover:bg-[#0054A6] text-[#0054A6] hover:text-white dark:text-sky-300 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'View Details', ar: 'التفاصيل' })}</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Detailed Towing Request Modal */}
      {detailReq &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[1440] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4" onClick={() => setDetailReq(null)}>
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Icon3DTowingTruck className="w-9 h-9" />
                  <div>
                    <div className="font-mono text-xs font-black">{detailReq.id} · {detailReq.plate}</div>
                    <div className="text-xs text-sky-100">{isAr ? detailReq.serviceLabelAr : detailReq.serviceLabel}</div>
                  </div>
                </div>
                <button type="button" onClick={() => setDetailReq(null)} className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-6 gap-1">
                  {SIX_STAGES.map((st, idx) => {
                    const idxNow = SIX_STAGES.findIndex((s) => s.key === detailReq.status);
                    return (
                      <div key={st.key} className={`p-1.5 rounded-lg text-center text-[10px] font-extrabold border ${idxNow === idx ? 'bg-[#0054A6] text-white border-[#0054A6]' : idxNow > idx ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                        {idx + 1}. {isAr ? st.ar : st.en}
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase text-slate-400">{isAr ? 'الموقع' : 'Pickup Location'}</div>
                    <div className="font-bold">{detailReq.pickupAddress}</div>
                    <a href={`https://www.google.com/maps?q=${detailReq.pickupLat},${detailReq.pickupLng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#0054A6] font-extrabold pt-1">
                      <ExternalLink className="w-3.5 h-3.5" /> Google Maps
                    </a>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase text-emerald-700">{isAr ? 'الرسوم والدفع' : 'Payment'}</div>
                    <div className="text-base font-black font-mono text-emerald-800 dark:text-emerald-300">
                      {detailReq.totalAed > 0 ? `AED ${detailReq.totalAed.toFixed(2)}` : isAr ? 'أمر عمليات' : 'Operations Order'}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{detailReq.paymentMethod}</div>
                  </div>
                </div>

                {detailReq.assignedTruckName && (
                  <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-[#0054A6] dark:text-sky-300">{detailReq.assignedTruckId} · {detailReq.assignedTruckName}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">{detailReq.assignedDriverName} · ETA {detailReq.etaMin ?? 12}m</div>
                    </div>
                    {detailReq.assignedDriverPhone && (
                      <a href={`tel:${detailReq.assignedDriverPhone}`} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> Call
                      </a>
                    )}
                  </div>
                )}

                {(detailReq.status === 'submitted' || detailReq.status === 'approved') && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select value={selectedTruckId} onChange={(e) => setSelectedTruckId(e.target.value)} className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold">
                      {fleet.map((f) => (
                        <option key={f.id} value={f.id}>{f.id} · {isAr ? f.nameAr : f.name} ({f.status})</option>
                      ))}
                    </select>
                    <button type="button" disabled={busy} onClick={() => void handleAssignFromDetail(detailReq)} className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {isAr ? 'اعتماد وإسناد' : 'Approve & Assign'}
                    </button>
                  </div>
                )}

                {detailReq.status === 'closed' && (
                  <div className="p-3 rounded-xl border border-amber-200/90 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        {isAr ? 'تقييم العميل' : 'Customer Rating'}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        {detailReq.rating
                          ? detailReq.ratingComment || (isAr ? 'تم التقييم من قبل العميل' : 'Rated by customer')
                          : isAr
                            ? 'بانتظار تقييم العميل'
                            : 'Awaiting customer rating'}
                      </div>
                    </div>
                    {detailReq.rating ? (
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700 shrink-0">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${s <= (detailReq.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`}
                          />
                        ))}
                        <span className="ms-1 font-mono text-[11px] font-black text-amber-700 dark:text-amber-300">
                          {detailReq.rating}/5
                        </span>
                      </div>
                    ) : null}
                  </div>
                )}

                {['assigned', 'arrived', 'in_action'].includes(detailReq.status) && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button type="button" disabled={busy || detailReq.status === 'arrived'} onClick={() => void handleStageUpdate(detailReq.id, 'arrived')} className="h-9 rounded-xl bg-teal-600 text-white font-extrabold cursor-pointer disabled:opacity-45">4. {isAr ? 'وصول' : 'Arrived'}</button>
                    <button type="button" disabled={busy || detailReq.status === 'in_action'} onClick={() => void handleStageUpdate(detailReq.id, 'in_action')} className="h-9 rounded-xl bg-violet-600 text-white font-extrabold cursor-pointer disabled:opacity-45">5. {isAr ? 'إجراء' : 'In Action'}</button>
                    <button type="button" disabled={busy} onClick={() => void handleStageUpdate(detailReq.id, 'closed')} className="h-9 rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer">6. {isAr ? 'إغلاق' : 'Close'}</button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
