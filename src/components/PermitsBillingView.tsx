import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  DollarSign,
  FileCheck2,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import type { InspectionCase, ParkingHubState, PaymentPermitRecord } from '../types/parkingHub';
import { UaeLicensePlate } from './UaePlateAndDossier';
import { PaidPlatesRegisterTab } from './PaidPlatesRegisterTab';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { getShortProcedureBadge } from '../data/abuDhabiViolations2017';
import { authFetch } from '../utils/authClient';

interface PermitsBillingViewProps {
  state: ParkingHubState;
  lang: Language;
  operatorName: string;
  onUpsertPermit: (payload: {
    plate: string;
    type: PaymentPermitRecord['type'];
    zoneId: string;
    validUntil?: string;
    status: 'active' | 'expired';
    actor: string;
  }) => Promise<void>;
  onSettleCase: (payload: {
    caseId: string;
    mode: 'paid_early' | 'paid_full' | 'waived';
    actor: string;
  }) => Promise<void>;
  onOpenCase: (caseId: string) => void;
  onOpenConfigurator: () => void;
  onRefreshState?: () => Promise<void>;
}

type BillingTab = 'permits' | 'citations' | 'paid_register' | 'tariffs';

export function PermitsBillingView({
  state,
  lang,
  operatorName,
  onUpsertPermit,
  onSettleCase,
  onOpenCase,
  onOpenConfigurator,
  onRefreshState,
}: PermitsBillingViewProps) {
  const isRtl = isRtlLanguage(lang);
  const activeCfg = useMemo(
    () => state.configs.find((c) => c.id === state.activeConfigId) || state.configs[0],
    [state.configs, state.activeConfigId]
  );

  const [tab, setTab] = useState<BillingTab>('citations');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [citationPage, setCitationPage] = useState(1);
  const CITATIONS_PER_PAGE = 9;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refundBusyId, setRefundBusyId] = useState<string | null>(null);
  const [refundNotice, setRefundNotice] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [reviewDraft, setReviewDraft] = useState<{
    permit: PaymentPermitRecord;
    decision: 'return' | 'reject';
    reason: string;
  } | null>(null);

  const isSafeAttachmentUrl = (url: string) =>
    /^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(url);

  const handleReviewPermit = async (
    permit: PaymentPermitRecord,
    decision: 'approve' | 'return' | 'reject',
    reason?: string
  ) => {
    const key = permit.id || permit.referenceId || permit.plate;
    if ((decision === 'return' || decision === 'reject') && (!reason || reason.trim().length < 3)) {
      setReviewNotice(
        pickLang(lang, {
          en: 'Please provide a reason (at least 3 characters) before returning or rejecting.',
          ar: 'يرجى إدخال سبب لا يقل عن 3 أحرف قبل الإعادة أو الرفض.',
          ur: 'واپس یا مسترد کرنے سے پہلے کم از کم 3 حروف کی وجہ درج کریں۔',
          ru: 'Укажите причину (минимум 3 символа).',
        })
      );
      return;
    }
    setBusyId(`review-${key}`);
    setReviewNotice(null);
    try {
      const res = await authFetch(`/api/hub/permits/${encodeURIComponent(key)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          notes: reason?.trim() || undefined,
          reason: reason?.trim() || undefined,
          actor: operatorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Permit review failed (HTTP ${res.status})`);
      setReviewDraft(null);
      setReviewNotice(
        `${permit.referenceId || permit.plate}: ${
          decision === 'approve'
            ? pickLang(lang, { en: 'Approved & Activated', ar: 'تم الاعتماد والتفعيل', ur: 'منظور', ru: 'Одобрено' })
            : decision === 'return'
              ? pickLang(lang, { en: 'Returned for completion', ar: 'أُعيد لاستكمال المتطلبات', ur: 'واپس کیا گیا', ru: 'Возвращено' })
              : pickLang(lang, { en: 'Rejected', ar: 'مرفوض', ur: 'مسترد', ru: 'Отклонено' })
        }`
      );
      await onRefreshState?.();
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : 'Unable to review permit');
    } finally {
      setBusyId(null);
    }
  };

  const handleRefundReceipt = async (receiptId: string) => {
    setRefundBusyId(receiptId);
    setRefundNotice(null);
    try {
      const res = await authFetch(`/api/hub/receipts/${encodeURIComponent(receiptId)}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: operatorName, reason: 'Billing desk refund approved' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Refund failed');
      setRefundNotice(
        `Refunded ${data.receipt?.referenceCode}${data.refundRef ? ` · ${data.refundRef}` : ''} (AED ${Number(data.receipt?.totalAed || 0).toFixed(2)})${
          data.walletCreditedAed > 0 ? ' · Credited to ParkPay Wallet' : ''
        }`
      );
      await onRefreshState?.();
    } catch (err) {
      setRefundNotice(err instanceof Error ? err.message : 'Unable to refund receipt');
    } finally {
      setRefundBusyId(null);
    }
  };

  // Issue / Renew Permit Modal State
  const [showPermitModal, setShowPermitModal] = useState(false);
  const [plateInput, setPlateInput] = useState('AD 14 73402');
  const [permitType, setPermitType] = useState<PaymentPermitRecord['type']>('Active Session');
  const [permitZone, setPermitZone] = useState<string>(state.zones[0]?.id || 'PZ_A1');
  const [durationPreset, setDurationPreset] = useState<'2h' | '4h' | '30d' | '365d'>('4h');

  // Receipt Preview Modal State
  const [receiptCase, setReceiptCase] = useState<InspectionCase | null>(null);

  useEffect(() => {
    if (!showPermitModal && !receiptCase) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPermitModal(false);
        setReceiptCase(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPermitModal, receiptCase]);

  const earlyDiscountPct = activeCfg?.fines.earlyPaymentDiscountPct ?? 35;

  const citationCases = useMemo(() => {
    const q = search.trim().toUpperCase();
    return state.cases
      .filter((c) => c.stage === 'confirmed' || c.stage === 'awaiting_review' || Boolean(c.settlementStatus))
      .filter((c) => (zoneFilter === 'ALL' ? true : c.zoneId === zoneFilter))
      .filter(
        (c) =>
          !q ||
          c.id.toUpperCase().includes(q) ||
          c.plate.toUpperCase().includes(q) ||
          c.spaceId.toUpperCase().includes(q)
      );
  }, [state.cases, search, zoneFilter]);

  const totalCitationPages = Math.max(1, Math.ceil(citationCases.length / CITATIONS_PER_PAGE));
  const safeCitationPage = Math.min(citationPage, totalCitationPages);
  const paginatedCitationCases = useMemo(() => {
    const start = (safeCitationPage - 1) * CITATIONS_PER_PAGE;
    return citationCases.slice(start, start + CITATIONS_PER_PAGE);
  }, [citationCases, safeCitationPage]);

  const filteredPermits = useMemo(() => {
    const q = search.trim().toUpperCase();
    return state.paymentsPermits
      .filter((p) => (zoneFilter === 'ALL' ? true : p.zoneId === zoneFilter))
      .filter((p) => (typeFilter === 'ALL' ? true : p.type === typeFilter))
      .filter(
        (p) =>
          !q ||
          p.plate.toUpperCase().includes(q) ||
          p.type.toUpperCase().includes(q) ||
          (p.referenceId || '').toUpperCase().includes(q)
      );
  }, [state.paymentsPermits, search, zoneFilter, typeFilter]);

  const stats = useMemo(() => {
    const activePermits = state.paymentsPermits.filter((p) => p.status === 'active').length;
    const pendingPermits = state.paymentsPermits.filter((p) => p.status === 'pending_review').length;
    const unpaidCitations = state.cases.filter(
      (c) =>
        (c.stage === 'confirmed' || c.stage === 'awaiting_review') &&
        (!c.settlementStatus || c.settlementStatus === 'unpaid')
    );
    const unpaidSumAed = unpaidCitations.reduce((acc, c) => acc + (c.fineAed || 150), 0);
    const settledSumAed = state.cases.reduce(
      (acc, c) =>
        acc +
        (c.settledAmountAed && (c.settlementStatus === 'paid_early' || c.settlementStatus === 'paid_full')
          ? c.settledAmountAed
          : 0),
      0
    );
    return {
      activePermits,
      pendingPermits,
      unpaidCount: unpaidCitations.length,
      unpaidSumAed,
      settledSumAed,
    };
  }, [state.paymentsPermits, state.cases]);

  const handleIssuePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plateInput.trim()) return;
    setBusyId('permit-submit');
    const hoursMap = { '2h': 2, '4h': 4, '30d': 24 * 30, '365d': 24 * 365 };
    const validUntil = new Date(Date.now() + hoursMap[durationPreset] * 3600_000).toISOString();
    try {
      await onUpsertPermit({
        plate: plateInput.trim().toUpperCase(),
        type: permitType,
        zoneId: permitZone,
        validUntil,
        status: 'active',
        actor: operatorName,
      });
      setShowPermitModal(false);
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePermitStatus = async (record: PaymentPermitRecord) => {
    setBusyId(record.plate);
    try {
      await onUpsertPermit({
        plate: record.plate,
        type: record.type,
        zoneId: record.zoneId,
        validUntil:
          record.status === 'expired'
            ? new Date(Date.now() + 30 * 24 * 3600_000).toISOString()
            : record.validUntil,
        status: record.status === 'active' ? 'expired' : 'active',
        actor: operatorName,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSettle = async (caseId: string, mode: 'paid_early' | 'paid_full' | 'waived') => {
    setBusyId(`${caseId}-${mode}`);
    try {
      await onSettleCase({ caseId, mode, actor: operatorName });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4 pb-6">
      {/* Top Revenue, Permits & Citation KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/75 via-white/90 to-teal-300/65 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-teal-500/40 shadow-2xs"
        >
          <div className="h-full bg-white/92 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
              <span>
                {pickLang(lang, {
                  en: 'Daily Parking & Fine Revenue',
                  ar: 'الإيراد اليومي والمخالفات المحصلة',
                  ur: 'یومیہ پارکنگ اور جرمانہ آمدنی',
                  ru: 'Дневная выручка и сборы',
                })}
              </span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              AED {state.analytics.dailyRevenueAed.toLocaleString()}
            </div>
            <div className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {pickLang(lang, { en: 'Settled fines:', ar: 'غرامات محصلة:', ur: 'وصول جرمانہ:', ru: 'Оплачено штрафов:' })}{' '}
              AED {stats.settledSumAed.toLocaleString()}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.04 }}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-white/90 to-indigo-300/65 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-2xs"
        >
          <div className="h-full bg-white/92 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
              <span>
                {pickLang(lang, {
                  en: 'Active Permits & Sessions',
                  ar: 'التصاريح والجلسات النشطة',
                  ur: 'فعال پرمٹس اور سیشنز',
                  ru: 'Активные пропуска и сессии',
                })}
              </span>
              <BadgeCheck className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {stats.activePermits} / {state.paymentsPermits.length}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {stats.pendingPermits > 0 ? (
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  {stats.pendingPermits}{' '}
                  {pickLang(lang, {
                    en: 'pending review',
                    ar: 'قيد المراجعة',
                    ur: 'زیر جائزہ',
                    ru: 'на проверке',
                  })}
                </span>
              ) : (
                pickLang(lang, {
                  en: 'Resident, Company, POD & EV Passes',
                  ar: 'تصاريح مقيمين، شركات، همم، وEV',
                  ur: 'رہائشی، کمپنی، POD اور EV پاس',
                  ru: 'Резиденты, компании, МГН и EV',
                })
              )}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.08 }}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-rose-300/80 via-white/90 to-amber-300/65 dark:from-rose-500/45 dark:via-slate-700/80 dark:to-amber-500/40 shadow-2xs"
        >
          <div className="h-full bg-white/92 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
              <span>
                {pickLang(lang, {
                  en: 'Receivable Citations',
                  ar: 'مخالفات قيد التحصيل',
                  ur: 'واجب الادا جرمانے',
                  ru: 'К оплате по нарушениям',
                })}
              </span>
              <ShieldAlert className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              AED {stats.unpaidSumAed.toLocaleString()}
            </div>
            <div className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {stats.unpaidCount}{' '}
              {pickLang(lang, { en: 'unpaid violations', ar: 'مخالفات غير مسددة', ur: 'غیر ادا شدہ', ru: 'неоплач. дел' })} · -{earlyDiscountPct}%{' '}
              {pickLang(lang, { en: 'early', ar: 'مبكر', ur: 'رعایت', ru: 'скидка' })}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.12 }}
          onClick={onOpenConfigurator}
          className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-indigo-300/75 via-white/90 to-sky-300/65 dark:from-indigo-500/45 dark:via-slate-700/80 dark:to-sky-500/40 shadow-2xs cursor-pointer transition-transform hover:-translate-y-0.5"
        >
          <div className="h-full bg-white/92 dark:bg-[#111827]/92 backdrop-blur-xl rounded-2xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
              <span>
                {pickLang(lang, {
                  en: 'Active Rate Policy',
                  ar: 'سياسة التسعير النشطة',
                  ur: 'فعال ریٹ پالیسی',
                  ru: 'Активная политика',
                })}
              </span>
              <SlidersHorizontal className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
            </div>
            <div className="mt-1 font-mono text-sm font-extrabold text-[#0054A6] dark:text-sky-300 truncate">
              {state.activeConfigId}
            </div>
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 truncate">
              {activeCfg?.name} · VAT {activeCfg?.operations.vatPct ?? 5}%
            </div>
          </div>
        </motion.div>
      </div>

      {/* Main Toolbar: Mode Switcher + Search + Zone Filter + Issue Permit CTA */}
      <div className="p-[1.5px] rounded-[22px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-emerald-500/35 shadow-sm">
        <div className="rounded-[20.5px] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-2xl p-3.5 sm:p-4 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Sub-Tabs */}
            <div className="grid grid-cols-2 sm:inline-flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setTab('citations')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  tab === 'citations'
                    ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {pickLang(lang, { en: 'Citations', ar: 'المخالفات والسداد', ur: 'جرمانے', ru: 'Штрафы' })}
                </span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                  {citationCases.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('permits')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  tab === 'permits'
                    ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Ticket className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {pickLang(lang, { en: 'Permits & Passes', ar: 'التصاريح والبطاقات', ur: 'پرمٹس', ru: 'Пропуска' })}
                </span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                  {state.paymentsPermits.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('paid_register')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  tab === 'paid_register'
                    ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {pickLang(lang, { en: 'Paid Register', ar: 'سجل الدفع', ur: 'ادائیگی رجسٹر', ru: 'Реестр оплат' })}
                </span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                  {(state.paidPlates || []).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('tariffs')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  tab === 'tariffs'
                    ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {pickLang(lang, { en: 'Live Tariffs', ar: 'التعرفة الحية', ur: 'لائیو ٹیرف', ru: 'Тарифы' })}
                </span>
              </button>
            </div>

            {/* Search + Filter + Issue New Permit Button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={pickLang(lang, {
                    en: 'Search plate or case ID...',
                    ar: 'ابحث باللوحة أو رقم المخالفة...',
                    ur: 'نمبر پلیٹ یا کیس تلاش کریں...',
                    ru: 'Поиск номера или дела...',
                  })}
                  className="w-full ps-8 pe-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                />
              </div>

              <div className="relative">
                <select
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  aria-label="Filter Zone"
                  className="appearance-none ps-3 pe-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                >
                  <option value="ALL">
                    {pickLang(lang, { en: 'All Zones', ar: 'كل المناطق', ur: 'تمام زونز', ru: 'Все зоны' })}
                  </option>
                  {state.zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.code} · {z.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
              </div>

            </div>
          </div>

          <AnimatePresence mode="wait">
            {/* TAB 1: CITATIONS & FINE SETTLEMENT */}
            {tab === 'citations' && (
              <motion.div
                key="tab-citations"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-2.5"
              >
                {citationCases.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {pickLang(lang, {
                      en: 'No matching violations or citations found for this filter.',
                      ar: 'لا توجد مخالفات تطابق هذا الفلتر حالياً.',
                      ur: 'اس فلٹر کے لیے کوئی جرمانہ نہیں ملا۔',
                      ru: 'Нарушений по выбранному фильтру не найдено.',
                    })}
                  </div>
                ) : (
                  <>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {paginatedCitationCases.map((c) => {
                      const baseFine = c.fineAed || activeCfg?.fines.nonPaymentAed || 150;
                      const earlyAmount = Math.round(baseFine * (1 - earlyDiscountPct / 100));
                      const settled = c.settlementStatus && c.settlementStatus !== 'unpaid';
                      return (
                        <div
                          key={c.id}
                          className={`p-[1.5px] rounded-2xl ${
                            settled
                              ? 'bg-gradient-to-br from-emerald-400/70 via-slate-200/80 to-teal-400/60 dark:from-emerald-500/40 dark:via-slate-800 dark:to-teal-500/35'
                              : 'bg-gradient-to-br from-rose-500/80 via-rose-300/70 to-amber-400/70 dark:from-rose-500/60 dark:via-slate-800 dark:to-amber-500/45'
                          }`}
                        >
                          <div className="h-full rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 p-3.5 flex flex-col justify-between gap-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                                    {c.id}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                    {c.zoneId} · {c.spaceId}
                                  </span>
                                  {settled ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>
                                        {c.settlementStatus === 'waived'
                                          ? pickLang(lang, { en: 'Waived', ar: 'معفى', ur: 'معاف', ru: 'Списан' })
                                          : pickLang(lang, {
                                              en: `Paid AED ${c.settledAmountAed}`,
                                              ar: `مسدد ${c.settledAmountAed} درهم`,
                                              ur: `ادا شدہ ${c.settledAmountAed}`,
                                              ru: `Оплачено ${c.settledAmountAed}`,
                                            })}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                                      {c.stage === 'awaiting_review'
                                        ? pickLang(lang, { en: 'Awaiting Review', ar: 'قيد المراجعة', ur: 'جائزہ', ru: 'На проверке' })
                                        : pickLang(lang, { en: 'Unpaid Citation', ar: 'غير مسددة', ur: 'غیر ادا شدہ', ru: 'Не оплачен' })}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                                  <span>{c.violationType}</span>
                                  {c.violationCode && (
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300">
                                      {c.violationCode}
                                    </span>
                                  )}
                                  {(c.towPolicy || c.addsParkingFees || c.requiresHolderRequest) && (
                                    <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                      · {getShortProcedureBadge(
                                        {
                                          towPolicy: c.towPolicy,
                                          towDelayHours: c.towingDelayHours,
                                          addsParkingFees: c.addsParkingFees,
                                          requiresHolderRequest: c.requiresHolderRequest,
                                        },
                                        lang === 'ar'
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <UaeLicensePlate plate={c.plate} size="sm" />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                              <div className="font-mono tabular-nums">
                                <span className="text-[10px] text-slate-500 block">
                                  {pickLang(lang, {
                                    en: `Standard AED ${baseFine} · Early (-${earlyDiscountPct}%)`,
                                    ar: `الأساسي ${baseFine} · المبكر (-${earlyDiscountPct}%)`,
                                    ur: `اصل ${baseFine} · رعایت (-${earlyDiscountPct}%)`,
                                    ru: `Стандарт ${baseFine} · Скидка (-${earlyDiscountPct}%)`,
                                  })}
                                </span>
                                <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                                  AED {settled ? c.settledAmountAed : earlyAmount}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenCase(c.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  {pickLang(lang, { en: 'Evidence', ar: 'الأدلة', ur: 'شواہد', ru: 'Фото' })}
                                </button>

                                {settled ? (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptCase(c)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    <FileCheck2 className="w-3.5 h-3.5" />
                                    <span>
                                      {pickLang(lang, { en: 'Receipt', ar: 'الإيصال', ur: 'رسید', ru: 'Чек' })}
                                    </span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => handleSettle(c.id, 'paid_early')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      <CreditCard className="w-3.5 h-3.5" />
                                      <span>
                                        {pickLang(lang, {
                                          en: `Pay ${earlyAmount}`,
                                          ar: `سداد ${earlyAmount}`,
                                          ur: `ادا ${earlyAmount}`,
                                          ru: `Опл. ${earlyAmount}`,
                                        })}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => handleSettle(c.id, 'paid_full')}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {baseFine} AED
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => handleSettle(c.id, 'waived')}
                                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-50"
                                    >
                                      {pickLang(lang, { en: 'Waive', ar: 'إعفاء', ur: 'معاف', ru: 'Списать' })}
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {totalCitationPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {pickLang(lang, {
                          en: `Showing ${(safeCitationPage - 1) * CITATIONS_PER_PAGE + 1}–${Math.min(safeCitationPage * CITATIONS_PER_PAGE, citationCases.length)} of ${citationCases.length} citations`,
                          ar: `عرض ${(safeCitationPage - 1) * CITATIONS_PER_PAGE + 1}–${Math.min(safeCitationPage * CITATIONS_PER_PAGE, citationCases.length)} من أصل ${citationCases.length} مخالفة`,
                          ur: `${citationCases.length} میں سے ${(safeCitationPage - 1) * CITATIONS_PER_PAGE + 1}–${Math.min(safeCitationPage * CITATIONS_PER_PAGE, citationCases.length)}`,
                          ru: `Показано ${(safeCitationPage - 1) * CITATIONS_PER_PAGE + 1}–${Math.min(safeCitationPage * CITATIONS_PER_PAGE, citationCases.length)} из ${citationCases.length}`,
                        })}
                      </span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeCitationPage <= 1}
                          onClick={() => setCitationPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {pickLang(lang, { en: 'Prev', ar: 'السابق', ur: 'پچھلا', ru: 'Назад' })}
                        </button>
                        {Array.from({ length: totalCitationPages }, (_, idx) => idx + 1)
                          .filter((pg) => pg === 1 || pg === totalCitationPages || Math.abs(pg - safeCitationPage) <= 1)
                          .map((pg, idx, arr) => {
                            const showEllipsis = idx > 0 && pg - arr[idx - 1] > 1;
                            return (
                              <React.Fragment key={pg}>
                                {showEllipsis && (
                                  <span className="px-1 text-[11px] text-slate-400">…</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setCitationPage(pg)}
                                  className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-extrabold tabular-nums cursor-pointer transition-colors ${
                                    pg === safeCitationPage
                                      ? 'bg-[#0054A6] text-white shadow-xs'
                                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {pg}
                                </button>
                              </React.Fragment>
                            );
                          })}
                        <button
                          type="button"
                          disabled={safeCitationPage >= totalCitationPages}
                          onClick={() => setCitationPage((p) => Math.min(totalCitationPages, p + 1))}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {pickLang(lang, { en: 'Next', ar: 'التالي', ur: 'اگلا', ru: 'Вперёд' })}
                        </button>
                      </div>
                    </div>
                  )}
                  </>
                )}
              </motion.div>
            )}

            {/* TAB 2: PERMITS & ACTIVE SESSIONS */}
            {tab === 'permits' && (
              <motion.div
                key="tab-permits"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'Active Session', 'Resident Permit', 'All Zones Permit', 'Villa Parking', 'POD Permit', 'EV Pass'] as const).map(
                    (kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setTypeFilter(kind)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          typeFilter === kind
                            ? 'bg-[#0054A6] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {kind === 'ALL'
                          ? pickLang(lang, { en: 'All Types', ar: 'كل الأنواع', ur: 'تمام اقسام', ru: 'Все типы' })
                          : kind}
                      </button>
                    )
                  )}
                </div>

                {reviewNotice && (
                  <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-sky-900 dark:text-sky-200 flex items-center justify-between gap-2">
                    <span>{reviewNotice}</span>
                    <button
                      type="button"
                      onClick={() => setReviewNotice(null)}
                      className="text-sky-700 dark:text-sky-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {reviewNotice &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[1460] px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
                      <span>{reviewNotice}</span>
                      <button
                        type="button"
                        onClick={() => setReviewNotice(null)}
                        className="text-slate-300 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>,
                    document.body
                  )}

                {reviewDraft &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div
                      className="fixed inset-0 z-[1450] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
                      role="dialog"
                      aria-modal="true"
                      onClick={() => !busyId && setReviewDraft(null)}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                      >
                        <div
                          className={`px-5 py-3.5 text-white flex items-center justify-between gap-3 bg-gradient-to-r ${
                            reviewDraft.decision === 'return'
                              ? 'from-amber-500 to-orange-600'
                              : 'from-rose-600 to-red-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/85">
                              {reviewDraft.decision === 'return'
                                ? pickLang(lang, { en: 'RETURN PERMIT REQUEST', ar: 'إعادة طلب التصريح' })
                                : pickLang(lang, { en: 'REJECT PERMIT REQUEST', ar: 'رفض طلب التصريح' })}
                            </div>
                            <h3 className="text-sm font-extrabold truncate">
                              {reviewDraft.permit.referenceId || reviewDraft.permit.plate} · {reviewDraft.permit.type}
                            </h3>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => setReviewDraft(null)}
                            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="p-4 space-y-3">
                          <div className="flex flex-wrap gap-1.5">
                            {(
                              [
                                { en: 'Missing rent contract (Tawtheeq)', ar: 'عقد الإيجار الموثّق غير مرفق' },
                                { en: 'Unclear Emirates ID / Mulkiya', ar: 'الهوية أو الملكية غير واضحة' },
                                { en: 'Zone not eligible for this permit', ar: 'المنطقة غير مشمولة بهذا التصريح' },
                                { en: 'Max 2 vehicles limit exceeded', ar: 'تجاوز الحد الأقصى (سيارتان)' },
                              ] as const
                            ).map((chip) => {
                              const txt = lang === 'ar' ? chip.ar : chip.en;
                              return (
                                <button
                                  key={chip.en}
                                  type="button"
                                  onClick={() => setReviewDraft({ ...reviewDraft, reason: txt })}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/50 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  + {txt}
                                </button>
                              );
                            })}
                          </div>

                          <textarea
                            rows={3}
                            value={reviewDraft.reason}
                            onChange={(e) => setReviewDraft({ ...reviewDraft, reason: e.target.value })}
                            placeholder={pickLang(lang, {
                              en: 'Enter reason / missing document details (min 3 chars)...',
                              ar: 'أدخل السبب أو المستندات المطلوبة (3 أحرف على الأقل)...',
                            })}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => setReviewDraft(null)}
                              className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyId) || reviewDraft.reason.trim().length < 3}
                              onClick={() =>
                                void handleReviewPermit(
                                  reviewDraft.permit,
                                  reviewDraft.decision,
                                  reviewDraft.reason
                                )
                              }
                              className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-45 ${
                                reviewDraft.decision === 'return'
                                  ? 'bg-amber-600 hover:bg-amber-700'
                                  : 'bg-rose-600 hover:bg-rose-700'
                              }`}
                            >
                              {busyId
                                ? '...'
                                : reviewDraft.decision === 'return'
                                  ? pickLang(lang, { en: 'Confirm Return', ar: 'تأكيد الإعادة' })
                                  : pickLang(lang, { en: 'Confirm Reject', ar: 'تأكيد الرفض' })}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>,
                    document.body
                  )}

                <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/75 dark:border-slate-800">
                        <th className="py-2.5 px-3 text-start">
                          {pickLang(lang, { en: 'Plate', ar: 'اللوحة', ur: 'پلیٹ', ru: 'Номер' })}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {pickLang(lang, { en: 'Pass / Session Type', ar: 'نوع التصريح', ur: 'قسم', ru: 'Тип пропуска' })}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {pickLang(lang, { en: 'Zone', ar: 'المنطقة', ur: 'زون', ru: 'Зона' })}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {pickLang(lang, { en: 'Valid Until', ar: 'صالح حتى', ur: 'میعاد', ru: 'Действует до' })}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {pickLang(lang, { en: 'Status', ar: 'الحالة', ur: 'حیثیت', ru: 'Статус' })}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {pickLang(lang, { en: 'Action', ar: 'الإجراء', ur: 'عمل', ru: 'Действие' })}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                      {filteredPermits.map((p) => {
                        const rowKey = p.id || p.referenceId || `${p.plate}-${p.type}`;
                        const statusStyle =
                          p.status === 'active'
                            ? { wrap: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500', label: pickLang(lang, { en: 'Active', ar: 'فعّال', ur: 'فعال', ru: 'Активен' }) }
                            : p.status === 'pending_review'
                              ? { wrap: 'bg-amber-500/15 text-amber-800 dark:text-amber-300', dot: 'bg-amber-500', label: pickLang(lang, { en: 'Pending Review', ar: 'قيد المراجعة', ur: 'زیر جائزہ', ru: 'На проверке' }) }
                              : p.status === 'returned'
                                ? { wrap: 'bg-sky-500/15 text-sky-800 dark:text-sky-300', dot: 'bg-sky-500', label: pickLang(lang, { en: 'Returned', ar: 'معاد للاستكمال', ur: 'واپس', ru: 'Возвращено' }) }
                                : p.status === 'rejected'
                                  ? { wrap: 'bg-rose-600/15 text-rose-800 dark:text-rose-300', dot: 'bg-rose-600', label: pickLang(lang, { en: 'Rejected', ar: 'مرفوض', ur: 'مسترد', ru: 'Отклонено' }) }
                                  : { wrap: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', dot: 'bg-rose-500', label: pickLang(lang, { en: 'Expired', ar: 'منتهي', ur: 'ختم', ru: 'Истек' }) };
                        const safeFiles = (p.attachments || []).filter((a) => isSafeAttachmentUrl(a.dataUrl));
                        return (
                          <tr
                            key={rowKey}
                            className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-2.5 px-3">
                              <UaeLicensePlate plate={p.plate} size="sm" />
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-800 dark:text-slate-100">{p.type}</div>
                              {p.referenceId && (
                                <div className="font-mono text-[10px] text-slate-500">{p.referenceId}</div>
                              )}
                              {safeFiles.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {safeFiles.map((att, ai) => (
                                    <a
                                      key={`${rowKey}-att-${ai}`}
                                      href={att.dataUrl}
                                      download={att.name}
                                      className="text-[10px] font-semibold text-[#0054A6] dark:text-sky-300 underline"
                                    >
                                      {att.name}
                                    </a>
                                  ))}
                                </div>
                              )}
                              {p.reviewNotes && (
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[220px] truncate" title={p.reviewNotes}>
                                  {p.reviewNotes}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-[#0054A6] dark:text-sky-300">
                              {p.zoneId}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                              {new Date(p.validUntil).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${statusStyle.wrap}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                                <span>{statusStyle.label}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-end">
                              {p.status === 'pending_review' ? (
                                <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    disabled={busyId === `review-${p.id || p.referenceId || p.plate}`}
                                    onClick={() => handleReviewPermit(p, 'approve')}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {pickLang(lang, { en: 'Approve', ar: 'اعتماد', ur: 'منظور', ru: 'Одобрить' })}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => setReviewDraft({ permit: p, decision: 'return', reason: '' })}
                                    className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-600 text-amber-800 hover:text-white dark:text-amber-300 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {pickLang(lang, { en: 'Return', ar: 'إعادة', ur: 'واپس', ru: 'Вернуть' })}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => setReviewDraft({ permit: p, decision: 'reject', reason: '' })}
                                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-700 hover:text-white dark:text-rose-300 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {pickLang(lang, { en: 'Reject', ar: 'رفض', ur: 'مسترد', ru: 'Отклонить' })}
                                  </button>
                                </div>
                              ) : p.status === 'active' || p.status === 'expired' ? (
                                <button
                                  type="button"
                                  disabled={busyId === p.plate}
                                  onClick={() => handleTogglePermitStatus(p)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                    p.status === 'active'
                                      ? 'bg-rose-500/12 hover:bg-rose-600 text-rose-700 hover:text-white dark:text-rose-300'
                                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  }`}
                                >
                                  {p.status === 'active'
                                    ? pickLang(lang, { en: 'Revoke', ar: 'إلغاء', ur: 'منسوخ', ru: 'Отозвать' })
                                    : pickLang(lang, { en: 'Renew 30d', ar: 'تجديد 30ي', ur: 'تجدید 30د', ru: 'Продлить' })}
                                </button>
                              ) : (
                                <span className="text-[10.5px] font-semibold text-slate-400">
                                  {p.status === 'returned'
                                    ? pickLang(lang, { en: 'Awaiting Driver', ar: 'بانتظار العميل', ur: 'منتظر', ru: 'Ожидает' })
                                    : pickLang(lang, { en: 'Closed', ar: 'مغلق', ur: 'بند', ru: 'Закрыто' })}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {/* TAB 3: PAID-PLATES REGISTER & LIVE STATUS ENGINE */}
            {tab === 'paid_register' && (
              <motion.div
                key="tab-paid-register"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                <PaidPlatesRegisterTab
                  state={state}
                  lang={lang}
                  operatorName={operatorName}
                  onRefreshState={onRefreshState}
                />
              </motion.div>
            )}

            {/* TAB 4: LIVE ZONE TARIFFS OVERVIEW */}
            {tab === 'tariffs' && (
              <motion.div
                key="tab-tariffs"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                {state.zones.map((z) => {
                  const zc = activeCfg?.zoneConfigs[z.id];
                  const occupied = state.spaces.filter(
                    (s) => s.zoneId === z.id && s.status !== 'free'
                  ).length;
                  const total = state.spaces.filter((s) => s.zoneId === z.id).length;
                  return (
                    <div
                      key={z.id}
                      className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 font-mono text-[10px] font-extrabold">
                          {z.code} · {z.category}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-slate-500">
                          {occupied}/{total} bays
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {z.name}
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 font-mono text-xs tabular-nums">
                        <div>
                          <span className="text-[10px] text-slate-500 block">Peak</span>
                          <span className="font-extrabold text-[#0054A6] dark:text-sky-300">
                            {zc?.tariffPeakAed ?? z.tariffPeakAed} AED/h
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Off-Peak</span>
                          <span className="font-extrabold text-slate-900 dark:text-white">
                            {zc?.tariffOffPeakAed ?? z.tariffOffPeakAed} AED/h
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Max Stay</span>
                          <span className="font-bold">{zc?.maxDurationHours ?? z.maxDurationHours}h</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Grace</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {zc?.gracePeriodMinutes ?? z.gracePeriodMinutes}m
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Driver Receipts & Refunds Ledger */}
      {(state.driverReceipts || []).length > 0 && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-[#111827]/92 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {pickLang(lang, {
                  en: 'Driver Payment Ledger & Refunds',
                  ar: 'سجل مدفوعات السائقين والاسترداد',
                  ur: 'ڈرائیور ادائیگی اور ریفنڈ لیجر',
                  ru: 'Платежи водителей и возвраты',
                })}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {pickLang(lang, {
                  en: 'Issue instant refunds to ParkPay Wallet and reconcile fine settlements',
                  ar: 'إصدار استرداد فوري لمحفظة ParkPay وتسوية المخالفات',
                  ur: 'فوری ریفنڈ جاری کریں',
                  ru: 'Мгновенные возвраты на кошелёк ParkPay',
                })}
              </p>
            </div>
            {refundNotice && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {refundNotice}
              </span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2 pe-3">Reference</th>
                  <th className="py-2 pe-3">Plate / Title</th>
                  <th className="py-2 pe-3">Method</th>
                  <th className="py-2 pe-3">Amount</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {(state.driverReceipts || []).slice(0, 8).map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2 pe-3 font-mono font-semibold text-slate-700 dark:text-slate-200">
                      {rec.referenceCode}
                    </td>
                    <td className="py-2 pe-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{rec.title}</div>
                      {rec.plate && (
                        <div className="font-mono text-[11px] text-slate-500">{rec.plate}</div>
                      )}
                    </td>
                    <td className="py-2 pe-3 text-slate-600 dark:text-slate-300">{rec.paymentMethod}</td>
                    <td className="py-2 pe-3 font-mono font-bold text-slate-900 dark:text-white">
                      AED {rec.totalAed.toFixed(2)}
                    </td>
                    <td className="py-2 text-right">
                      {rec.refunded ? (
                        <span className="rounded-md bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                          Refunded
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={refundBusyId === rec.id}
                          onClick={() => handleRefundReceipt(rec.id)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                        >
                          {refundBusyId === rec.id ? 'Refunding...' : 'Refund'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Portal-Rendered Issue / Renew Permit Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showPermitModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                dir={isRtl ? 'rtl' : 'ltr'}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-md"
                onClick={() => setShowPermitModal(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md p-[1.5px] rounded-[24px] bg-gradient-to-br from-emerald-400 via-sky-400 to-[#0054A6] shadow-2xl"
                >
                  <form
                    onSubmit={handleIssuePermit}
                    className="rounded-[22.5px] bg-white/98 dark:bg-[#0F172A]/98 backdrop-blur-2xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/75 dark:border-slate-800">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {pickLang(lang, {
                            en: 'Issue Parking Permit or Session',
                            ar: 'إصدار تصريح أو جلسة موقف نشطة',
                            ur: 'پارکنگ پرمٹ یا سیشن جاری کریں',
                            ru: 'Выдача пропуска или сессии',
                          })}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {pickLang(lang, {
                            en: 'Immediately syncs bay compliance on Digital Twin.',
                            ar: 'يتم التحديث فوراً على التوأم الرقمي وحالات التفتيش.',
                            ur: 'ڈیجیٹل ٹوئن پر فوری طور پر اپ ڈیٹ ہوتا ہے۔',
                            ru: 'Мгновенно обновляет статус места на карте.',
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPermitModal(false)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {pickLang(lang, { en: 'UAE Plate Number', ar: 'رقم لوحة المركبة', ur: 'نمبر پلیٹ', ru: 'Номер ТС' })}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={plateInput}
                          onChange={(e) => setPlateInput(e.target.value)}
                          placeholder="AD 14 73402"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-extrabold uppercase text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            {pickLang(lang, { en: 'Permit Type', ar: 'نوع التصريح', ur: 'پرمٹ قسم', ru: 'Тип' })}
                          </label>
                          <div className="relative">
                            <select
                              value={permitType}
                              onChange={(e) =>
                                setPermitType(e.target.value as PaymentPermitRecord['type'])
                              }
                              className="w-full appearance-none ps-3 pe-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                            >
                              <option value="Active Session">Active Session</option>
                              <option value="Resident Permit">Resident Permit</option>
                              <option value="All Zones Permit">All Zones Permit</option>
                              <option value="Villa Parking">Villa Parking</option>
                              <option value="POD Permit">POD Permit</option>
                              <option value="EV Pass">EV Pass</option>
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            {pickLang(lang, { en: 'Zone', ar: 'المنطقة', ur: 'زون', ru: 'Зона' })}
                          </label>
                          <div className="relative">
                            <select
                              value={permitZone}
                              onChange={(e) => setPermitZone(e.target.value)}
                              className="w-full appearance-none ps-3 pe-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                            >
                              {state.zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.code} · {z.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {pickLang(lang, { en: 'Validity Duration', ar: 'مدة الصلاحية', ur: 'مدت', ru: 'Срок действия' })}
                        </label>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['2h', '4h', '30d', '365d'] as const).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setDurationPreset(preset)}
                              className={`py-2 rounded-xl font-mono text-xs font-bold border transition-colors cursor-pointer ${
                                durationPreset === preset
                                  ? 'bg-[#0054A6] text-white border-[#0054A6]'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowPermitModal(false)}
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Cancel', ar: 'إلغاء', ur: 'منسوخ', ru: 'Отмена' })}
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === 'permit-submit'}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {pickLang(lang, {
                            en: 'Activate & Sync Twin',
                            ar: 'تفعيل ومزامنة الخريطة',
                            ur: 'فعال کریں',
                            ru: 'Активировать',
                          })}
                        </span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Portal-Rendered Settlement Receipt Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {receiptCase && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                dir={isRtl ? 'rtl' : 'ltr'}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-md"
                onClick={() => setReceiptCase(null)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm p-[1.5px] rounded-[24px] bg-gradient-to-br from-emerald-400 via-teal-300 to-[#0054A6] shadow-2xl"
                >
                  <div className="rounded-[22.5px] bg-white dark:bg-[#0F172A] p-5 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {pickLang(lang, {
                            en: 'Citation Settlement Receipt',
                            ar: 'إيصال سداد مخالفة مواقف',
                            ur: 'جرمانہ ادائیگی رسید',
                            ru: 'Квитанция об оплате',
                          })}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptCase(null)}
                        className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex justify-center">
                      <UaeLicensePlate plate={receiptCase.plate} size="md" />
                    </div>

                    <div className="space-y-2 text-xs font-mono bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 border border-slate-200/70 dark:border-slate-700">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Case ID</span>
                        <span className="font-bold">{receiptCase.id}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Location</span>
                        <span className="font-bold">
                          {receiptCase.zoneId} · {receiptCase.spaceId}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Violation</span>
                        <span className="font-bold">{receiptCase.violationType}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Status</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {receiptCase.settlementStatus?.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm">
                        <span className="font-bold">Paid Total</span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                          AED {receiptCase.settledAmountAed ?? 0}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setReceiptCase(null)}
                      className="w-full py-2 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {pickLang(lang, { en: 'Done', ar: 'تم', ur: 'مکمل', ru: 'Готово' })}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
