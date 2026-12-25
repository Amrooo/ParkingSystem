import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  Bell,
  BellRing,
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  FileWarning,
  History,
  Image as ImageIcon,
  MapPin,
  Radio,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  FieldFollowUp,
  InspectionCase,
  ObservedVehicleRecord,
  OpsIncident,
  ParkingArea,
  ParkingSpace,
  ParkingZone,
} from '../types/parkingHub';
import type { ClientPortalNotification } from './PortalNotificationsBell';
import { pickLang, type Language } from '../i18n/translations';
import { UaeLicensePlate } from './UaePlateAndDossier';
import type { EmirateShortCode } from './PlatePhotoScanner';

export type VehicleArchiveAction =
  | 'verified_compliant'
  | 'grace_started'
  | 'violation_submitted'
  | 'cleared'
  | 'inquired';

export interface InspectedVehicleRecord {
  id: string;
  plate: string;
  emirate?: EmirateShortCode;
  areaId: string;
  zoneId: string;
  spaceId: string;
  spaceType: 'Standard' | 'POD' | 'EV' | 'Restricted';
  inspectedAt: string;
  inspectorName: string;
  compliant: boolean;
  zeroGrace: boolean;
  summary: string;
  fineType?: string;
  fineAed?: number;
  caseId?: string;
  photoUrl?: string;
  reinspectPhotoUrl?: string;
  actionTaken: VehicleArchiveAction;
  vehicleMakeModel?: string;
  vehicleColor?: string;
}

export interface CustomerPaidSessionItem {
  plate: string;
  areaId: string;
  zoneId: string;
  spaceId: string;
  spaceType: 'Standard' | 'POD' | 'EV' | 'Restricted';
  validUntil: string;
  bookedAt: string;
  durationMinutes: number;
  totalAed: number;
  paymentMethod: string;
  referenceCode: string;
  vehicleModel?: string;
  driverId?: string | null;
}

export type UnifiedVehicleState = 'paid' | 'grace' | 'under_review' | 'violation';

export interface UnifiedVehicleProfile {
  key: string;
  plate: string;
  areaId: string;
  areaName?: string;
  zoneId: string;
  zoneName?: string;
  spaceId: string;
  spaceType: 'Standard' | 'POD' | 'EV' | 'Restricted';
  isLiveParked: boolean;
  isNew: boolean;
  hasViolation: boolean;
  hasNotification: boolean;
  unreadNotificationCount: number;
  state: UnifiedVehicleState;
  paymentStatus: string;
  sourceLabel: string;
  lastUpdatedAt: string;
  summary: string;
  inspectorName?: string;
  vehicleMakeModel?: string;
  vehicleColor?: string;
  paidSession?: CustomerPaidSessionItem;
  liveSpace?: ParkingSpace;
  activeFollowUp?: FieldFollowUp;
  latestCitation?: InspectionCase;
  citations: InspectionCase[];
  returnedCase?: InspectionCase;
  linkedTask?: OpsIncident;
  notifications: ClientPortalNotification[];
  photos: Array<{ url: string; label: string; timestamp?: string }>;
  archiveHistory: InspectedVehicleRecord[];
}

