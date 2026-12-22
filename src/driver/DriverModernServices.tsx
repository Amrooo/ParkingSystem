import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Camera,
  Car,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  FileBadge2,
  Headphones,
  MessageSquareWarning,
  PhoneCall,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TicketCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  Icon3DCaseCenter,
  Icon3DReportAlert,
  Icon3DTicketPass,
  Icon3DTollShield,
} from './Customer3DIcons';
import type {
  DriverBootstrapPayload,
  DriverReceipt,
  DriverVehicle,
  InspectionCase,
  ParkingZone,
} from '../types/parkingHub';
import {
  applyTollExemption,
  reportIllegalParking,
  submitSupportTicket,
  updateWalletAutoTopUp,
} from './driverApi';

/** Parse a UAE plate string like "DXB R 58730" or "AJM A 29236" into Emirate / Code / Number */
export function parseUaePlateParts(plate: string | null | undefined): {
  emirate: string;
  emirateAr: string;
  code: string;
  number: string;
} {
  const raw = String(plate || '').trim().toUpperCase();
  const tokens = raw.split(/\s+/).filter(Boolean);
  const emirateMap: Record<string, string> = {
    DXB: 'دبي',
    AUH: 'أبوظبي',
    SHJ: 'الشارقة',
    AJM: 'عجمان',
    RAK: 'رأس الخيمة',
    FUJ: 'الفجيرة',
    UAQ: 'أم القيوين',
  };
  if (tokens.length >= 3) {
    return {
      emirate: tokens[0],
      emirateAr: emirateMap[tokens[0]] || 'الإمارات',
      code: tokens[1],
      number: tokens.slice(2).join(' '),
    };
  }
  if (tokens.length === 2) {
    return {
      emirate: tokens[0],
      emirateAr: emirateMap[tokens[0]] || 'الإمارات',
      code: 'A',
      number: tokens[1],
    };
  }
  return {
    emirate: 'UAE',
    emirateAr: 'الإمارات',
    code: 'A',
    number: raw || '—',
  };
}

/** Authentic sleek UAE mini license plate badge matching modern UAE mobility apps */
export function MiniUaePlateBadge({ plate }: { plate: string | null | undefined }) {
  if (!plate) return null;
  const p = parseUaePlateParts(plate);
  return (
    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 shadow-2xs shrink-0 select-none">
      <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white leading-none">
        {p.code}
      </span>
      <span className="flex flex-col items-center leading-none border-x border-slate-200 dark:border-slate-700 px-1.5">
        <span className="text-[7px] font-bold text-slate-600 dark:text-slate-300">{p.emirateAr}</span>
        <span className="text-[8px] font-mono font-extrabold text-slate-800 dark:text-slate-200 tracking-tight">
          {p.emirate}
        </span>
      </span>
      <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white tracking-wide leading-none tabular-nums">
        {p.number}
      </span>
    </span>
  );
}

/* ============================================================================
 * 1. SMART SERVICES (2x2 AI Grid) & MANAGE (Permits / Subscriptions / Toll Exemptions)
 * ============================================================================ */
interface SmartServicesAndManageProps {
  data: DriverBootstrapPayload;
  isAr: boolean;
  compact?: boolean;
  onFindAvailableParking: () => void;
  onOpenAiAssistant: () => void;
  onOpenPermitsModal: () => void;
  onRefreshState: (next?: DriverBootstrapPayload) => void;
  onToast: (t: { kind: 'success' | 'error'; text: string }) => void;
}

