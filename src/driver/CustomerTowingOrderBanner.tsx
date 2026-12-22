import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, MapPin, Navigation, Phone, Truck, Wrench, X } from 'lucide-react';
import { Icon3DTowingTruck } from '../components/Rich3DIcons';

interface LiveTowingOrder {
  id: string;
  driverId: string;
  plate: string;
  serviceLabel: string;
  serviceLabelAr: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  totalAed: number;
  status: 'submitted' | 'approved' | 'assigned' | 'arrived' | 'in_action' | 'closed' | 'rejected';
  assignedTruckId?: string | null;
  assignedTruckName?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhone?: string | null;
  dispatchNote?: string | null;
  actionSummary?: string | null;
  etaMin?: number | null;
  updatedAt: string;
}

const DISMISSED_KEY = 'saaed_dismissed_towing_order_ids_v1';

function getDismissedIds(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function addDismissedId(id: string): void {
  try {
    const list = Array.from(new Set([...getDismissedIds(), id])).slice(-25);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function CustomerTowingOrderBanner({
  driverId,
  isAr,
  onOpenFullTracker,
}: {
  driverId: string;
  isAr: boolean;
  onOpenFullTracker: () => void;
}) {
  const [order, setOrder] = useState<LiveTowingOrder | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => getDismissedIds());

  useEffect(() => {
    if (!driverId) return;
    let active = true;
    const fetchLatest = async () => {
      try {
        const res = await fetch(`/api/towing/requests?driverId=${encodeURIComponent(driverId)}`);
        const data = await res.json();
        if (!active || !Array.isArray(data?.requests)) return;
        const list: LiveTowingOrder[] = data.requests;
        const activeOrder = list.find((r) => !['closed', 'rejected'].includes(r.status));
        if (activeOrder) {
          setOrder(activeOrder);
          return;
        }
        const latestFinished = list[0];
        if (latestFinished && !getDismissedIds().includes(latestFinished.id)) {
          setOrder(latestFinished);
        } else {
          setOrder(null);
        }
      } catch {
        // non-blocking
      }
    };
    void fetchLatest();
    const timer = window.setInterval(() => void fetchLatest(), 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [driverId, dismissedIds]);

  if (!order) return null;

  const stages = [
    { key: 'submitted', en: 'Submitted', ar: 'تقديم' },
    { key: 'approved', en: 'Approved', ar: 'اعتماد' },
    { key: 'assigned', en: 'Assigned', ar: 'إسناد' },
    { key: 'arrived', en: 'Arrived', ar: 'وصول' },
    { key: 'in_action', en: 'Action', ar: 'إجراء' },
    { key: 'closed', en: 'Closed', ar: 'إغلاق' },
  ];
  const stageIdx = stages.findIndex((s) => s.key === order.status);
  const isFinished = order.status === 'closed' || order.status === 'rejected';

  const statusHeadline =
    order.status === 'submitted'
      ? isAr ? 'تم تقديم الطلب · بانتظار اعتماد مدير السحب' : 'Submitted · Awaiting Towing Manager Approval'
      : order.status === 'approved'
        ? isAr ? 'تم اعتماد الطلب · جاري إسناد مركبة الونش' : 'Approved · Assigning Nearest Towing Vehicle'
        : order.status === 'assigned'
          ? isAr ? `تم إسناد الونش · الوصول خلال ${order.etaMin ?? 12} د` : `Truck Assigned · En Route (ETA ${order.etaMin ?? 12}m)`
          : order.status === 'arrived'
            ? isAr ? 'وصلت مركبة الونش إلى موقعك' : 'Towing Vehicle Arrived at Your Location'
            : order.status === 'in_action'
              ? isAr ? 'جاري تنفيذ خدمة السحب في الموقع' : 'Recovery Action In Progress On Site'
              : order.status === 'closed'
                ? isAr ? 'تم إغلاق وإنهاء خدمة السحب بنجاح ✓' : 'Support Order Closed & Completed ✓'
                : isAr ? 'تم رفض الطلب وإرجاع الرسوم' : 'Request Declined · Refund Initiated';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border p-3.5 shadow-sm space-y-2.5 transition-all ${
        order.status === 'closed'
          ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800'
          : order.status === 'rejected'
            ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800'
            : order.status === 'submitted' || order.status === 'approved'
              ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
              : 'bg-sky-50/95 dark:bg-sky-950/35 border-[#0054A6]/40 dark:border-sky-800'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="shrink-0">
            {order.status === 'closed' ? (
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            ) : order.status === 'in_action' ? (
              <div className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-xs animate-pulse">
                <Wrench className="w-5 h-5" />
              </div>
            ) : (
              <Icon3DTowingTruck className="w-10 h-10 drop-shadow-sm" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#0054A6] dark:text-sky-400">
                {isAr ? 'تتبع طلب الدعم المباشر' : 'LIVE SUPPORT & TOWING TRACKER'}
              </span>
              <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                {order.id}
              </span>
            </div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug mt-0.5">
              {statusHeadline}
            </div>
          </div>
        </div>
        {isFinished && (
          <button
            type="button"
            onClick={() => {
              addDismissedId(order.id);
              setDismissedIds(getDismissedIds());
              setOrder(null);
            }}
            className="w-7 h-7 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/10 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 6-Stage Animated Progress Bar */}
      {order.status !== 'rejected' && (
        <div className="grid grid-cols-6 gap-1">
          {stages.map((st, idx) => {
            const done = stageIdx >= idx;
            const current = stageIdx === idx;
            return (
              <div key={st.key} className="space-y-1">
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    current
                      ? 'bg-[#0054A6] animate-pulse'
                      : done
                        ? 'bg-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
                <div
                  className={`text-[9px] font-extrabold text-center truncate ${
                    current
                      ? 'text-[#0054A6] dark:text-sky-300'
                      : done
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400'
                  }`}
                >
                  {isAr ? st.ar : st.en}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {order.assignedTruckName && (
        <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="font-extrabold text-slate-900 dark:text-white truncate">
              {order.assignedTruckId} · {order.assignedTruckName}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              {isAr ? 'السائق:' : 'Driver:'} <b>{order.assignedDriverName}</b> · {order.plate}
            </div>
            {(order.actionSummary || order.dispatchNote) && (
              <div className="text-[10.5px] text-[#0054A6] dark:text-sky-400 mt-0.5 truncate">
                {order.actionSummary || order.dispatchNote}
              </div>
            )}
          </div>
          {order.assignedDriverPhone && (
            <a
              href={`tel:${order.assignedDriverPhone}`}
              className="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{isAr ? 'اتصال' : 'Call'}</span>
            </a>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-600 dark:text-slate-300 truncate inline-flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          <span className="truncate">{order.pickupAddress}</span>
        </span>
        <button
          type="button"
          onClick={onOpenFullTracker}
          className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
        >
          <Navigation className="w-3 h-3" />
          <span>{isAr ? 'تفاصيل التتبع' : 'Track Order'}</span>
        </button>
      </div>
    </motion.section>
  );
}
