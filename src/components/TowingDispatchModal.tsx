import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, MapPin, Navigation, Plus, RefreshCw, Truck, X } from 'lucide-react';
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
  totalAed: number;
  paymentMethod: string;
  status: TowingStage;
  assignedTruckId?: string | null;
  assignedTruckName?: string | null;
  assignedDriverName?: string | null;
  etaMin?: number | null;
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

export function TowingDispatchModal({
  open,
  onClose,
  lang,
  operatorName,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  lang: Language;
  operatorName: string;
  onToast?: (tone: 'ok' | 'err', msg: string) => void;
}) {
  const isAr = lang === 'ar';
  const [requests, setRequests] = useState<TowingReq[]>([]);
  const [fleet, setFleet] = useState<TowingTruck[]>([]);
  const [selectedTruckByReq, setSelectedTruckByReq] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showOpsCreate, setShowOpsCreate] = useState(false);
  const [opsPlate, setOpsPlate] = useState('');
  const [opsService, setOpsService] = useState<'towing' | 'battery' | 'tire' | 'fuel' | 'lockout'>('towing');
  const [opsAddress, setOpsAddress] = useState('Abu Dhabi Corniche — Zone PZ_A1');
  const [opsNotes, setOpsNotes] = useState('');

  const loadQueue = async () => {
    try {
      const res = await authFetch('/api/towing/requests');
      const data = await res.json();
      if (Array.isArray(data.requests)) setRequests(data.requests);
      if (Array.isArray(data.fleet)) setFleet(data.fleet);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadQueue();
    const t = window.setInterval(() => void loadQueue(), 5000);
    return () => window.clearInterval(t);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmitOpsOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opsPlate.trim()) return;
    setBusyId('create');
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
          notes: opsNotes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to submit support order');
      onToast?.(
        'ok',
        pickLang(lang, {
          en: `Operations support request ${data.request?.id} submitted & live-tracked!`,
          ar: `تم إرسال طلب دعم العمليات ${data.request?.id} ويمكن تتبعه مباشرة!`,
        })
      );
      setOpsPlate('');
      setOpsNotes('');
      setShowOpsCreate(false);
      await loadQueue();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to create support request');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveDispatch = async (reqItem: TowingReq) => {
    const truckId = selectedTruckByReq[reqItem.id] || fleet.find((f) => f.status === 'available')?.id || fleet[0]?.id;
    setBusyId(reqItem.id);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(reqItem.id)}/approve-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ truckId, etaMin: 12, actor: operatorName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      onToast?.(
        'ok',
        pickLang(lang, {
          en: `Assigned ${data.truck?.name || truckId} to ${reqItem.plate}.`,
          ar: `تم إسناد وتوجيه ${data.truck?.nameAr || truckId} للمركبة ${reqItem.plate}.`,
        })
      );
      await loadQueue();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to dispatch truck');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateStatus = async (reqId: string, status: 'arrived' | 'in_action' | 'closed' | 'rejected') => {
    setBusyId(reqId);
    try {
      const res = await authFetch(`/api/hub/towing/${encodeURIComponent(reqId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Update failed');
      await loadQueue();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to update status');
    } finally {
      setBusyId(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1420] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-2xl max-h-[88dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="shrink-0 px-5 py-3.5 bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon3DTowingTruck className="w-10 h-10 shrink-0 drop-shadow-sm" />
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                {pickLang(lang, { en: '6-STAGE SUPPORT & TOWING LIFECYCLE', ar: 'دورة حياة طلبات الدعم والسحب (6 مراحل)' })}
              </div>
              <h2 className="text-sm sm:text-base font-extrabold">
                {pickLang(lang, { en: 'Operations & Public Towing Tracker', ar: 'متابعة وتقديم طلبات الدعم والسحب' })}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowOpsCreate((s) => !s)}
              className="h-8 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{pickLang(lang, { en: 'New Ops Request', ar: 'طلب دعم جديد' })}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0">
          {/* Operations New Support Request Form */}
          {showOpsCreate && (
            <form
              onSubmit={handleSubmitOpsOrder}
              className="p-4 rounded-2xl bg-sky-50/90 dark:bg-sky-950/30 border border-[#0054A6]/30 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-[#0054A6] dark:text-sky-300">
                {pickLang(lang, { en: 'Submit Support / Towing Request (Operations)', ar: 'تقديم طلب دعم / سحب جديد من العمليات' })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={opsPlate}
                  onChange={(e) => setOpsPlate(e.target.value)}
                  placeholder={pickLang(lang, { en: 'Vehicle Plate (e.g. AD 12 45891)', ar: 'رقم اللوحة (مثال: AD 12 45891)' })}
                  className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                />
                <select
                  value={opsService}
                  onChange={(e) => setOpsService(e.target.value as any)}
                  className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  <option value="towing">{isAr ? 'سحب وونش مركبات' : 'Flatbed Towing & Recovery'}</option>
                  <option value="battery">{isAr ? 'شحن البطارية' : 'Battery Jump-Start'}</option>
                  <option value="tire">{isAr ? 'تبديل إطار' : 'Flat Tire Change'}</option>
                  <option value="fuel">{isAr ? 'تزويد وقود' : 'Emergency Fuel'}</option>
                  <option value="lockout">{isAr ? 'فتح المركبة' : 'Lockout Unlock'}</option>
                </select>
              </div>
              <input
                type="text"
                value={opsAddress}
                onChange={(e) => setOpsAddress(e.target.value)}
                placeholder={pickLang(lang, { en: 'Pickup Location / Zone', ar: 'موقع الاستلام / المنطقة' })}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                type="text"
                value={opsNotes}
                onChange={(e) => setOpsNotes(e.target.value)}
                placeholder={pickLang(lang, { en: 'Operational reason / notes...', ar: 'سبب الطلب / ملاحظات...' })}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowOpsCreate(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create'}
                  className="px-4 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'إرسال الطلب للتتبع' : 'Submit & Track Live'}
                </button>
              </div>
            </form>
          )}

          {requests.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-slate-500">
              <Truck className="w-10 h-10 mx-auto text-slate-300" />
              <div className="text-sm font-bold">
                {pickLang(lang, { en: 'No support or towing requests yet.', ar: 'لا توجد طلبات دعم أو سحب حالياً.' })}
              </div>
            </div>
          ) : (
            requests.map((r) => {
              const stageIdx = SIX_STAGES.findIndex((s) => s.key === r.status);
              return (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-black">{r.id}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-extrabold">
                        {r.plate}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                          r.requesterType === 'operations'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {r.requesterType === 'operations' ? (isAr ? 'العمليات' : 'Operations') : isAr ? 'الجمهور' : 'Public'}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0054A6] text-white text-[10.5px] font-extrabold uppercase">
                      {r.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {/* 6-Stage Mini Progress Bar */}
                  {r.status !== 'rejected' && (
                    <div className="grid grid-cols-6 gap-1">
                      {SIX_STAGES.map((st, idx) => (
                        <div key={st.key} className="space-y-0.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              stageIdx === idx
                                ? 'bg-[#0054A6] animate-pulse'
                                : stageIdx > idx
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-200 dark:bg-slate-700'
                            }`}
                          />
                          <div className="text-[9px] font-bold text-center text-slate-500 truncate">
                            {isAr ? st.ar : st.en}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="truncate inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      {r.pickupAddress}
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${r.pickupLat},${r.pickupLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0054A6] font-extrabold inline-flex items-center gap-1 shrink-0"
                    >
                      <Navigation className="w-3 h-3" />
                      Maps
                    </a>
                  </div>

                  {(r.status === 'submitted' || r.status === 'approved') && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <select
                        value={selectedTruckByReq[r.id] || fleet.find((f) => f.status === 'available')?.id || fleet[0]?.id || ''}
                        onChange={(e) => setSelectedTruckByReq((prev) => ({ ...prev, [r.id]: e.target.value }))}
                        className="flex-1 min-w-[180px] h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      >
                        {fleet.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.id} · {isAr ? f.nameAr : f.name} ({f.status})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void handleApproveDispatch(r)}
                        className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'اعتماد وإسناد' : 'Approve & Assign'}</span>
                      </button>
                    </div>
                  )}

                  {['assigned', 'arrived', 'in_action'].includes(r.status) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={busyId === r.id || r.status === 'arrived'}
                        onClick={() => void handleUpdateStatus(r.id, 'arrived')}
                        className="px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        4. {isAr ? 'وصول' : 'Arrived'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id || r.status === 'in_action'}
                        onClick={() => void handleUpdateStatus(r.id, 'in_action')}
                        className="px-2.5 py-1.5 rounded-lg bg-violet-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        5. {isAr ? 'إجراء' : 'In Action'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void handleUpdateStatus(r.id, 'closed')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        6. {isAr ? 'إغلاق' : 'Close'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