export function SmartServicesAndManageSection({
  data,
  isAr,
  compact = false,
  onFindAvailableParking,
  onOpenAiAssistant,
  onOpenPermitsModal,
  onRefreshState,
  onToast,
}: SmartServicesAndManageProps) {
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [tollModalOpen, setTollModalOpen] = useState(false);

  // Report Illegal Parking form state
  const [reportZoneId, setReportZoneId] = useState(data.zones[0]?.id || '');
  const [reportPlate, setReportPlate] = useState('');
  const [reportReason, setReportReason] = useState('Blocking Parking / Double Parked');
  const [reportNotes, setReportNotes] = useState('');
  const [reportPhoto, setReportPhoto] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);

  // Support Centre form state
  const [supportTopic, setSupportTopic] = useState('Parking Session & Billing');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportBusy, setSupportBusy] = useState(false);

  // Toll Exemption form state
  const [exemptionPlate, setExemptionPlate] = useState(data.vehicles[0]?.plate || '');
  const [exemptionCategory, setExemptionCategory] = useState<'POD' | 'EV' | 'Senior Citizen' | 'Resident'>('EV');
  const [exemptionBusy, setExemptionBusy] = useState(false);

  const activePermitsCount = useMemo(
    () => data.paymentsPermits.filter((p) => p.status === 'active' && p.type !== 'Active Session').length,
    [data.paymentsPermits]
  );
  const exemptions = data.driver.tollExemptions || [];

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setReportPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReport = async () => {
    if (!reportPlate.trim()) {
      onToast({ kind: 'error', text: isAr ? 'يرجى إدخال رقم لوحة المركبة المخالفة' : 'Please enter the offending vehicle plate' });
      return;
    }
    setReportBusy(true);
    try {
      const res = await reportIllegalParking({
        driverId: data.driver.id,
        zoneId: reportZoneId || data.zones[0]?.id || 'PZ_A1',
        plate: reportPlate.trim(),
        reason: reportReason,
        notes: reportNotes.trim() || undefined,
        photoDataUrl: reportPhoto || undefined,
      });
      onRefreshState(res.driverState);
      setReportModalOpen(false);
      setReportPlate('');
      setReportNotes('');
      setReportPhoto(null);
      onToast({
        kind: 'success',
        text: isAr
          ? `تم إرسال البلاغ (${res.incident.id}) إلى غرفة العمليات لتوجيه المفتش`
          : `Report (${res.incident.id}) sent live to Operations for inspection dispatch`,
      });
    } catch (err) {
      onToast({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to submit report' });
    } finally {
      setReportBusy(false);
    }
  };

  const handleSubmitSupport = async () => {
    if (!supportMessage.trim()) {
      onToast({ kind: 'error', text: isAr ? 'يرجى كتابة تفاصيل الاستفسار' : 'Please describe how we can help' });
      return;
    }
    setSupportBusy(true);
    try {
      const res = await submitSupportTicket({
        driverId: data.driver.id,
        topic: supportTopic,
        message: supportMessage.trim(),
        plate: data.vehicles[0]?.plate,
      });
      setSupportModalOpen(false);
      setSupportMessage('');
      onToast({
        kind: 'success',
        text: isAr
          ? `تم فتح تذكرة الدعم (${res.ticketId}) وسيتواصل معك فريقنا فوراً`
          : `Support ticket ${res.ticketId} created — our team will respond shortly`,
      });
    } catch (err) {
      onToast({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to submit ticket' });
    } finally {
      setSupportBusy(false);
    }
  };

  const handleSubmitExemption = async () => {
    const targetPlate = exemptionPlate || data.vehicles[0]?.plate;
    if (!targetPlate) {
      onToast({ kind: 'error', text: isAr ? 'يرجى إضافة مركبة أولاً' : 'Please add a vehicle first' });
      return;
    }
    setExemptionBusy(true);
    try {
      const res = await applyTollExemption({
        driverId: data.driver.id,
        plate: targetPlate,
        category: exemptionCategory,
      });
      onRefreshState(res.driverState);
      onToast({
        kind: 'success',
        text: isAr
          ? `تم تفعيل إعفاء ${exemptionCategory} للمركبة ${targetPlate}`
          : `${exemptionCategory} exemption activated for ${targetPlate}`,
      });
    } catch (err) {
      onToast({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to apply exemption' });
    } finally {
      setExemptionBusy(false);
    }
  };

  return (
    <>
      {compact ? (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[13px] font-bold text-slate-900 dark:text-white tracking-tight">
              {isAr ? 'الإدارة والخدمات' : 'Services & Manage'}
            </h2>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={onOpenPermitsModal}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon3DTicketPass className="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">
                    {isAr ? 'التصاريح والاشتراكات' : 'Permits & Subscriptions'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {activePermitsCount > 0
                      ? isAr
                        ? `${activePermitsCount} تصريح ساري`
                        : `${activePermitsCount} active permit`
                      : isAr
                        ? 'سكني · شهري · سنوي'
                        : 'Residential & term passes'}
                  </div>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setTollModalOpen(true)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon3DTollShield className="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">
                    {isAr ? 'إعفاءات التعرفة والمواقف' : 'Toll Exemptions'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {exemptions.length > 0
                      ? isAr
                        ? `${exemptions.length} إعفاء مفعّل`
                        : `${exemptions.length} active exemption`
                      : isAr
                        ? 'مركبات كهربائية · أصحاب همم'
                        : 'EV · POD · Senior Citizen'}
                  </div>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon3DReportAlert className="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">
                    {isAr ? 'الإبلاغ عن وقوف مخالف' : 'Report Illegal Parking'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {isAr ? 'إرسال مباشر لغرفة العمليات' : 'Send directly to Operations'}
                  </div>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon3DCaseCenter className="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">
                    {isAr ? 'مركز الدعم والمساعدة' : 'Support Centre'}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {isAr ? 'فتح تذكرة متابعة' : 'Open a support ticket'}
                  </div>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </section>
      ) : (
      <>
      {/* Smart Services — 2x2 Soft-Tinted Animated Grid */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[15px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            {isAr ? 'الخدمات الذكية' : 'Smart services'}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={onFindAvailableParking}
            className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#EAF2F9] via-[#EDF5FA] to-[#E2EFF8] dark:from-slate-800/90 dark:to-slate-900 border border-sky-200/60 dark:border-slate-700/80 p-4 text-center flex flex-col items-center justify-center gap-2.5 min-h-[104px] cursor-pointer shadow-2xs"
          >
            <span className="absolute top-2.5 end-2.5 inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#1E60B6] dark:text-sky-400">
              <Sparkles className="w-3 h-3" />
              <span>AI</span>
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-sky-200/70 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white shadow-2xs">
              <Search className="w-4.5 h-4.5 text-[#0054A6] dark:text-sky-400" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
              {isAr ? 'ابحث عن موقف متاح' : 'Find available parking'}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={onOpenAiAssistant}
            className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#EAF2F9] via-[#EEF5FB] to-[#E3EEFA] dark:from-slate-800/90 dark:to-slate-900 border border-sky-200/60 dark:border-slate-700/80 p-4 text-center flex flex-col items-center justify-center gap-2.5 min-h-[104px] cursor-pointer shadow-2xs"
          >
            <span className="absolute top-2.5 end-2.5 inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#1E60B6] dark:text-sky-400">
              <Sparkles className="w-3 h-3" />
              <span>AI</span>
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-800 border border-sky-200/70 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white shadow-2xs">
              <Sparkles className="w-4.5 h-4.5 text-[#0054A6] dark:text-sky-400" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
              {isAr ? 'اسأل المساعد الذكي' : 'Ask Smart Assistant'}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setSupportModalOpen(true)}
            className="rounded-[20px] bg-[#EDF3F6] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 text-center flex flex-col items-center justify-center gap-2.5 min-h-[98px] cursor-pointer shadow-2xs"
          >
            <div className="w-9 h-9 rounded-xl bg-white/85 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100">
              <Headphones className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
              {isAr ? 'مركز الدعم' : 'Support centre'}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setReportModalOpen(true)}
            className="rounded-[20px] bg-[#EDF3F6] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 text-center flex flex-col items-center justify-center gap-2.5 min-h-[98px] cursor-pointer shadow-2xs"
          >
            <div className="w-9 h-9 rounded-xl bg-white/85 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100">
              <MessageSquareWarning className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
              {isAr ? 'الإبلاغ عن وقوف مخالف' : 'Report illegal parking'}
            </span>
          </motion.button>
        </div>
      </section>

      {/* Manage Section — Clean iOS-Style Grouped List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[15px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            {isAr ? 'الإدارة والتصاريح' : 'Manage'}
          </h2>
        </div>

        <div className="rounded-[22px] bg-[#EDF3F6] dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800 overflow-hidden">
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={onOpenPermitsModal}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-white/60 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white shrink-0">
                <FileBadge2 className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-slate-900 dark:text-white">
                  {isAr ? 'تصاريح السكان' : 'Residential permits'}
                </div>
                {activePermitsCount > 0 && (
                  <div className="text-[11px] text-[#0054A6] font-semibold">
                    {activePermitsCount} {isAr ? 'تصريح نشط' : 'active permit(s)'}
                  </div>
                )}
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={onOpenPermitsModal}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-white/60 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white shrink-0">
                <TicketCheck className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-slate-900 dark:text-white">
                  {isAr ? 'اشتراكات المواقف' : 'Parking subscriptions'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'تصريح لفترة محدودة · شهري أو سنوي' : 'Limited term permit'}
                </div>
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={() => setTollModalOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-white/60 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white shrink-0">
                <ShieldCheck className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-slate-900 dark:text-white">
                  {isAr ? 'إعفاءات التعرفة والمواقف' : 'Toll exemptions'}
                </div>
                {exemptions.length > 0 && (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    {exemptions.length} {isAr ? 'إعفاء مفعّل' : 'active exemption(s)'}
                  </div>
                )}
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 text-slate-400 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
          </motion.button>
        </div>
      </section>
      </>
      )}

      {/* Bottom Sheet: Report Illegal Parking (Live Synced to Operations!) */}
      <AnimatePresence>
        {reportModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !reportBusy && setReportModalOpen(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {isAr ? 'الإبلاغ عن وقوف غير قانوني' : 'Report illegal parking'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isAr ? 'يُرسل فوراً إلى غرفة العمليات لتوجيه أقرب مفتش' : 'Sent directly to Operations Center for field dispatch'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'منطقة المواقف' : 'Parking Area'}
                  </label>
                  <select
                    value={reportZoneId}
                    onChange={(e) => setReportZoneId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  >
                    {data.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} ({z.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'رقم اللوحة المخالفة' : 'Offending Vehicle Plate'}
                  </label>
                  <input
                    type="text"
                    value={reportPlate}
                    onChange={(e) => setReportPlate(e.target.value)}
                    placeholder="e.g. DXB R 58730 or AJM A 29236"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'نوع المخالفة' : 'Violation Reason'}
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="Blocking Parking / Double Parked">Blocking Parking / Double Parked</option>
                    <option value="POD / Disabled Bay Misuse">POD / Disabled Bay Misuse</option>
                    <option value="Parked in Restricted / No-Parking Zone">Parked in Restricted / No-Parking Zone</option>
                    <option value="EV Charging Bay Blocked">EV Charging Bay Blocked</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'صورة إثبات (اختياري)' : 'Photo Evidence (Optional)'}
                  </label>
                  <label className="flex items-center justify-center gap-2 min-h-[46px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer hover:border-[#0054A6]">
                    <Camera className="w-4 h-4 text-[#0054A6]" />
                    <span>{reportPhoto ? (isAr ? 'تم إرفاق الصورة ✓' : 'Photo attached ✓') : isAr ? 'التقاط أو رفع صورة' : 'Take or upload photo'}</span>
                    <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  {reportPhoto && (
                    <img src={reportPhoto} alt="Evidence" className="mt-2 h-24 w-full object-cover rounded-xl border border-slate-200" />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'ملاحظات إضافية' : 'Additional Notes'}
                  </label>
                  <textarea
                    rows={2}
                    value={reportNotes}
                    onChange={(e) => setReportNotes(e.target.value)}
                    placeholder={isAr ? 'تفاصيل الموقع أو الموقف...' : 'Bay number or landmark details...'}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={reportBusy}
                onClick={handleSubmitReport}
                className="w-full min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {reportBusy
                  ? isAr ? 'جاري الإرسال...' : 'Submitting...'
                  : isAr ? 'إرسال البلاغ للعمليات' : 'Submit Report to Operations'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Sheet: Support Centre */}
      <AnimatePresence>
        {supportModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !supportBusy && setSupportModalOpen(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0054A6] flex items-center justify-center">
                    <Headphones className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {isAr ? 'مركز الدعم 24/7' : 'Support centre'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {isAr ? 'ساعد للمواقف الذكية · دعم فوري' : 'Saaed Smart Parking · 24/7 Assistance'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href="tel:80072233"
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center gap-2.5 text-xs font-bold text-slate-900 dark:text-white"
                >
                  <PhoneCall className="w-4 h-4 text-[#0054A6]" />
                  <span>800-SAAED</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSupportModalOpen(false);
                    onOpenAiAssistant();
                  }}
                  className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800 flex items-center gap-2.5 text-xs font-bold text-sky-800 dark:text-sky-200 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-sky-600" />
                  <span>{isAr ? 'محادثة AI' : 'Instant AI Chat'}</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <select
                  value={supportTopic}
                  onChange={(e) => setSupportTopic(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="Parking Session & Billing">Parking Session & Billing</option>
                  <option value="Citation / Fine Inquiry">Citation / Fine Inquiry</option>
                  <option value="Residential Permit & Exemptions">Residential Permit & Exemptions</option>
                  <option value="Wallet & Auto Top-Up">Wallet & Auto Top-Up</option>
                </select>
                <textarea
                  rows={3}
                  value={supportMessage}
                  onChange={(e) => setSupportMessage(e.target.value)}
                  placeholder={isAr ? 'اكتب رسالتك هنا...' : 'Tell us how we can help...'}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <button
                  type="button"
                  disabled={supportBusy}
                  onClick={handleSubmitSupport}
                  className="w-full min-h-[46px] rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {supportBusy
                    ? isAr ? 'جاري الإرسال...' : 'Sending...'
                    : isAr ? 'إرسال طلب الدعم' : 'Send Support Request'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Sheet: Toll & Parking Exemptions */}
      <AnimatePresence>
        {tollModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !exemptionBusy && setTollModalOpen(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {isAr ? 'إعفاءات التعرفة والمواقف' : 'Toll & Parking Exemptions'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isAr ? 'إعفاءات أصحاب الهمم والمركبات الكهربائية وكبار المواطنين' : 'POD, Electric Vehicles, Senior Citizens & Residents'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTollModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {exemptions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">
                    {isAr ? 'الإعفاءات المفعّلة' : 'Active Exemptions'}
                  </div>
                  {exemptions.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{ex.category}</span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5">
                          {isAr ? 'ساري حتى' : 'Valid until'} {new Date(ex.validUntil).toLocaleDateString()}
                        </div>
                      </div>
                      <MiniUaePlateBadge plate={ex.plate} />
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {isAr ? 'تفعيل إعفاء جديد لمركبتك' : 'Register New Exemption'}
                </div>

                <select
                  value={exemptionPlate || data.vehicles[0]?.plate || ''}
                  onChange={(e) => setExemptionPlate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold"
                >
                  {data.vehicles.map((v) => (
                    <option key={v.plate} value={v.plate}>
                      {v.plate} — {v.model}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  {(['EV', 'POD', 'Senior Citizen', 'Resident'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setExemptionCategory(cat)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        exemptionCategory === cat
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={exemptionBusy || data.vehicles.length === 0}
                  onClick={handleSubmitExemption}
                  className="w-full min-h-[46px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {exemptionBusy
                    ? isAr ? 'جاري التفعيل...' : 'Activating...'
                    : isAr ? 'تفعيل الإعفاء عبر UAE PASS' : 'Activate Exemption via UAE PASS'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/* ============================================================================
 * 2. ENHANCED MY WALLET SECTION (Screenshot 1: Auto Top-Up, Spent This Month, Linked Vehicles)
 * ============================================================================ */
interface WalletModernExtrasProps {
  data: DriverBootstrapPayload;
  isAr: boolean;
  busy: boolean;
  onTopUp: (amount: number) => void;
  onViewAllTransactions: () => void;
  onAddVehicle: () => void;
  onRefreshState: (next?: DriverBootstrapPayload) => void;
  onToast: (t: { kind: 'success' | 'error'; text: string }) => void;
}

export function WalletModernExtras({
  data,
  isAr,
  busy,
  onTopUp,
  onViewAllTransactions,
  onAddVehicle,
  onRefreshState,
  onToast,
}: WalletModernExtrasProps) {
  const [autoSheetOpen, setAutoSheetOpen] = useState(false);
  const [topUpSheetOpen, setTopUpSheetOpen] = useState(false);
  const [customTopUpAmt, setCustomTopUpAmt] = useState(100);
  const [autoEnabled, setAutoEnabled] = useState(Boolean(data.driver.autoTopUpEnabled));
  const [autoThreshold, setAutoThreshold] = useState(data.driver.autoTopUpThresholdAed || 25);
  const [autoAmount, setAutoAmount] = useState(data.driver.autoTopUpAmountAed || 100);
  const [savingAuto, setSavingAuto] = useState(false);

  const spentThisMonth = useMemo(() => {
    const now = new Date();
    const m = now.getMonth();
    const y = now.getFullYear();
    return data.receipts
      .filter((r) => {
        if (r.kind === 'wallet_topup' || r.refunded) return false;
        const d = new Date(r.createdAt);
        return d.getMonth() === m && d.getFullYear() === y;
      })
      .reduce((sum, r) => sum + r.totalAed, 0);
  }, [data.receipts]);

  const handleSaveAutoTopUp = async (nextEnabled: boolean) => {
    setSavingAuto(true);
    try {
      const res = await updateWalletAutoTopUp({
        driverId: data.driver.id,
        enabled: nextEnabled,
        thresholdAed: autoThreshold,
        amountAed: autoAmount,
      });
      setAutoEnabled(nextEnabled);
      onRefreshState(res.driverState);
      setAutoSheetOpen(false);
      onToast({
        kind: 'success',
        text: nextEnabled
          ? isAr
            ? `تم تفعيل التعبئة التلقائية (+${autoAmount} د.إ عند أقل من ${autoThreshold} د.إ)`
            : `Auto top-up enabled (+AED ${autoAmount} when below AED ${autoThreshold})`
          : isAr
            ? 'تم إيقاف التعبئة التلقائية'
            : 'Auto top-up turned off',
      });
    } catch (err) {
      onToast({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to update auto top-up' });
    } finally {
      setSavingAuto(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top-up Balance Primary Black/Obsidian CTA (Matches Screenshot 1) */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.985 }}
        disabled={busy}
        onClick={() => setTopUpSheetOpen(true)}
        className="w-full min-h-[50px] rounded-2xl bg-slate-950 hover:bg-slate-900 dark:bg-white dark:text-slate-950 text-white text-sm font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
      >
        {isAr ? 'شحن الرصيد' : 'Top-up balance'}
      </motion.button>

      {/* Auto Top-Up Gradient Card (Matches Screenshot 1) */}
      <div className="rounded-[22px] bg-gradient-to-r from-[#F2F6FA] via-[#EDF4FB] to-[#DCEBFA] dark:from-slate-900 dark:to-sky-950/40 border border-sky-200/70 dark:border-sky-900/60 p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>{isAr ? 'التعبئة التلقائية' : 'Auto top-up'}</span>
            {data.driver.autoTopUpEnabled && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                {isAr ? 'مفعّلة' : 'ON'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {data.driver.autoTopUpEnabled
              ? isAr
                ? `إضافة ${data.driver.autoTopUpAmountAed || 100} د.إ عندما يقل الرصيد عن ${data.driver.autoTopUpThresholdAed || 25} د.إ`
                : `Adds AED ${data.driver.autoTopUpAmountAed || 100} when balance drops below AED ${data.driver.autoTopUpThresholdAed || 25}`
              : isAr
                ? 'اضبطها مرة واحدة وابقَ برصيد جاهز دائماً'
                : 'Set it, forget it, stay topped up'}
          </p>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => setAutoSheetOpen(true)}
          className="px-4 min-h-[38px] rounded-full bg-[#C6DEF7] hover:bg-[#B4D3F5] dark:bg-sky-900/70 text-slate-900 dark:text-white text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
        >
          {data.driver.autoTopUpEnabled ? (isAr ? 'تعديل' : 'Manage') : isAr ? 'تفعيل' : 'Turn on'}
        </motion.button>
      </div>

      {/* Recent Transactions Monthly Summary Card (Matches Screenshot 1) */}
      <div className="bg-white dark:bg-slate-900 rounded-[22px] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {isAr ? 'المعاملات الأخيرة' : 'Recent transactions'}
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-800 dark:text-slate-200">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                AED {spentThisMonth.toFixed(0)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? 'المصروف هذا الشهر' : 'Spent this month'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewAllTransactions}
            className="px-4 min-h-[36px] rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'عرض الكل' : 'View all'}
          </button>
        </div>
      </div>

      {/* Linked Vehicles Section (Matches Screenshot 1) */}
      <div className="bg-white dark:bg-slate-900 rounded-[22px] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isAr ? 'المركبات المرتبطة بالمحفظة' : 'Linked vehicles'}
          </h3>
          <button
            type="button"
            onClick={onAddVehicle}
            className="text-xs font-extrabold text-slate-900 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة' : 'Add'}</span>
          </button>
        </div>
        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
          {isAr
            ? 'تُستخدم هذه المحفظة تلقائياً لسداد رسوم المواقف والتعرفة للمركبات المرتبطة أدناه.'
            : "Uses this wallet's funds for services (e.g., parking & tolls). Vehicles can be managed anytime via your Vehicles page."}
        </p>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.vehicles.length === 0 ? (
            <div className="py-3 text-xs text-slate-400 text-center">
              {isAr ? 'لا توجد مركبات مرتبطة بعد' : 'No vehicles linked yet'}
            </div>
          ) : (
            data.vehicles.map((v: DriverVehicle) => (
              <div key={v.plate} className="py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                    <Car className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white truncate">
                      {v.model || 'UAE VEHICLE'}
                    </div>
                    <div className="text-[10.5px] text-slate-500">{v.color} · {v.category}</div>
                  </div>
                </div>
                <MiniUaePlateBadge plate={v.plate} />
              </div>
            ))
          )}
        </div>
      </div>

      {/* Bottom Sheet: Top-Up Balance Selector */}
      <AnimatePresence>
        {topUpSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setTopUpSheetOpen(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {isAr ? 'اختر مبلغ الشحن' : 'Top-up balance'}
                </h3>
                <button
                  type="button"
                  onClick={() => setTopUpSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[50, 100, 200, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCustomTopUpAmt(amt)}
                    className={`min-h-[48px] rounded-2xl border font-mono text-sm font-extrabold cursor-pointer transition-colors ${
                      customTopUpAmt === amt
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    +{amt}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setTopUpSheetOpen(false);
                  onTopUp(customTopUpAmt);
                }}
                className="w-full min-h-[48px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white text-sm font-extrabold cursor-pointer"
              >
                {isAr ? `شحن ${customTopUpAmt} د.إ الآن` : `Top up AED ${customTopUpAmt} Now`}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Sheet: Auto Top-Up Configurator */}
      <AnimatePresence>
        {autoSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !savingAuto && setAutoSheetOpen(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {isAr ? 'إعداد التعبئة التلقائية' : 'Auto top-up settings'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isAr ? 'شحن تلقائي عندما ينخفض رصيد محفظتك' : 'Automatically reload when your balance gets low'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? 'عندما ينخفض الرصيد عن:' : 'When balance drops below:'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[20, 30, 50].map((th) => (
                      <button
                        key={th}
                        type="button"
                        onClick={() => setAutoThreshold(th)}
                        className={`min-h-[42px] rounded-xl border text-xs font-mono font-extrabold cursor-pointer ${
                          autoThreshold === th
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-500 dark:text-slate-950'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        AED {th}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? 'مبلغ التعبئة التلقائية:' : 'Auto-reload amount:'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[50, 100, 200].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAutoAmount(amt)}
                        className={`min-h-[42px] rounded-xl border text-xs font-mono font-extrabold cursor-pointer ${
                          autoAmount === amt
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-500 dark:text-slate-950'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        +AED {amt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {autoEnabled && (
                  <button
                    type="button"
                    disabled={savingAuto}
                    onClick={() => handleSaveAutoTopUp(false)}
                    className="min-h-[46px] px-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-extrabold cursor-pointer"
                  >
                    {isAr ? 'إيقاف' : 'Turn Off'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingAuto}
                  onClick={() => handleSaveAutoTopUp(true)}
                  className="flex-1 min-h-[46px] rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 text-white text-xs font-extrabold cursor-pointer"
                >
                  {savingAuto
                    ? isAr ? 'جاري الحفظ...' : 'Saving...'
                    : isAr ? 'تفعيل التعبئة التلقائية' : 'Enable Auto Top-Up'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ============================================================================
 * 3. ACTIVITIES MODERN SUMMARY & DATE-GROUPED TRANSACTION HISTORY (Screenshot 3)
 * ============================================================================ */
interface ActivitiesSummaryAndHistoryProps {
  receipts: DriverReceipt[];
  zones: ParkingZone[];
  unpaidCases: InspectionCase[];
  isAr: boolean;
  onOpenFinesView: () => void;
}

export function ActivitiesSummaryAndHistory({
  receipts,
  zones,
  unpaidCases,
  isAr,
  onOpenFinesView,
}: ActivitiesSummaryAndHistoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPill, setFilterPill] = useState<'all' | 'wallets' | 'vehicles' | 'services' | 'payments'>('all');

  const finesTotalAed = useMemo(
    () => unpaidCases.reduce((sum, c) => sum + (c.fineAed || 0), 0),
    [unpaidCases]
  );

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (filterPill === 'wallets' && r.kind !== 'wallet_topup') return false;
      if (filterPill === 'vehicles' && !r.plate) return false;
      if (filterPill === 'services' && r.kind !== 'parking_booking' && r.kind !== 'parking_extension') return false;
      if (filterPill === 'payments' && r.kind !== 'fine_settlement' && r.kind !== 'parking_booking') return false;
      if (!q) return true;
      const zone = r.zoneId ? zones.find((z) => z.id === r.zoneId) : undefined;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.plate || '').toLowerCase().includes(q) ||
        r.referenceCode.toLowerCase().includes(q) ||
        (zone?.name || '').toLowerCase().includes(q)
      );
    });
  }, [receipts, zones, searchQuery, filterPill]);

  // Group transactions by human-friendly date label (Matches Screenshot 3)
  const groupedByDate = useMemo(() => {
    const groups: Array<{ dateLabel: string; items: DriverReceipt[] }> = [];
    const map = new Map<string, DriverReceipt[]>();
    const todayStr = new Date().toDateString();
    filteredReceipts.forEach((r) => {
      const d = new Date(r.createdAt);
      const label =
        d.toDateString() === todayStr
          ? isAr
            ? 'اليوم'
            : 'Today'
          : d.toLocaleDateString(isAr ? 'ar-AE' : 'en-US', { month: 'long', day: 'numeric' });
      const arr = map.get(label) || [];
      arr.push(r);
      map.set(label, arr);
    });
    map.forEach((items, dateLabel) => groups.push({ dateLabel, items }));
    return groups;
  }, [filteredReceipts, isAr]);

  const pills: Array<{ id: typeof filterPill; label: string }> = [
    { id: 'all', label: isAr ? 'الكل' : 'All' },
    { id: 'wallets', label: isAr ? 'المحفظة' : 'Wallets' },
    { id: 'vehicles', label: isAr ? 'المركبات' : 'Vehicles' },
    { id: 'services', label: isAr ? 'المواقف' : 'Services' },
    { id: 'payments', label: isAr ? 'المدفوعات' : 'Payments' },
  ];

  return (
    <div className="space-y-4">
      {/* Search Bar (Matches Screenshot 3) */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={isAr ? 'ابحث برقم اللوحة أو المنطقة أو المرجع...' : 'Search by plate, zone, or reference...'}
          className="w-full min-h-[44px] ps-10 pe-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]/40"
        />
      </div>

      {/* Fines & Unpaid Fees Summary Card (Matches Screenshot 3) */}
      <div className="space-y-2">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white px-0.5">
          {isAr ? 'المخالفات والرسوم غير المسددة' : 'Fines & unpaid fees'}
        </h3>
        <div className="rounded-[22px] bg-[#EDF3F6] dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 p-4 space-y-4">
          <div className="grid grid-cols-2 divide-x divide-slate-200/90 dark:divide-slate-800 text-center">
            <div className="px-2">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isAr ? 'المخالفات' : 'Fines'}
              </div>
              <div className={`text-xl font-extrabold font-mono tabular-nums mt-1 ${finesTotalAed > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                AED {finesTotalAed}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isAr ? 'رسوم غير مسددة' : 'Unpaid fees'}
              </div>
              <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
                AED 0
              </div>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            onClick={onOpenFinesView}
            className="w-full min-h-[46px] rounded-2xl bg-slate-950 hover:bg-slate-900 dark:bg-white dark:text-slate-950 text-white text-xs font-extrabold cursor-pointer shadow-xs"
          >
            {unpaidCases.length > 0
              ? isAr
                ? `عرض وسداد (${unpaidCases.length})`
                : `View & Pay (${unpaidCases.length})`
              : isAr
                ? 'عرض التفاصيل'
                : 'View'}
          </motion.button>
        </div>
      </div>

      {/* Transaction History + Animated Filter Pills (Matches Screenshot 3) */}
      <div className="space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white px-0.5">
          {isAr ? 'سجل المعاملات' : 'Transaction history'}
        </h3>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {pills.map((pill) => {
            const active = filterPill === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilterPill(pill.id)}
                className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs'
                    : 'bg-[#E9F0F5] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {groupedByDate.length === 0 ? (
          <div className="rounded-[22px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
            {isAr ? 'لا توجد معاملات مطابقة' : 'No matching transactions found'}
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByDate.map((group) => (
              <div key={group.dateLabel} className="space-y-2">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 px-1">
                  {group.dateLabel}
                </div>
                <div className="space-y-2">
                  {group.items.map((rcp) => {
                    const zone = rcp.zoneId ? zones.find((z) => z.id === rcp.zoneId) : undefined;
                    return (
                      <motion.div
                        key={rcp.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-[20px] bg-[#EDF3F6] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 shrink-0">
                            {rcp.kind === 'wallet_topup' ? (
                              <Wallet className="w-4.5 h-4.5 text-[#0054A6]" />
                            ) : rcp.kind === 'fine_settlement' ? (
                              <AlertTriangle className="w-4.5 h-4.5 text-rose-500" />
                            ) : (
                              <CreditCard className="w-4.5 h-4.5 text-[#0054A6]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                              AED {rcp.totalAed.toFixed(rcp.totalAed % 1 === 0 ? 0 : 2)}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                              {zone ? zone.name : rcp.title}
                            </div>
                          </div>
                        </div>

                        {rcp.plate ? (
                          <MiniUaePlateBadge plate={rcp.plate} />
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                            {rcp.paymentMethod}
                          </span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