function normalizePlateKey(plate: string): string {
  return plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function formatCountdown(dueAtIso: string, nowMs: number) {
  const remainingSec = Math.max(0, Math.ceil((new Date(dueAtIso).getTime() - nowMs) / 1000));
  const mm = Math.floor(remainingSec / 60);
  const ss = remainingSec % 60;
  return {
    label: `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`,
    remainingSec,
    pctRemaining: Math.max(0, Math.min(100, (remainingSec / 300) * 100)),
  };
}

interface InquiryModalProps {
  open: boolean;
  lang: Language;
  checkResult: any | null;
  plate: string;
  areaId: string;
  zoneId: string;
  spaceId: string;
  spaceType: 'Standard' | 'POD' | 'EV' | 'Restricted';
  caseReferenceId?: string;
  evidencePhotoUrl: string;
  activeFollowUp: FieldFollowUp | null;
  activeReinspectFollowUp: FieldFollowUp | null;
  reinspectPresence: '' | 'present' | 'left';
  fineType: string;
  fineAed: number;
  fineNote: string;
  busy: boolean;
  nowMs: number;
  anprReading?: string | null;
  anprReadingBusy?: boolean;
  previousCountForPlate: number;
  onClose: () => void;
  onStartGrace: () => void;
  onClearFollowUp: (id: string) => void;
  onChangeReinspectPresence: (v: '' | 'present' | 'left') => void;
  onChangeFineNote: (note: string) => void;
  onTakePhotoInModal: () => void;
  onUploadPhotoInModal: (file?: File) => void;
  onCloseCarNotAvailable: (followUpId: string, note: string) => void;
  onSubmitViolationNow: () => void;
  onOpenCustomizeViolation: () => void;
  onArchiveAndNext: () => void;
  onOpenVehicleArchive: (plateFilter?: string) => void;
}

export function InspectorInquiryResultModal({
  open,
  lang,
  checkResult,
  plate,
  areaId,
  zoneId,
  spaceId,
  spaceType,
  caseReferenceId,
  evidencePhotoUrl,
  activeFollowUp,
  activeReinspectFollowUp,
  reinspectPresence,
  fineType,
  fineAed,
  fineNote,
  busy,
  nowMs,
  anprReading,
  anprReadingBusy,
  previousCountForPlate,
  onClose,
  onStartGrace,
  onClearFollowUp,
  onChangeReinspectPresence,
  onChangeFineNote,
  onTakePhotoInModal,
  onUploadPhotoInModal,
  onCloseCarNotAvailable,
  onSubmitViolationNow,
  onOpenCustomizeViolation,
  onArchiveAndNext,
  onOpenVehicleArchive,
}: InquiryModalProps) {
  if (!open || !checkResult) return null;

  const isCompliant = Boolean(checkResult.compliant);
  const isZeroGrace = Boolean(checkResult.zeroGrace);
  const graceMins = Math.max(
    1,
    Number(
      checkResult.graceMinutes ||
        (typeof checkResult.summary === 'string'
          ? (checkResult.summary.match(/(\d+)\s*m\s*grace/i)?.[1] ?? 10)
          : 10)
    ) || 10
  );
  const effectiveFollowUp = activeReinspectFollowUp || activeFollowUp;
  const followUpCd = effectiveFollowUp ? formatCountdown(effectiveFollowUp.dueAt, nowMs) : null;
  const isGraceRunning = Boolean(followUpCd && followUpCd.remainingSec > 0);
  const isGraceExpired = Boolean(followUpCd && followUpCd.remainingSec <= 0);
  const isPostGraceViolation = !isCompliant && !isZeroGrace && Boolean(activeReinspectFollowUp || isGraceExpired);
  const resolvedRefId = caseReferenceId || effectiveFollowUp?.caseId || effectiveFollowUp?.id || '';
  const needsReinspectConfirmation = Boolean(isPostGraceViolation && reinspectPresence !== 'present');
  const canSubmitDirectViolation =
    !isCompliant &&
    (isZeroGrace || isGraceExpired) &&
    Boolean(evidencePhotoUrl) &&
    !needsReinspectConfirmation;

  const toneHeader = isCompliant
    ? 'from-emerald-600 via-teal-600 to-emerald-700'
    : isZeroGrace || isPostGraceViolation
      ? 'from-rose-600 via-red-600 to-rose-700'
      : 'from-amber-500 via-orange-500 to-amber-600';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1350] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88dvh] overflow-hidden bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Top Verdict Banner */}
        <div className={`bg-gradient-to-r ${toneHeader} text-white px-4 py-3 relative`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                {isCompliant ? (
                  <ShieldCheck className="w-5 h-5 text-white" />
                ) : isZeroGrace || isPostGraceViolation ? (
                  <ShieldAlert className="w-5 h-5 text-white" />
                ) : (
                  <Clock className="w-5 h-5 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-[15px] font-extrabold leading-tight truncate">
                    {isCompliant
                      ? pickLang(lang, { en: 'Compliant — Valid Payment / Permit', ar: 'مركبة ملتزمة — دفع / تصريح ساري' })
                      : isZeroGrace
                        ? pickLang(lang, { en: 'Rule Violation — Immediate Audit', ar: 'مخالفة ضوابط — إرسال فوري للتدقيق' })
                        : isPostGraceViolation
                          ? pickLang(lang, { en: 'Grace Expired — Re-Inspect Vehicle', ar: 'انتهت المهلة — إعادة تفتيش المركبة' })
                          : isGraceRunning
                            ? pickLang(lang, {
                                en: `Grace Running · ${followUpCd?.label || ''} Left`,
                                ar: `المهلة جارية · متبقي ${followUpCd?.label || ''}`,
                              })
                            : pickLang(lang, {
                                en: `Unpaid — ${graceMins}m Grace Required`,
                                ar: `غير مدفوع — يتطلب مهلة ${graceMins} دقائق`,
                              })}
                  </h2>
                  {resolvedRefId && (
                    <span className="px-2 py-0.5 rounded-md bg-white/20 border border-white/25 font-mono text-[10px] font-bold text-white">
                      {resolvedRefId}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              aria-label="Close inquiry popup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body — Compact, Clean & Popup-Native */}
        <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
          {/* Unified Compact Identity & Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <UaeLicensePlate plate={checkResult.plate || plate} size="sm" />
                {previousCountForPlate > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenVehicleArchive(checkResult.plate || plate)}
                    className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer hover:bg-indigo-100"
                  >
                    {previousCountForPlate} {pickLang(lang, { en: 'prev', ar: 'سابق' })}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono font-bold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#0054A6]" />
                  {areaId} · {zoneId || '—'} · {spaceId || '—'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-[#0054A6] dark:text-sky-300 text-[10px]">
                  {spaceType}
                </span>
              </div>
            </div>

            {!isCompliant && !isZeroGrace && effectiveFollowUp && followUpCd ? (
              <div
                className={`px-3 py-1.5 rounded-xl border text-end shrink-0 ${
                  isGraceExpired
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                }`}
              >
                <div className="font-mono text-sm font-black tabular-nums leading-none">
                  {followUpCd.label}
                </div>
                <div className="text-[9.5px] font-bold mt-0.5">
                  {isGraceExpired
                    ? pickLang(lang, { en: 'Grace Ended', ar: 'انتهت المهلة' })
                    : pickLang(lang, { en: 'Grace Active', ar: 'مهلة نشطة' })}
                </div>
              </div>
            ) : (
              evidencePhotoUrl && !isPostGraceViolation && (
                <img
                  src={evidencePhotoUrl}
                  alt="Stamped vehicle evidence"
                  className="w-20 h-14 object-cover rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 shrink-0"
                />
              )
            )}
          </div>

          {/* Concise Finding Line (Only Shown When Not Redundant With Post-Grace Header) */}
          {!isPostGraceViolation && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs leading-snug ${
                isCompliant
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                  : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100'
              }`}
            >
              {checkResult.summary}
            </div>
          )}

          {/* Post-Grace Re-Inspection Workflow (Clean 3-Step Guided Flow) */}
          {isPostGraceViolation && effectiveFollowUp ? (
            <div className="space-y-3">
              {/* Step 1: Segmented Vehicle Presence Toggle */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {pickLang(lang, { en: '1. Vehicle on Site?', ar: '1. هل المركبة متواجدة؟' })}
                </div>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => onChangeReinspectPresence('present')}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      reinspectPresence === 'present'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <Car className="w-4 h-4 shrink-0" />
                    <span>{pickLang(lang, { en: 'Vehicle Exists', ar: 'المركبة موجودة' })}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeReinspectPresence('left')}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      reinspectPresence === 'left'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>{pickLang(lang, { en: 'Car Not Available', ar: 'غير متواجدة' })}</span>
                  </button>
                </div>
              </div>

              {/* Step 2: Photo Evidence + Live ANPR Plate Reading */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {pickLang(lang, { en: '2. Photo & Auto ANPR Check', ar: '2. صورة الإثبات وقراءة اللوحة' })}
                  </div>
                  {anprReadingBusy ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-[#0054A6] dark:text-sky-300 text-[10px] font-bold">
                      <ScanLine className="w-3 h-3 animate-pulse" />
                      {pickLang(lang, { en: 'Reading plate...', ar: 'جاري قراءة اللوحة...' })}
                    </span>
                  ) : anprReading ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-extrabold">
                      ANPR: {anprReading}
                    </span>
                  ) : evidencePhotoUrl ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                      {pickLang(lang, { en: 'Stamped ✓', ar: 'مختومة ✓' })}
                    </span>
                  ) : null}
                </div>

                {evidencePhotoUrl ? (
                  <div className="flex items-center gap-2.5 p-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50">
                    <img
                      src={evidencePhotoUrl}
                      alt="Re-inspection stamped evidence"
                      className="w-24 h-16 object-cover rounded-xl bg-slate-950 shrink-0"
                    />
                    <div className="flex-1 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onTakePhotoInModal}
                        className="min-h-[36px] px-2.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Retake', ar: 'تصوير' })}</span>
                      </button>
                      <label className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0054A6]" />
                        <span>{pickLang(lang, { en: 'Upload', ar: 'رفع' })}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            onUploadPhotoInModal(e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onTakePhotoInModal}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0F2942] hover:bg-[#0054A6] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{pickLang(lang, { en: 'Take Photo', ar: 'التقاط صورة' })}</span>
                    </button>
                    <label className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#0054A6] text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#0054A6]" />
                      <span>{pickLang(lang, { en: 'Upload Photo', ar: 'رفع صورة' })}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          onUploadPhotoInModal(e.target.files?.[0]);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Step 3: 1-Tap Quick Note Chips + Single-Line Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {pickLang(lang, { en: '3. Note', ar: '3. الملاحظة' })}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {(reinspectPresence === 'left'
                      ? [
                          { en: 'Vehicle departed', ar: 'غادرت المركبة' },
                          { en: 'Bay empty now', ar: 'الموقف فارغ الآن' },
                        ]
                      : [
                          { en: 'Still parked unpaid', ar: 'متوقفة دون دفع' },
                          { en: 'Grace expired', ar: 'انتهت المهلة' },
                        ]
                    ).map((chip) => {
                      const txt = lang === 'ar' ? chip.ar : chip.en;
                      return (
                        <button
                          key={chip.en}
                          type="button"
                          onClick={() => onChangeFineNote(txt)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                            fineNote === txt
                              ? 'bg-[#0054A6] text-white border-[#0054A6]'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          + {txt}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  type="text"
                  value={fineNote}
                  onChange={(e) => onChangeFineNote(e.target.value)}
                  placeholder={pickLang(lang, {
                    en: 'Optional field note...',
                    ar: 'ملاحظة ميدانية اختيارية...',
                  })}
                  className="w-full h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 text-xs text-slate-900 dark:text-white focus:border-[#0054A6] outline-none"
                />
              </div>

              {/* Clean Context-Aware Primary Action */}
              <div className="pt-1 space-y-1.5">
                {reinspectPresence === 'left' ? (
                  <button
                    type="button"
                    disabled={busy || !evidencePhotoUrl}
                    onClick={() => onCloseCarNotAvailable(effectiveFollowUp.id, fineNote)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {pickLang(lang, {
                        en: 'Confirm Slot Empty & Close Case',
                        ar: 'تأكيد الموقف فارغ وإغلاق الحالة',
                      })}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || reinspectPresence !== 'present' || !evidencePhotoUrl}
                    onClick={onSubmitViolationNow}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      {pickLang(lang, {
                        en: `Submit Violation (AED ${fineAed})`,
                        ar: `إرسال كمخالفة مقترحة (${fineAed} د.إ)`,
                      })}
                    </span>
                  </button>
                )}
                {(!reinspectPresence || !evidencePhotoUrl) && (
                  <p className="text-center text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    {!reinspectPresence
                      ? pickLang(lang, {
                          en: 'Select whether the vehicle is still parked or departed, then attach a photo.',
                          ar: 'اختر ما إذا كانت المركبة لا تزال متوقفة أو غادرت ثم أرفق الصورة.',
                        })
                      : reinspectPresence === 'present'
                        ? pickLang(lang, {
                            en: 'Take or upload a vehicle photo — violation will be submitted automatically.',
                            ar: 'التقط أو ارفع صورة المركبة — سيتم تسجيل المخالفة تلقائياً.',
                          })
                        : pickLang(lang, {
                            en: 'Capture or upload an empty-slot photo, then confirm to mark bay empty.',
                            ar: 'التقط أو ارفع صورة الموقف الفارغ ثم أكّد لتحرير الموقف.',
                          })}
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* Smart Contextual Action Buttons (First-Time Check / Running Grace / Compliant / Zero-Grace) */
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {pickLang(lang, { en: 'Recommended Action', ar: 'الإجراء المقترح' })}
              </div>

              {isCompliant ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onArchiveAndNext}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Done · Next Vehicle', ar: 'تم · المركبة التالية' })}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCustomizeViolation}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-rose-400 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-500" />
                    <span>{pickLang(lang, { en: 'Report Rule Violation', ar: 'الإبلاغ عن مخالفة ضوابط' })}</span>
                  </button>
                </div>
              ) : !isZeroGrace && !effectiveFollowUp ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onStartGrace}
                    className="sm:col-span-2 min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Clock className="w-4 h-4" />
                    <span>
                      {pickLang(lang, {
                        en: `Start ${graceMins}-Min Grace Timer`,
                        ar: `بدء مهلة ${graceMins} دقائق`,
                      })}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-50"
                  >
                    {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
                  </button>
                </div>
              ) : !isZeroGrace && isGraceRunning && effectiveFollowUp ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onArchiveAndNext}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ScanLine className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Keep Grace · Next Car', ar: 'إبقاء المهلة · مركبة تالية' })}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onClearFollowUp(effectiveFollowUp.id)}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {canSubmitDirectViolation ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onSubmitViolationNow}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      <span>
                        {pickLang(lang, {
                          en: `Submit Proposed Violation (${fineType} · AED ${fineAed})`,
                          ar: `إرسال مخالفة مقترحة للتدقيق (${fineAed} د.إ)`,
                        })}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenCustomizeViolation}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>
                        {pickLang(lang, {
                          en: 'Review & Submit Violation Details',
                          ar: 'مراجعة وتعديل تفاصيل المخالفة',
                        })}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenCustomizeViolation}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {pickLang(lang, { en: 'Edit Violation / Note', ar: 'تعديل النوع / الملاحظة' })}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

type GridFilterKey = 'all' | 'paid' | 'grace' | 'under_review' | 'violation' | 'photos';

interface ArchiveViewProps {
  lang: Language;
  records: InspectedVehicleRecord[];
  customerPaidSessions: CustomerPaidSessionItem[];
  areaCases: InspectionCase[];
  spaces: ParkingSpace[];
  zones: ParkingZone[];
  parkingAreas: ParkingArea[];
  selectedAreaId: string;
  onChangeAreaId: (areaId: string) => void;
  followUps: FieldFollowUp[];
  recentCitations: InspectionCase[];
  returnedCases: InspectionCase[];
  observedVehicles?: ObservedVehicleRecord[];
  myTasks: OpsIncident[];
  notifications: ClientPortalNotification[];
  nowMs: number;
  busy?: boolean;
  initialSearch?: string;
  onRefresh: () => void;
  onReinspectVehicle: (rec: {
    plate: string;
    zoneId: string;
    spaceId: string;
    spaceType?: string;
    followUpId?: string;
    openViolationPanel?: boolean;
  }) => void;
  onClearFollowUp: (id: string) => void;
}

export function InspectorVehiclesArchiveView({
  lang,
  records,
  customerPaidSessions,
  areaCases,
  spaces,
  zones,
  parkingAreas,
  selectedAreaId,
  onChangeAreaId,
  followUps,
  recentCitations,
  returnedCases,
  observedVehicles = [],
  myTasks,
  notifications,
  nowMs,
  busy = false,
  initialSearch = '',
  onRefresh,
  onReinspectVehicle,
  onClearFollowUp,
}: ArchiveViewProps) {
  const isAr = lang === 'ar';
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<GridFilterKey>('all');
  const [violationTypeFilter, setViolationTypeFilter] = useState<'ALL' | InspectionCase['violationType']>('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState<'all' | '1h' | 'today' | '24h' | 'yesterday' | '7d' | 'custom'>('all');
  const [customDateFilter, setCustomDateFilter] = useState<string>('');
  const [selectedProfileKey, setSelectedProfileKey] = useState<string | null>(null);
  const [expandedNotifGroups, setExpandedNotifGroups] = useState<Record<string, boolean>>({});
  const [showAllNotifs, setShowAllNotifs] = useState<boolean>(false);
  const [lightboxUrl, setLightboxUrl] = useState<{ url: string; caption: string } | null>(null);

  useEffect(() => {
    setShowAllNotifs(false);
    setExpandedNotifGroups({});
  }, [selectedProfileKey]);

  const zoneById = useMemo(() => {
    const map = new Map<string, ParkingZone>();
    zones.forEach((z) => map.set(z.id, z));
    return map;
  }, [zones]);

  const areaById = useMemo(() => {
    const map = new Map<string, ParkingArea>();
    parkingAreas.forEach((a) => map.set(a.id, a));
    return map;
  }, [parkingAreas]);

  const allowedZoneIds = useMemo(() => {
    if (!selectedAreaId || selectedAreaId === 'ALL' || parkingAreas.length === 0) return null;
    const set = new Set<string>();
    zones.forEach((z) => {
      if (z.areaId === selectedAreaId) set.add(z.id);
    });
    return set;
  }, [zones, selectedAreaId, parkingAreas.length]);

  const isInOperatingArea = (zoneId?: string, areaId?: string) => {
    if (!allowedZoneIds) return true;
    if (zoneId && allowedZoneIds.has(zoneId)) return true;
    if (!zoneId && areaId && areaId === selectedAreaId) return true;
    return false;
  };

  // Build unified live grid strictly for the inspector's operating Parking Area:
  // ONLY real vehicles from: (1) Customer App Paid Sessions, (2) 10m Grace Period, (3) Under Review (Operations Audit), (4) Violated
  const unifiedProfiles = useMemo<UnifiedVehicleProfile[]>(() => {
    const map = new Map<string, UnifiedVehicleProfile>();

    const ensureProfile = (
      plateRaw: string,
      fallbackKey: string,
      seed: {
        zoneId?: string;
        areaId?: string;
        spaceId?: string;
        spaceType?: 'Standard' | 'POD' | 'EV' | 'Restricted';
        timestamp?: string;
        summary?: string;
        sourceLabel?: string;
      }
    ): UnifiedVehicleProfile => {
      const cleanPlate = plateRaw.trim();
      const key = cleanPlate ? `PLATE:${normalizePlateKey(cleanPlate)}` : fallbackKey;
      const existing = map.get(key);
      if (existing) {
        if (seed.zoneId && !existing.zoneId) existing.zoneId = seed.zoneId;
        if (seed.spaceId && !existing.spaceId) existing.spaceId = seed.spaceId;
        if (seed.timestamp && new Date(seed.timestamp).getTime() > new Date(existing.lastUpdatedAt).getTime()) {
          existing.lastUpdatedAt = seed.timestamp;
        }
        return existing;
      }
      const z = seed.zoneId ? zoneById.get(seed.zoneId) : undefined;
      const resolvedAreaId = z?.areaId || seed.areaId || (selectedAreaId !== 'ALL' ? selectedAreaId : 'PA-04');
      const area = areaById.get(resolvedAreaId);
      const created: UnifiedVehicleProfile = {
        key,
        plate: cleanPlate || (seed.spaceId ? `BAY ${seed.spaceId}` : 'VEHICLE'),
        areaId: resolvedAreaId,
        areaName: area?.name,
        zoneId: seed.zoneId || '',
        zoneName: z?.name,
        spaceId: seed.spaceId || '',
        spaceType: seed.spaceType || 'Standard',
        isLiveParked: false,
        isNew: false,
        hasViolation: false,
        hasNotification: false,
        unreadNotificationCount: 0,
        state: 'paid',
        paymentStatus: 'unknown',
        sourceLabel: seed.sourceLabel || 'Customer App',
        lastUpdatedAt: seed.timestamp || new Date().toISOString(),
        summary: seed.summary || '',
        notifications: [],
        citations: [],
        photos: [],
        archiveHistory: [],
      };
      map.set(key, created);
      return created;
    };

    const addUniquePhoto = (p: UnifiedVehicleProfile, url: string | undefined, label: string, timestamp?: string) => {
      if (!url) return;
      if (!p.photos.some((ph) => ph.url === url)) {
        p.photos.push({ url, label, timestamp });
      }
    };

    // 1. REAL Paid Vehicles Logged from the Customer App (in Inspector's Operating Area)
    for (const sess of customerPaidSessions) {
      if (!isInOperatingArea(sess.zoneId, sess.areaId)) continue;
      const p = ensureProfile(sess.plate, `PAID:${sess.plate}`, {
        zoneId: sess.zoneId,
        areaId: sess.areaId,
        spaceId: sess.spaceId,
        spaceType: sess.spaceType,
        timestamp: sess.bookedAt,
        sourceLabel: `Customer App · ${sess.paymentMethod}`,
      });
      p.paidSession = sess;
      p.isLiveParked = true;
      p.paymentStatus = 'paid';
      p.zoneId = sess.zoneId;
      if (sess.spaceId) p.spaceId = sess.spaceId;
      p.spaceType = sess.spaceType;
      if (sess.vehicleModel) p.vehicleMakeModel = sess.vehicleModel;
      const validTime = new Date(sess.validUntil).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      p.summary = pickLang(lang, {
        en: `Paid via Customer App (${sess.paymentMethod}) · Valid until ${validTime}${sess.totalAed > 0 ? ` · AED ${sess.totalAed.toFixed(2)}` : ''}`,
        ar: `مدفوع عبر تطبيق العميل (${sess.paymentMethod}) · ساري حتى ${validTime}${sess.totalAed > 0 ? ` · ${sess.totalAed.toFixed(2)} د.إ` : ''}`,
      });
    }

    // 2. Active 10-Minute Grace Period Vehicles (in Inspector's Operating Area)
    for (const fu of followUps) {
      if (fu.status !== 'open') continue;
      if (!isInOperatingArea(fu.zoneId)) continue;
      const p = ensureProfile(fu.plate, `FU:${fu.id}`, {
        zoneId: fu.zoneId,
        spaceId: fu.spaceId,
        timestamp: fu.openedAt,
        sourceLabel: '10m Grace Period',
      });
      p.activeFollowUp = fu;
      p.isLiveParked = true;
      if (p.paymentStatus === 'unknown') p.paymentStatus = 'grace_period';
      const expired = new Date(fu.dueAt).getTime() <= nowMs;
      if (expired) p.hasViolation = true;
      if (fu.inspector) p.inspectorName = fu.inspector;
      p.summary = expired
        ? pickLang(lang, {
            en: '5-minute grace expired — auto-flagged as violation suggestion',
            ar: 'انتهت مهلة الـ 5 دقائق — تم التحويل تلقائياً لمخالفة مقترحة',
          })
        : pickLang(lang, {
            en: 'In 5-minute grace period — monitoring for payment or departure',
            ar: 'في فترة السماح (5 دقائق) — قيد المتابعة للدفع أو المغادرة',
          });
      addUniquePhoto(p, fu.initialPhotoUrl, pickLang(lang, { en: 'Initial Grace Photo', ar: 'صورة بدء المهلة' }), fu.openedAt);
      addUniquePhoto(
        p,
        fu.reinspectPhotoUrl,
        pickLang(lang, { en: 'Re-Inspection Photo', ar: 'صورة إعادة الفحص' }),
        fu.dueAt
      );
    }

    // 3. All Robot (RMS) & Field Inspector Cases (including initial_capture & 5m grace, using system-corrected canonical plate)
    const dedupCasesMap = new Map<string, InspectionCase>();
    for (const c of [...areaCases, ...returnedCases, ...recentCitations]) {
      if (!dedupCasesMap.has(c.id)) dedupCasesMap.set(c.id, c);
    }
    for (const c of dedupCasesMap.values()) {
      if (c.stage === 'rejected') continue;
      if (!isInOperatingArea(c.zoneId)) continue;
      const ts = c.initialObservation?.timestamp || c.decisionAt || new Date().toISOString();
      const isRobotSrc = Boolean(c.rmsMeta) || c.initialObservation?.sourceType === 'Robot';
      const p = ensureProfile(c.plate, `CASE:${c.id}`, {
        zoneId: c.zoneId,
        spaceId: c.spaceId,
        timestamp: ts,
        sourceLabel: isRobotSrc
          ? 'Robot (RMS)'
          : c.stage === 'awaiting_review' || c.stage === 'returned'
            ? 'Operations Audit'
            : 'Field Inspector',
      });
      if (c.stage === 'returned') {
        p.returnedCase = c;
        p.hasNotification = true;
      }
      if (!p.citations.some((existing) => existing.id === c.id)) {
        p.citations.push(c);
      }
      if (
        !p.latestCitation ||
        new Date(ts).getTime() >= new Date(p.latestCitation.initialObservation?.timestamp || 0).getTime()
      ) {
        p.latestCitation = c;
      }
      if (c.stage === 'confirmed' || c.stage === 'disputed') {
        p.hasViolation = true;
        if (p.paymentStatus === 'unknown') p.paymentStatus = 'unpaid';
      }
      p.summary = `${c.violationType}${c.notes ? ` — ${c.notes}` : ''}`;
      addUniquePhoto(p, c.initialObservation?.imageUrl, pickLang(lang, { en: 'Violation Evidence', ar: 'صورة المخالفة' }), ts);
      addUniquePhoto(
        p,
        c.repeatObservation?.imageUrl,
        pickLang(lang, { en: 'Re-Inspection Evidence', ar: 'صورة إعادة الفحص' }),
        c.repeatObservation?.timestamp
      );
    }

    // 3b. Unified Backend Observed Vehicles (every Robot or Inspector triggered plate after system correction)
    for (const ov of observedVehicles) {
      if (!isInOperatingArea(ov.zoneId, ov.areaId)) continue;
      if (ov.status === 'departed' || ov.status === 'rejected') continue;
      const p = ensureProfile(ov.plate, ov.id, {
        zoneId: ov.zoneId,
        areaId: ov.areaId,
        spaceId: ov.spaceId,
        spaceType: ov.spaceType === 'POD' || ov.spaceType === 'EV' || ov.spaceType === 'Restricted' ? ov.spaceType : 'Standard',
        timestamp: ov.lastSeenAt,
        sourceLabel:
          ov.source === 'robot_rms'
            ? 'Robot (RMS)'
            : ov.source === 'field_inspector'
              ? 'Field Inspector'
              : 'Customer App',
      });
      if (ov.vehicleModel && !p.vehicleMakeModel) p.vehicleMakeModel = ov.vehicleModel;
      if (ov.status === 'paid' && p.paymentStatus === 'unknown') p.paymentStatus = 'paid';
      if (ov.status === 'violation') p.hasViolation = true;
      if (ov.plateCorrected && ov.rawPlate) {
        p.summary = `${p.summary ? `${p.summary} · ` : ''}Corrected from ${ov.rawPlate}`;
      }
      addUniquePhoto(
        p,
        ov.photoUrl,
        ov.source === 'robot_rms'
          ? pickLang(lang, { en: 'Robot Capture Photo', ar: 'صورة الروبوت' })
          : pickLang(lang, { en: 'Inspector Photo', ar: 'صورة المفتش' }),
        ov.lastSeenAt
      );
    }

    // 4. Enrich existing area vehicles ONLY with matching live space telemetry, archived photos & notifications
    for (const sp of spaces) {
      if (!sp.plate) continue;
      const existing = map.get(`PLATE:${normalizePlateKey(sp.plate)}`);
      if (!existing) continue;
      existing.liveSpace = sp;
      if (sp.status !== 'free') existing.isLiveParked = true;
      if (!existing.spaceId) existing.spaceId = sp.code;
      existing.spaceType = sp.type === 'POD' || sp.type === 'EV' || sp.type === 'Restricted' ? sp.type : 'Standard';
      if (sp.vehicleType && !existing.vehicleMakeModel) existing.vehicleMakeModel = sp.vehicleType;
    }

    for (const rec of records) {
      const existing = map.get(`PLATE:${normalizePlateKey(rec.plate)}`);
      if (!existing) continue;
      existing.archiveHistory.push(rec);
      if (rec.inspectorName && !existing.inspectorName) existing.inspectorName = rec.inspectorName;
      if (rec.vehicleMakeModel && rec.vehicleMakeModel !== 'Unknown' && !existing.vehicleMakeModel) {
        existing.vehicleMakeModel = rec.vehicleMakeModel;
      }
      if (rec.vehicleColor && rec.vehicleColor !== 'Unknown') existing.vehicleColor = rec.vehicleColor;
      addUniquePhoto(existing, rec.photoUrl, pickLang(lang, { en: 'Initial Evidence', ar: 'الصورة الأولى' }), rec.inspectedAt);
      addUniquePhoto(
        existing,
        rec.reinspectPhotoUrl,
        pickLang(lang, { en: 'Re-Inspection Photo', ar: 'صورة إعادة الفحص' }),
        rec.inspectedAt
      );
    }

    for (const t of myTasks) {
      if (!t.plate) continue;
      const existing = map.get(`PLATE:${normalizePlateKey(t.plate)}`);
      if (!existing) continue;
      existing.linkedTask = t;
      existing.hasNotification = true;
      existing.unreadNotificationCount += 1;
    }

    for (const n of notifications) {
      if (!n.plate) continue;
      const existing = map.get(`PLATE:${normalizePlateKey(n.plate)}`);
      if (!existing) continue;
      existing.notifications.push(n);
      existing.hasNotification = true;
      if (!n.read) existing.unreadNotificationCount += 1;
    }

    // Finalize exact 4 states: violation | under_review | grace | paid
    const result = Array.from(map.values()).map((p) => {
      const z = p.zoneId ? zoneById.get(p.zoneId) : undefined;
      if (z) {
        p.zoneName = z.name;
        p.areaId = z.areaId || p.areaId;
        const area = areaById.get(p.areaId);
        if (area) p.areaName = area.name;
      }

      const isUnderReview = Boolean(
        p.latestCitation && (p.latestCitation.stage === 'awaiting_review' || p.latestCitation.stage === 'returned')
      );
      const isConfirmedViolation = Boolean(
        p.latestCitation && (p.latestCitation.stage === 'confirmed' || p.latestCitation.stage === 'disputed')
      );
      const isGraceOpen = Boolean(p.activeFollowUp && p.activeFollowUp.status === 'open');
      const isGraceExpired = Boolean(
        p.activeFollowUp && new Date(p.activeFollowUp.dueAt).getTime() <= nowMs
      );

      if (isUnderReview) {
        p.state = 'under_review';
      } else if (isConfirmedViolation || isGraceExpired) {
        p.state = 'violation';
        p.hasViolation = true;
      } else if (isGraceOpen) {
        p.state = 'grace';
      } else {
        p.state = 'paid';
      }

      p.isNew = p.unreadNotificationCount > 0;
      return p;
    });

    // Sort priority: Under Review -> Violated -> 10m Grace -> Paid (Customer App)
    const priority: Record<UnifiedVehicleState, number> = {
      under_review: 0,
      violation: 1,
      grace: 2,
      paid: 3,
    };
    // Sort each vehicle's citations & notifications strictly newest -> oldest
    for (const item of result) {
      item.citations.sort(
        (a, b) =>
          new Date(b.initialObservation?.timestamp || b.decisionAt || 0).getTime() -
          new Date(a.initialObservation?.timestamp || a.decisionAt || 0).getTime()
      );
      item.notifications.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    // Sort all vehicles & cases strictly from most recent to oldest
    return result.sort((a, b) => {
      const diff = new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime();
      if (diff !== 0) return diff;
      return priority[a.state] - priority[b.state];
    });
  }, [
    customerPaidSessions,
    areaCases,
    spaces,
    records,
    followUps,
    recentCitations,
    returnedCases,
    myTasks,
    notifications,
    nowMs,
    zoneById,
    areaById,
    allowedZoneIds,
    selectedAreaId,
    lang,
    isAr,
  ]);

  const counts = useMemo(() => {
    return {
      all: unifiedProfiles.length,
      paid: unifiedProfiles.filter((p) => p.state === 'paid').length,
      grace: unifiedProfiles.filter((p) => p.state === 'grace').length,
      under_review: unifiedProfiles.filter((p) => p.state === 'under_review').length,
      violation: unifiedProfiles.filter((p) => p.state === 'violation').length,
      photos: unifiedProfiles.filter((p) => p.photos.length > 0).length,
    };
  }, [unifiedProfiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowDate = new Date(nowMs);
    const startOfTodayMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
    const startOfYesterdayMs = startOfTodayMs - 86_400_000;
    return unifiedProfiles.filter((p) => {
      if (filter === 'paid' && p.state !== 'paid') return false;
      if (filter === 'grace' && p.state !== 'grace') return false;
      if (filter === 'under_review' && p.state !== 'under_review') return false;
      if (filter === 'violation' && p.state !== 'violation') return false;
      if (filter === 'photos' && p.photos.length === 0) return false;
      if (
        violationTypeFilter !== 'ALL' &&
        !p.citations.some((c) => c.violationType === violationTypeFilter)
      ) {
        return false;
      }
      if (dateRangeFilter !== 'all') {
        const ts = new Date(p.lastUpdatedAt).getTime();
        if (!Number.isFinite(ts)) return false;
        if (dateRangeFilter === '1h' && nowMs - ts > 3_600_000) return false;
        if (dateRangeFilter === 'today' && ts < startOfTodayMs) return false;
        if (dateRangeFilter === '24h' && nowMs - ts > 86_400_000) return false;
        if (dateRangeFilter === 'yesterday' && (ts < startOfYesterdayMs || ts >= startOfTodayMs)) return false;
        if (dateRangeFilter === '7d' && nowMs - ts > 7 * 86_400_000) return false;
        if (dateRangeFilter === 'custom' && customDateFilter) {
          const dObj = new Date(ts);
          const ymd = `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}-${String(dObj.getDate()).padStart(2, '0')}`;
          if (ymd !== customDateFilter) return false;
        }
      }
      if (!q) return true;
      return (
        p.plate.toLowerCase().includes(q) ||
        p.zoneId.toLowerCase().includes(q) ||
        p.spaceId.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q) ||
        p.citations.some(
          (c) =>
            c.id.toLowerCase().includes(q) ||
            c.violationType.toLowerCase().includes(q)
        ) ||
        p.notifications.some(
          (n) => n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)
        )
      );
    });
  }, [unifiedProfiles, search, filter, violationTypeFilter, dateRangeFilter, customDateFilter, nowMs]);

  const activeProfile = useMemo(
    () => (selectedProfileKey ? unifiedProfiles.find((p) => p.key === selectedProfileKey) || null : null),
    [selectedProfileKey, unifiedProfiles]
  );

  const stateBadge = (p: UnifiedVehicleProfile) => {
    if (p.returnedCase) {
      return {
        label: pickLang(lang, { en: 'Under Review · Returned', ar: 'قيد المراجعة · مُعادة' }),
        cls: 'bg-violet-600 text-white',
        borderCls: 'border-violet-300 dark:border-violet-800',
      };
    }
    if (p.state === 'under_review') {
      return {
        label: pickLang(lang, { en: 'Under Review', ar: 'قيد المراجعة' }),
        cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
        borderCls: 'border-indigo-300/90 dark:border-indigo-800/80',
      };
    }
    if (p.state === 'violation') {
      return {
        label: pickLang(lang, { en: 'Violated', ar: 'مخالفة' }),
        cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
        borderCls: 'border-rose-300/90 dark:border-rose-800/90',
      };
    }
    if (p.state === 'grace') {
      return {
        label: pickLang(lang, { en: 'Grace Period (10m)', ar: 'فترة السماح (10د)' }),
        cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
        borderCls: 'border-amber-300/90 dark:border-amber-800/80',
      };
    }
    return {
      label: pickLang(lang, { en: 'Paid · Customer App', ar: 'مدفوع · تطبيق العميل' }),
      cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
      borderCls: 'border-emerald-200/90 dark:border-emerald-800/70',
    };
  };

  const activeAreaName = useMemo(() => {
    if (selectedAreaId === 'ALL') return pickLang(lang, { en: 'All Parking Areas', ar: 'جميع مناطق المواقف' });
    const a = areaById.get(selectedAreaId);
    return a ? `${a.id} — ${a.name}` : selectedAreaId;
  }, [selectedAreaId, areaById, lang]);

  return (
    <div className="space-y-4">
      {/* Compact Sleek Header & Single-Row Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 space-y-2.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white truncate">
              {pickLang(lang, { en: 'Area Vehicles', ar: 'مركبات المنطقة' })}
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono text-[10.5px] font-extrabold text-[#0054A6] dark:text-sky-400">
              {counts.all}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {parkingAreas.length > 0 && (
              <select
                value={selectedAreaId}
                onChange={(e) => onChangeAreaId(e.target.value)}
                className="h-8 max-w-[175px] sm:max-w-[230px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-[#0054A6] cursor-pointer truncate"
              >
                {parkingAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} — {a.name}
                  </option>
                ))}
                <option value="ALL">{pickLang(lang, { en: 'All Areas', ar: 'جميع المناطق' })}</option>
              </select>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={busy}
              title={pickLang(lang, { en: 'Sync', ar: 'تحديث' })}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Compact Search + 3 Inline Dropdowns */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative col-span-2 lg:col-span-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pickLang(lang, {
                en: 'Search plate, bay, case...',
                ar: 'بحث باللوحة أو الموقف...',
              })}
              className="w-full h-9 ps-8 pe-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 -translate-y-1/2 end-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as GridFilterKey)}
              className="w-full h-9 appearance-none ps-2.5 pe-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11.5px] font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
            >
              <option value="all">
                {pickLang(lang, { en: 'All States', ar: 'الكل' })} ({counts.all})
              </option>
              <option value="paid">
                {pickLang(lang, { en: 'Paid', ar: 'مدفوع' })} ({counts.paid})
              </option>
              <option value="grace">
                {pickLang(lang, { en: 'Grace', ar: 'سماح' })} ({counts.grace})
              </option>
              <option value="under_review">
                {pickLang(lang, { en: 'Under Review', ar: 'مراجعة' })} ({counts.under_review})
              </option>
              <option value="violation">
                {pickLang(lang, { en: 'Violated', ar: 'مخالفة' })} ({counts.violation})
              </option>
              <option value="photos">
                {pickLang(lang, { en: 'With Photos', ar: 'بصور' })} ({counts.photos})
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={violationTypeFilter}
              onChange={(e) =>
                setViolationTypeFilter(e.target.value as 'ALL' | InspectionCase['violationType'])
              }
              className="w-full h-9 appearance-none ps-2.5 pe-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11.5px] font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
            >
              <option value="ALL">
                {pickLang(lang, { en: 'All Violations', ar: 'جميع المخالفات' })}
              </option>
              {(
                [
                  'Non-payment',
                  'Overstay',
                  'POD misuse',
                  'EV non-charging',
                  'Restricted zone',
                  'Double parking',
                ] as InspectionCase['violationType'][]
              ).map((vt) => {
                const vtCount = unifiedProfiles.reduce(
                  (acc, p) => acc + p.citations.filter((c) => c.violationType === vt).length,
                  0
                );
                return (
                  <option key={vt} value={vt}>
                    {vt} ({vtCount})
                  </option>
                );
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400" />
          </div>

          <div className="flex items-center gap-1 col-span-2 lg:col-span-1">
            <div className="relative flex-1">
              <select
                value={dateRangeFilter}
                onChange={(e) => setDateRangeFilter(e.target.value as typeof dateRangeFilter)}
                className="w-full h-9 appearance-none ps-2.5 pe-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11.5px] font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:border-[#0054A6]"
              >
                <option value="all">{pickLang(lang, { en: 'All Dates', ar: 'كل التواريخ' })}</option>
                <option value="1h">{pickLang(lang, { en: 'Last 1h', ar: 'آخر ساعة' })}</option>
                <option value="today">{pickLang(lang, { en: 'Today', ar: 'اليوم' })}</option>
                <option value="24h">{pickLang(lang, { en: 'Last 24h', ar: 'آخر 24 س' })}</option>
                <option value="yesterday">{pickLang(lang, { en: 'Yesterday', ar: 'أمس' })}</option>
                <option value="7d">{pickLang(lang, { en: 'Last 7d', ar: 'آخر 7 أيام' })}</option>
                <option value="custom">{pickLang(lang, { en: 'Pick Date...', ar: 'تاريخ...' })}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400" />
            </div>
            {dateRangeFilter === 'custom' && (
              <input
                type="date"
                value={customDateFilter}
                onChange={(e) => setCustomDateFilter(e.target.value)}
                className="h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
              />
            )}
          </div>
        </div>
      </div>

      {/* Live Vehicles Grid (Compact Cards, Newest First) */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
          <Car className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
          <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {pickLang(lang, { en: 'No vehicles or notifications match this filter', ar: 'لا توجد مركبات أو إشعارات مطابقة لهذا الفلتر' })}
          </div>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setViolationTypeFilter('ALL');
              setSearch('');
            }}
            className="mt-1 px-4 py-2 rounded-xl bg-[#0054A6] text-white text-xs font-bold cursor-pointer"
          >
            {pickLang(lang, { en: 'Show All Vehicles', ar: 'عرض جميع المركبات' })}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {filtered.map((p) => {
            const badge = stateBadge(p);
            const followUpCd =
              p.activeFollowUp && p.activeFollowUp.status === 'open'
                ? formatCountdown(p.activeFollowUp.dueAt, nowMs)
                : null;
            const visibleCitations = p.citations.length > 0
              ? violationTypeFilter === 'ALL'
                ? p.citations
                : p.citations.filter((c) => c.violationType === violationTypeFilter)
              : p.latestCitation
                ? [p.latestCitation]
                : [];
            const primaryVc = visibleCitations[0];
            const thumbUrl =
              primaryVc?.initialObservation?.imageUrl ||
              primaryVc?.repeatObservation?.imageUrl ||
              p.photos[0]?.url ||
              '';

            return (
              <div
                key={p.key}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedProfileKey(p.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedProfileKey(p.key);
                  }
                }}
                className={`group text-start bg-white dark:bg-slate-900 rounded-2xl p-2.5 border ${badge.borderCls} hover:border-[#0054A6] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-2`}
              >
                <div className="space-y-2">
                  {/* Clean Top Row: Status Pill + Live Parked Dot */}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold truncate ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.isLiveParked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="hidden sm:inline">{pickLang(lang, { en: 'Parked', ar: 'متوقفة' })}</span>
                        </span>
                      )}
                      {p.photos.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-400">
                          <ImageIcon className="w-3 h-3" />
                          {p.photos.length}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Plate + Thumbnail Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      {p.plate.startsWith('BAY ') || p.plate === 'ZONE ALERT' ? (
                        <div className="font-mono text-xs font-black text-[#0F2942] dark:text-white truncate">{p.plate}</div>
                      ) : (
                        <UaeLicensePlate plate={p.plate} size="sm" />
                      )}
                      <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {p.zoneId || '—'}/{p.spaceId || '—'}
                        </span>
                        <span>·</span>
                        <span>
                          {new Date(p.lastUpdatedAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {thumbUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxUrl({
                            url: thumbUrl,
                            caption: `${p.plate} · ${p.zoneId || '—'}/${p.spaceId || '—'}`,
                          });
                        }}
                        className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 shrink-0 cursor-pointer"
                        title={pickLang(lang, { en: 'View photo', ar: 'عرض الصورة' })}
                      >
                        <img src={thumbUrl} alt={p.plate} className="w-full h-full object-cover" />
                      </button>
                    )}
                  </div>

                  {/* Compact Case / Violation Summary Pill */}
                  {primaryVc && (
                    <div
                      className={`px-2 py-1.5 rounded-xl border text-[10px] flex items-center justify-between gap-1.5 ${
                        primaryVc.stage === 'rejected'
                          ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          : 'bg-rose-50/85 dark:bg-rose-950/35 border-rose-200/80 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 min-w-0 truncate font-bold">
                        <span className="px-1.5 py-0.5 rounded bg-[#0054A6] text-white font-mono text-[9px] font-extrabold shrink-0">
                          {primaryVc.id}
                        </span>
                        <span className="truncate">{primaryVc.violationType}</span>
                      </span>
                      {primaryVc.stage !== 'rejected' && typeof primaryVc.fineAed === 'number' && primaryVc.fineAed > 0 && (
                        <span className="font-mono font-extrabold text-rose-700 dark:text-rose-300 shrink-0">
                          AED {primaryVc.fineAed}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Active / Expired Grace Bar with Direct Re-Inspect Popup Trigger */}
                  {followUpCd && p.activeFollowUp && (
                    <div className="px-2 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-1.5 text-[10px] font-bold">
                      <span className="text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 truncate">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {followUpCd.remainingSec <= 0
                            ? pickLang(lang, { en: 'Grace Ended', ar: 'انتهت المهلة' })
                            : followUpCd.label}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReinspectVehicle({
                            plate: p.plate.startsWith('BAY ') || p.plate === 'ZONE ALERT' ? '' : p.plate,
                            zoneId: p.zoneId,
                            spaceId: p.spaceId,
                            spaceType: p.spaceType,
                            followUpId: p.activeFollowUp!.id,
                          });
                        }}
                        className="px-2 py-0.5 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[9.5px] font-extrabold shrink-0 cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Re-Inspect', ar: 'إعادة فحص' })}
                      </button>
                    </div>
                  )}
                </div>

                {/* Clean 1-Line Footer */}
                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10.5px] font-bold text-[#0054A6] dark:text-sky-400">
                  <span className="text-slate-400 dark:text-slate-500 font-medium truncate">{p.sourceLabel}</span>
                  <span className="inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform shrink-0">
                    <span>{pickLang(lang, { en: 'Profile', ar: 'الملف' })}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================== FULL VEHICLE PROFILE MODAL ===================== */}
      {activeProfile &&
        typeof document !== 'undefined' &&
        (() => {
          const isGraceStage = (st?: string) =>
            st === 'initial_capture' || st === 'system_recheck_5m' || st === 'robot_reinspect_10m';
          const hasConfirmedOrReviewViolation =
            activeProfile.citations.some((c) => c.stage !== 'rejected' && !isGraceStage(c.stage)) ||
            Boolean(activeProfile.latestCitation && activeProfile.latestCitation.stage !== 'rejected' && !isGraceStage(activeProfile.latestCitation.stage));
          const isGraceOnlyProfile =
            !hasConfirmedOrReviewViolation &&
            (activeProfile.paymentStatus === 'grace_period' ||
              activeProfile.citations.some((c) => isGraceStage(c.stage)));
          const isViolatedProfile =
            hasConfirmedOrReviewViolation ||
            (!isGraceOnlyProfile && Boolean(activeProfile.hasViolation));
          return createPortal(
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[1350] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
              role="dialog"
              aria-modal="true"
              onClick={() => setSelectedProfileKey(null)}
            >
              <motion.div
                initial={{ y: '100%', opacity: 0.6 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 32, mass: 0.9 }}
                className="w-full sm:max-w-2xl max-h-[86dvh] bg-white dark:bg-slate-900 rounded-[26px] border-0 shadow-[0_24px_64px_-12px_rgba(7,22,42,0.52)] overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Profile Top Header — Red for Violated Case, Amber for Grace Period, Navy/Blue otherwise */}
                <div
                  className={`bg-gradient-to-r ${
                    isViolatedProfile
                      ? 'from-rose-700 via-red-600 to-rose-500'
                      : isGraceOnlyProfile
                        ? 'from-amber-600 via-orange-500 to-amber-500'
                        : 'from-[#0F2942] via-[#0054A6] to-sky-700'
                  } text-white px-4 py-3.5 sm:px-5 sm:py-4 shrink-0`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10.5px] font-extrabold uppercase tracking-wider ${
                            isViolatedProfile ? 'text-rose-100' : isGraceOnlyProfile ? 'text-amber-100' : 'text-sky-200'
                          }`}
                        >
                          {isViolatedProfile
                            ? pickLang(lang, { en: 'Violated Vehicle Case', ar: 'ملف مركبة مخالفة' })
                            : isGraceOnlyProfile
                              ? pickLang(lang, { en: 'Grace Period Monitoring', ar: 'متابعة خلال مهلة السماح' })
                              : pickLang(lang, { en: 'Live Vehicle Profile', ar: 'ملف المركبة المباشر' })}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                            isViolatedProfile
                              ? 'bg-white/20 text-white border border-white/30'
                              : stateBadge(activeProfile).cls
                          }`}
                        >
                          {stateBadge(activeProfile).label}
                        </span>
                        {activeProfile.isLiveParked && (
                          <span className="inline-flex flex-col items-start gap-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/20 text-white/95 text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                              {pickLang(lang, { en: 'Currently Parked', ar: 'متوقفة حالياً' })}
                            </span>
                            {isViolatedProfile && activeProfile.lastUpdatedAt && (
                              <span className="ps-1 text-[10px] font-mono text-rose-100/95 tabular-nums">
                                {pickLang(lang, { en: 'Latest scan:', ar: 'آخر مسح:' })}{' '}
                                {new Date(activeProfile.lastUpdatedAt).toLocaleString('en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                      {activeProfile.plate.startsWith('BAY ') || activeProfile.plate === 'ZONE ALERT' ? (
                        <div className="font-mono text-base font-black">{activeProfile.plate}</div>
                      ) : (
                        <UaeLicensePlate plate={activeProfile.plate} size="sm" />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProfileKey(null)}
                      className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                      aria-label="Close vehicle profile"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Profile Body */}
                <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
              {/* Telemetry & Location Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {pickLang(lang, { en: 'Area / Zone', ar: 'المنطقة' })}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                    {activeProfile.areaId} · {activeProfile.zoneId || '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {pickLang(lang, { en: 'Bay / Slot', ar: 'الموقف' })}
                  </div>
                  <div className="text-xs font-mono font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {activeProfile.spaceId || '—'} ({activeProfile.spaceType})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {pickLang(lang, { en: 'Payment State', ar: 'حالة الدفع' })}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 capitalize">
                    {activeProfile.paymentStatus}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {pickLang(lang, { en: 'Source / Time', ar: 'المصدر / الوقت' })}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                    {activeProfile.sourceLabel} ·{' '}
                    {new Date(activeProfile.lastUpdatedAt).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>

              {/* Separate Case Cards — Amber during Grace Period (not a violation yet), Rose for real Violations */}
              {(activeProfile.citations.length > 0 || activeProfile.hasViolation || activeProfile.returnedCase) && (
                <div className="space-y-2.5">
                  <div
                    className={`flex items-center justify-between gap-2 text-xs font-extrabold ${
                      isGraceOnlyProfile
                        ? 'text-amber-800 dark:text-amber-200'
                        : 'text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FileWarning className={`w-4 h-4 shrink-0 ${isGraceOnlyProfile ? 'text-amber-600' : 'text-rose-600'}`} />
                      <span>
                        {isGraceOnlyProfile
                          ? pickLang(lang, {
                              en: `Grace Period Monitoring (${activeProfile.citations.length || 1})`,
                              ar: `متابعة مهلة السماح (${activeProfile.citations.length || 1})`,
                            })
                          : pickLang(lang, {
                              en: `Violation Cases (${activeProfile.citations.length || 1})`,
                              ar: `بطاقات المخالفات (${activeProfile.citations.length || 1})`,
                            })}
                      </span>
                    </span>
                  </div>

                  {(activeProfile.citations.length > 0
                    ? activeProfile.citations
                    : activeProfile.latestCitation
                      ? [activeProfile.latestCitation]
                      : []
                  ).map((vc) => {
                    const isRej = vc.stage === 'rejected';
                    const isGraceVc = isGraceStage(vc.stage);
                    const vcPhotos = [
                      vc.initialObservation?.imageUrl
                        ? {
                            url: vc.initialObservation.imageUrl,
                            label: pickLang(lang, { en: 'First Evidence', ar: 'الدليل الأول' }),
                          }
                        : null,
                      vc.repeatObservation?.imageUrl &&
                      vc.repeatObservation.imageUrl !== vc.initialObservation?.imageUrl
                        ? {
                            url: vc.repeatObservation.imageUrl,
                            label: pickLang(lang, { en: 'Repeat Evidence', ar: 'إعادة الفحص' }),
                          }
                        : null,
                    ].filter(Boolean) as Array<{ url: string; label: string }>;

                    return (
                      <div
                        key={vc.id}
                        className={`p-3.5 rounded-2xl border space-y-2.5 ${
                          isRej
                            ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                            : isGraceVc
                              ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                              : 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#0054A6] text-white font-mono text-[10.5px] font-extrabold">
                              {vc.id}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                isGraceVc
                                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                  : 'bg-rose-600/12 text-rose-800 dark:text-rose-200'
                              }`}
                            >
                              {isGraceVc
                                ? pickLang(lang, { en: 'Grace Period — Not Violated Yet', ar: 'مهلة سماح — ليست مخالفة بعد' })
                                : vc.violationType}
                            </span>
                          </div>
                          {isRej ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10.5px] font-extrabold">
                              {pickLang(lang, { en: 'Rejected Violation', ar: 'مخالفة مرفوضة' })}
                            </span>
                          ) : isGraceVc ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[10.5px] font-extrabold">
                              {pickLang(lang, { en: 'Monitoring Only', ar: 'قيد المراقبة فقط' })}
                            </span>
                          ) : typeof vc.fineAed === 'number' ? (
                            <span className="font-mono text-xs font-black text-rose-700 dark:text-rose-300">
                              AED {vc.fineAed}
                            </span>
                          ) : null}
                        </div>

                        <div
                          className={`flex flex-wrap items-center gap-2 text-[11px] font-semibold ${
                            isGraceVc
                              ? 'text-amber-900/90 dark:text-amber-200/90'
                              : 'text-rose-900/90 dark:text-rose-200/90'
                          }`}
                        >
                          <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 font-mono">
                            Stage: {vc.stage.replace(/_/g, ' ')}
                          </span>
                          {vc.settlementStatus && !isRej && !isGraceVc && (
                            <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 font-mono">
                              Settlement: {vc.settlementStatus}
                            </span>
                          )}
                        </div>

                        {vc.returnReason && (
                          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-900 dark:text-amber-200">
                            <strong>{pickLang(lang, { en: 'Control Room Return Note:', ar: 'ملاحظة إعادة التدقيق:' })}</strong>{' '}
                            {vc.returnReason}
                          </div>
                        )}

                        {vc.notes && (
                          <p className="text-xs text-slate-700 dark:text-slate-300">{vc.notes}</p>
                        )}

                        {vcPhotos.length > 0 && (
                          <div className={`grid gap-2 ${vcPhotos.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            {vcPhotos.map((ph, idx) => (
                              <button
                                key={`${vc.id}-ph-${idx}`}
                                type="button"
                                onClick={() =>
                                  setLightboxUrl({
                                    url: ph.url,
                                    caption: `${vc.id} · ${vc.violationType} · ${ph.label}`,
                                  })
                                }
                                className="relative rounded-xl overflow-hidden border border-rose-200/80 dark:border-rose-800/70 bg-slate-950 cursor-pointer group"
                              >
                                <img
                                  src={ph.url}
                                  alt={`${vc.id} ${ph.label}`}
                                  className="w-full h-32 object-cover group-hover:scale-[1.02] transition-transform"
                                />
                                <span className="absolute bottom-1.5 start-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold">
                                  {vc.id} · {ph.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Active 10m Grace Countdown inside Profile */}
              {activeProfile.activeFollowUp && activeProfile.activeFollowUp.status === 'open' && (() => {
                const cd = formatCountdown(activeProfile.activeFollowUp.dueAt, nowMs);
                const expired = cd.remainingSec <= 0;
                return (
                  <div
                    className={`p-3.5 rounded-2xl border space-y-2 ${
                      expired
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700'
                        : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600" />
                        {expired
                          ? pickLang(lang, { en: '10-Min Grace Expired — Ready for Re-Inspection', ar: 'انتهت المهلة — جاهز لإعادة التفتيش' })
                          : pickLang(lang, { en: '10-Min Grace Active', ar: 'مهلة الـ 10 دقائق نشطة' })}
                      </span>
                      <span className="font-mono text-base font-black tabular-nums">{cd.label}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${expired ? 'bg-rose-600' : 'bg-amber-500'}`}
                        style={{ width: `${expired ? 100 : cd.pctRemaining}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Linked Notifications & Dispatches — Grouped by Date with Full Date & Time */}
              {(activeProfile.notifications.length > 0 || activeProfile.linkedTask) && (() => {
                const nowD = new Date(nowMs);
                const todayKey = `${nowD.getFullYear()}-${nowD.getMonth()}-${nowD.getDate()}`;
                const yestD = new Date(nowMs - 86_400_000);
                const yestKey = `${yestD.getFullYear()}-${yestD.getMonth()}-${yestD.getDate()}`;

                const visibleNotifs = showAllNotifs
                  ? activeProfile.notifications
                  : activeProfile.notifications.slice(0, 4);

                const grouped = new Map<string, { label: string; items: ClientPortalNotification[] }>();
                for (const n of visibleNotifs) {
                  const dt = new Date(n.createdAt);
                  const dayKey = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
                  const label =
                    dayKey === todayKey
                      ? pickLang(lang, { en: 'Today', ar: 'اليوم' })
                      : dayKey === yestKey
                        ? pickLang(lang, { en: 'Yesterday', ar: 'أمس' })
                        : dt.toLocaleDateString(isAr ? 'ar-AE' : 'en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          });
                  if (!grouped.has(dayKey)) grouped.set(dayKey, { label, items: [] });
                  grouped.get(dayKey)!.items.push(n);
                }
                const groupsArr = Array.from(grouped.entries());

                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Bell className="w-4 h-4 text-indigo-600" />
                        <span>
                          {pickLang(lang, { en: 'Notifications & Alerts', ar: 'الإشعارات والتنبيهات' })} (
                          {activeProfile.notifications.length})
                        </span>
                      </div>
                      {activeProfile.notifications.length > 4 && (
                        <button
                          type="button"
                          onClick={() => setShowAllNotifs((prev) => !prev)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer hover:bg-indigo-100"
                        >
                          {showAllNotifs
                            ? pickLang(lang, { en: 'Show Less', ar: 'عرض أقل' })
                            : pickLang(lang, {
                                en: `Show All (${activeProfile.notifications.length})`,
                                ar: `عرض الكل (${activeProfile.notifications.length})`,
                              })}
                        </button>
                      )}
                    </div>

                    {activeProfile.linkedTask && (
                      <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 text-xs">
                        <div className="font-extrabold text-[#0054A6] dark:text-sky-300">
                          {activeProfile.linkedTask.id} · {isAr ? activeProfile.linkedTask.titleAr : activeProfile.linkedTask.title}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          {pickLang(lang, { en: 'Dispatch Stage:', ar: 'مرحلة المهمة:' })} {activeProfile.linkedTask.stage}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      {groupsArr.map(([dayKey, group]) => {
                        const isCollapsed = Boolean(expandedNotifGroups[dayKey] === false);
                        return (
                          <div
                            key={dayKey}
                            className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedNotifGroups((prev) => ({
                                  ...prev,
                                  [dayKey]: prev[dayKey] === false ? true : false,
                                }))
                              }
                              className="w-full px-3 py-1.5 bg-slate-100/90 dark:bg-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <span>
                                {group.label} · {group.items.length}{' '}
                                {pickLang(lang, { en: 'alert(s)', ar: 'تنبيه' })}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                                  isCollapsed ? '-rotate-90' : ''
                                }`}
                              />
                            </button>
                            {!isCollapsed && (
                              <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                                {group.items.map((n) => {
                                  const dt = new Date(n.createdAt);
                                  const dateTimeStr = `${dt.toLocaleDateString('en-GB', {
                                    day: '2-digit',
                                    month: 'short',
                                  })} · ${dt.toLocaleTimeString('en-GB', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}`;
                                  return (
                                    <div key={n.id} className="px-3 py-2 text-xs">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-bold text-slate-900 dark:text-white truncate">
                                          {isAr ? n.titleAr : n.title}
                                        </span>
                                        <span className="text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                          {dateTimeStr}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                                        {isAr ? n.messageAr : n.message}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Evidence Photos Gallery */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-[#0054A6]" />
                  <span>
                    {pickLang(lang, { en: 'Captured Evidence Photos', ar: 'صور الإثبات الملتقطة' })} (
                    {activeProfile.photos.length})
                  </span>
                </div>
                {activeProfile.photos.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 text-center">
                    {pickLang(lang, {
                      en: 'No photos taken yet for this vehicle. Inspect to capture stamped evidence.',
                      ar: 'لم يتم التقاط صور لهذه المركبة بعد. ابدأ الفحص لالتقاط صورة مختومة.',
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {activeProfile.photos.map((ph, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setLightboxUrl({
                            url: ph.url,
                            caption: `${activeProfile.plate} · ${activeProfile.zoneId}/${activeProfile.spaceId} · ${ph.label}`,
                          })
                        }
                        className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 text-start cursor-pointer"
                      >
                        <img
                          src={ph.url}
                          alt={ph.label}
                          className="w-full h-28 object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-slate-950/75 text-white text-[10px] font-bold flex items-center justify-between">
                          <span className="truncate">{ph.label}</span>
                          <Eye className="w-3 h-3 shrink-0" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

                </div>

                {/* Sticky Fixed Direct Field Actions Footer — Always Visible Without Scrolling */}
                {!isViolatedProfile && (
                  <div className="shrink-0 px-4 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const p = activeProfile;
                        setSelectedProfileKey(null);
                        onReinspectVehicle({
                          plate: p.plate.startsWith('BAY ') || p.plate === 'ZONE ALERT' ? '' : p.plate,
                          zoneId: p.zoneId,
                          spaceId: p.spaceId,
                          spaceType: p.spaceType,
                          followUpId: p.activeFollowUp?.id,
                        });
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                    >
                      <ScanLine className="w-4 h-4" />
                      <span>
                        {activeProfile.activeFollowUp
                          ? pickLang(lang, { en: 'Re-Inspect Vehicle', ar: 'إعادة فحص المركبة' })
                          : pickLang(lang, { en: 'Inspect / Verify Vehicle', ar: 'فحص / استعلام عن المركبة' })}
                      </span>
                    </button>

                    {activeProfile.activeFollowUp ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const id = activeProfile.activeFollowUp!.id;
                          onClearFollowUp(id);
                          setSelectedProfileKey(null);
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{pickLang(lang, { en: 'Clear Observation', ar: 'إغلاق الملاحظة' })}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const p = activeProfile;
                          setSelectedProfileKey(null);
                          onReinspectVehicle({
                            plate: p.plate.startsWith('BAY ') || p.plate === 'ZONE ALERT' ? '' : p.plate,
                            zoneId: p.zoneId,
                            spaceId: p.spaceId,
                            spaceType: p.spaceType,
                            openViolationPanel: true,
                          });
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>{pickLang(lang, { en: 'Propose Violation for Audit', ar: 'تسجيل مخالفة للتدقيق' })}</span>
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            </motion.div>,
            document.body
          );
        })()}

      {/* Full-Screen Photo Lightbox — Portaled Top Overlay (Always Above Profile Popup) */}
      {lightboxUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1500] bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxUrl(null)}
          >
            <div
              className="max-w-3xl w-full bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-800 text-white">
                <span className="text-xs font-mono font-bold truncate">{lightboxUrl.caption}</span>
                <button
                  type="button"
                  onClick={() => setLightboxUrl(null)}
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={lightboxUrl.url}
                alt={lightboxUrl.caption}
                className="w-full max-h-[78dvh] object-contain bg-black"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
