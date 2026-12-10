import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  FastForward,
  Loader2,
  MapPin,
  Maximize2,
  PauseCircle,
  RotateCcw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  UserCheck,
  X,
} from 'lucide-react';
import type { InspectionCase, ParkingHubState } from '../types/parkingHub';
import { ResilientImage } from './StatusText';
import { TRANSLATIONS, isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { getExactViolationLabel, getExactViolationTags } from '../utils/violationLabel';
import { PatrolRobotSvgIcon, UaeLicensePlate } from './UaePlateAndDossier';
import { authFetch } from '../utils/authClient';
import { CaseHistoryAndChatPanel } from './CaseHistoryAndChatPanel';

interface InspectionCasesViewProps {
  state: ParkingHubState;
  lang?: Language;
  initialSelectedCaseId?: string | null;
  onCaseDecision: (
    caseId: string,
    payload: {
      decision: 'confirm' | 'reject' | 'defer';
      correctedPlate?: string;
      violationType?: InspectionCase['violationType'];
      notes?: string;
    }
  ) => Promise<void>;
  onAdvanceGrace: (caseId: string) => Promise<void>;
  onDispatchRobot: (payload: {
    robotId: string;
    taskType: 'reinspect';
    targetZoneId: string;
    targetSpaceId: string;
    caseId: string;
  }) => Promise<void>;
  onOpenBilling?: () => void;
  onRefreshState?: () => Promise<void>;
  onLocateSpace?: (zoneId: string, spaceId: string) => void;
}


const STAGE_LABELS_EN: Record<InspectionCase['stage'], string> = {
  initial_capture: '0m Initial Capture',
  system_recheck_5m: '5m System Recheck',
  robot_reinspect_10m: '10m Robot Re-Inspect',
  awaiting_review: 'Awaiting Operator Review',
  returned: 'Returned for Evidence',
  disputed: 'Driver Appeal',
  confirmed: 'Confirmed Violation',
  rejected: 'Rejected / Compliant',
  deferred: 'Deferred',
};

const STAGE_LABELS_AR: Record<InspectionCase['stage'], string> = {
  initial_capture: '0 د · الرصد الأولي',
  system_recheck_5m: '5 د · إعادة فحص النظام',
  robot_reinspect_10m: '10 د · إعادة فحص الروبوت',
  awaiting_review: 'بانتظار مراجعة المشغل',
  returned: 'مُعاد لاستكمال الأدلة',
  disputed: 'اعتراض سائق',
  confirmed: 'مخالفة مؤكدة',
  rejected: 'مرفوضة / ملتزم',
  deferred: 'مؤجلة للمراجعة',
};

function isViolationAlert(item: InspectionCase): boolean {
  return (
    item.stage === 'confirmed' ||
    item.stage === 'awaiting_review' ||
    item.stage === 'disputed' ||
    item.violationType === 'Restricted zone'
  );
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

const DUMMY_STOCK_PHOTO_RE =
  /(violation_evidence_(suv|sedan|ev)_|anpr_camera_feed_|robot_patrol_feed_|mobile_anpr_patrol_)/i;

function resolveRealEvidencePhotoUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || DUMMY_STOCK_PHOTO_RE.test(trimmed)) return null;
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/api/rms/s3-photo') ||
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/assets/captures/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed;
  }
  return null;
}

interface LightboxPayload {
  title: string;
  imageUrl: string;
  plate: string;
  confidence: number;
  sourceLabel: string;
  timestamp: string;
  note: string;
  isViolation: boolean;
}

interface EvidencePhotoCardProps {
  title: string;
  sourceLabel: string;
  imageUrl: string;
  plate: string;
  vehicleModel?: string | null;
  confidence: number;
  timestamp: string;
  note: string;
  isViolation: boolean;
  isAr: boolean;
  onExpand: (payload: LightboxPayload) => void;
}

function EvidencePhotoCard({
  title,
  sourceLabel,
  imageUrl,
  plate,
  vehicleModel,
  confidence,
  timestamp,
  note,
  isViolation,
  isAr,
  onExpand,
}: EvidencePhotoCardProps) {
  return (
    <div
      className={`h-full p-[1.5px] rounded-[17.5px] shadow-xs ${
        isViolation
          ? 'bg-gradient-to-r from-red-600 via-[#E11D48] to-[#9F1239]'
          : 'bg-gradient-to-br from-sky-400/70 via-slate-200/90 to-teal-400/65 dark:from-sky-500/45 dark:via-slate-700 dark:to-teal-500/45'
      }`}
    >
      <div className="h-full flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-slate-900">
        <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{title}</span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            {sourceLabel}
          </span>
        </div>

        {/* Real Capture Evidence Photo */}
        <div className="relative group bg-slate-950 overflow-hidden">
          <ResilientImage
            src={imageUrl}
            alt={title}
            className="w-full h-52 object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />

          {/* Top Left Privacy Pill */}
          <div className="absolute top-2 start-2 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950/80 backdrop-blur-md border border-white/15 text-[10px] font-mono font-bold text-amber-300">
              <ShieldCheck className="w-3 h-3" />
              <span>{isAr ? 'الخصوصية مفعلة' : 'Privacy Blur Verified'}</span>
            </span>
          </div>

          {/* Top Right Fullscreen Lightbox */}
          <div className="absolute top-2 end-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onExpand({
                  title,
                  imageUrl,
                  plate,
                  confidence,
                  sourceLabel,
                  timestamp,
                  note,
                  isViolation,
                })
              }
              title={isAr ? 'تكبير صورة الدليل' : 'Enlarge Evidence Photo'}
              className="w-7 h-7 rounded-lg bg-slate-950/75 hover:bg-[#0054A6] text-white border border-white/20 flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bottom Timestamp & Clickable Zoom Hint */}
          <button
            type="button"
            onClick={() =>
              onExpand({
                title,
                imageUrl,
                plate,
                confidence,
                sourceLabel,
                timestamp,
                note,
                isViolation,
              })
            }
            className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between text-[10px] font-mono text-white/95 cursor-pointer"
          >
            <span>{timestamp.slice(0, 19).replace('T', ' ')} UTC</span>
            <span className="text-sky-300 font-bold">
              {isAr ? 'انقر للتكبير ↗' : 'Click to inspect ↗'}
            </span>
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-between p-3 text-xs space-y-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 font-mono text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <UaeLicensePlate plate={plate} size="sm" />
                {isViolation && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/12 border border-rose-500/30 text-[#E11D48] dark:text-rose-400 text-[10px] font-extrabold">
                    {isAr ? 'دليل مخالفة' : 'EVIDENCE'}
                  </span>
                )}
              </div>
              <span className="tabular-nums font-bold">
                ANPR: {(confidence * 100).toFixed(1)}%
              </span>
            </div>
            {vehicleModel && (
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {vehicleModel}
              </div>
            )}
          </div>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">{note}</p>
        </div>
      </div>
    </div>
  );
}

export function InspectionCasesView({
  state,
  lang = 'en',
  initialSelectedCaseId,
  onCaseDecision,
  onAdvanceGrace,
  onDispatchRobot,
  onOpenBilling,
  onRefreshState,
  onLocateSpace,
}: InspectionCasesViewProps) {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);
  const stageLabels = isAr ? STAGE_LABELS_AR : STAGE_LABELS_EN;
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [stageFilter, setStageFilter] = useState<
    'all' | 'violations' | 'open' | 'returned' | 'disputed' | 'grace' | 'resolved'
  >('all');
  const [auditActionBusy, setAuditActionBusy] = useState(false);
  const [auditNotice, setAuditNotice] = useState<string | null>(null);
  const [livePlateStatus, setLivePlateStatus] = useState<{
    status: string;
    compliant: boolean;
    elsewhereZoneCode?: string;
    summary: string;
  } | null>(null);
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [violationFilter, setViolationFilter] = useState<'ALL' | InspectionCase['violationType']>(
    'ALL'
  );
  const [sortBy, setSortBy] = useState<'newest' | 'grace'>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedCaseId || state.cases[0]?.id || ''
  );
  const [plateInput, setPlateInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<LightboxPayload | null>(null);
  const [rmsReplayBusy, setRmsReplayBusy] = useState<string | null>(null);
  const [rmsReplayNotice, setRmsReplayNotice] = useState<string | null>(null);
  const [showRmsJson, setShowRmsJson] = useState(false);
  const [showRmsSimulator, setShowRmsSimulator] = useState(false);

  useEffect(() => {
    if (initialSelectedCaseId) {
      setSelectedId(initialSelectedCaseId);
    }
  }, [initialSelectedCaseId]);

  const alertCounts = useMemo(() => {
    const total = state.cases.length;
    const violations = state.cases.filter((c) => isViolationAlert(c)).length;
    const grace = state.cases.filter((c) =>
      ['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(c.stage)
    ).length;
    const resolved = state.cases.filter((c) => c.stage === 'rejected').length;
    return { total, violations, grace, resolved };
  }, [state.cases]);

  const filteredCases = useMemo(() => {
    const filtered = state.cases.filter((c) => {
      if (stageFilter === 'violations') {
        if (!isViolationAlert(c)) return false;
      } else if (stageFilter === 'open') {
        if (['confirmed', 'rejected'].includes(c.stage)) return false;
      } else if (stageFilter === 'returned') {
        if (c.stage !== 'returned') return false;
      } else if (stageFilter === 'disputed') {
        if (c.stage !== 'disputed') return false;
      } else if (stageFilter === 'grace') {
        if (!['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(c.stage)) {
          return false;
        }
      } else if (stageFilter === 'resolved') {
        if (!['confirmed', 'rejected'].includes(c.stage)) return false;
      }

      if (zoneFilter !== 'ALL' && c.zoneId !== zoneFilter) return false;
      if (violationFilter !== 'ALL' && c.violationType !== violationFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.id.toLowerCase().includes(q) ||
          c.plate.toLowerCase().includes(q) ||
          c.spaceId.toLowerCase().includes(q) ||
          c.zoneId.toLowerCase().includes(q) ||
          c.violationType.toLowerCase().includes(q) ||
          getExactViolationLabel(c, undefined, lang).toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortBy === 'grace') {
      return [...filtered].sort((a, b) => a.graceRemainingSec - b.graceRemainingSec);
    }
    return [...filtered].sort(
      (a, b) =>
        new Date(b.initialObservation.timestamp).getTime() -
        new Date(a.initialObservation.timestamp).getTime()
    );
  }, [state.cases, stageFilter, zoneFilter, violationFilter, searchQuery, sortBy]);

  const selectedCase =
    state.cases.find((c) => c.id === selectedId) || filteredCases[0] || state.cases[0];

  const clearEligibleCount = useMemo(
    () =>
      state.cases.filter(
        (c) =>
          c.stage === 'awaiting_review' &&
          !c.id.startsWith('FLD-') &&
          !c.initialObservation?.sourceId?.startsWith('FIELD-') &&
          (c.reviewRounds || 0) === 0 &&
          !c.disputedAt &&
          (c.initialObservation?.confidence || 0) >= 0.95 &&
          Boolean(resolveRealEvidencePhotoUrl(c.initialObservation?.imageUrl)) &&
          (c.violationType !== 'Non-payment' || Boolean(c.repeatObservation))
      ).length,
    [state.cases]
  );

  useEffect(() => {
    if (!selectedCase) {
      setLivePlateStatus(null);
      return;
    }
    let cancelled = false;
    const qs = new URLSearchParams({
      plate: selectedCase.plate,
      zoneId: selectedCase.zoneId,
    });
    fetch(`/api/hub/plate-status?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.result) setLivePlateStatus(d.result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedCase?.id, selectedCase?.plate, selectedCase?.zoneId, state.paidPlates?.length]);

  const handleReturnCase = async () => {
    if (!selectedCase) return;
    const reason = notesInput.trim() || 'Additional plate / bay evidence required';
    setAuditActionBusy(true);
    setAuditNotice(null);
    try {
      const res = await fetch(`/api/hub/cases/${encodeURIComponent(selectedCase.id)}/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Return failed');
      setAuditNotice(isAr ? 'تمت إعادة الحالة لاستكمال الأدلة' : `Returned (Round ${data.caseItem?.reviewRounds || 1})`);
      await onRefreshState?.();
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Return failed');
    } finally {
      setAuditActionBusy(false);
    }
  };

  const handleResubmitCase = async () => {
    if (!selectedCase) return;
    setAuditActionBusy(true);
    setAuditNotice(null);
    try {
      const res = await fetch(`/api/hub/cases/${encodeURIComponent(selectedCase.id)}/resubmit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: notesInput.trim() || 'Updated evidence verified' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Resubmit failed');
      setAuditNotice(isAr ? 'تمت إعادة تقديم الحالة للمراجعة' : 'Resubmitted to review queue');
      await onRefreshState?.();
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Resubmit failed');
    } finally {
      setAuditActionBusy(false);
    }
  };

  const handleApproveClearCases = async () => {
    setAuditActionBusy(true);
    setAuditNotice(null);
    try {
      const res = await fetch('/api/hub/cases/approve-clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk approve failed');
      setAuditNotice(
        data.approvedCount > 0
          ? isAr
            ? `تم اعتماد ${data.approvedCount} حالة واضحة`
            : `Approved ${data.approvedCount} clear case(s)`
          : isAr
          ? 'لا توجد حالات مؤهلة للاعتماد السريع'
          : 'No eligible clear cases'
      );
      await onRefreshState?.();
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Bulk approve failed');
    } finally {
      setAuditActionBusy(false);
    }
  };

  const [verifyingPlate, setVerifyingPlate] = useState(false);
  const [violationTypeInput, setViolationTypeInput] =
    useState<InspectionCase['violationType']>('Non-payment');
  const [updatingViolationType, setUpdatingViolationType] = useState(false);
  const [dispatchPickerOpen, setDispatchPickerOpen] = useState(false);
  const [dispatchTab, setDispatchTab] = useState<'inspectors' | 'robots' | 'patrols'>('inspectors');
  const [dispatchBusyId, setDispatchBusyId] = useState<string | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<{
    ok: boolean;
    message: string;
    detected?: boolean;
    formattedPlate?: string;
    emirateName?: string;
    confidence?: number;
    vehicleMakeModel?: string;
    vehicleBodyType?: string;
    vehicleColor?: string;
    vehicleConfidence?: number;
    vehicleDetected?: boolean;
    mismatch?: boolean;
    applied?: boolean;
    reasoning?: string;
  } | null>(null);

  useEffect(() => {
    if (selectedCase) {
      setPlateInput(selectedCase.plate);
      setViolationTypeInput(selectedCase.violationType);
      setNotesInput(selectedCase.notes || '');
      setVerifyFeedback(null);
    }
  }, [selectedCase?.id, selectedCase?.plate, selectedCase?.violationType]);

  const getConfiguredFineForType = (vType: InspectionCase['violationType']): number => {
    const f =
      state.configs?.find((cfg) => cfg.id === state.activeConfigId)?.fines ||
      state.configs?.[0]?.fines;
    if (!f) {
      if (vType === 'POD misuse') return 1000;
      if (vType === 'Restricted zone' || vType === 'Double parking') return 500;
      if (vType === 'EV non-charging') return 200;
      if (vType === 'Overstay') return 100;
      return 150;
    }
    switch (vType) {
      case 'Overstay':
        return f.overstayAed;
      case 'POD misuse':
        return f.podMisuseAed;
      case 'EV non-charging':
        return f.evNonChargingAed;
      case 'Restricted zone':
      case 'Double parking':
        return f.restrictedZoneAed;
      default:
        return f.nonPaymentAed;
    }
  };

  const handleUpdateViolationType = async () => {
    if (!selectedCase || selectedCase.stage === 'rejected') return;
    if (violationTypeInput === selectedCase.violationType) return;
    setUpdatingViolationType(true);
    setAuditNotice(null);
    try {
      const res = await authFetch(
        `/api/hub/cases/${encodeURIComponent(selectedCase.id)}/violation-type`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            violationType: violationTypeInput,
            notes: notesInput.trim() || undefined,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Update failed (HTTP ${res.status})`);
      setAuditNotice(
        isAr
          ? `تم تحديث نوع المخالفة إلى "${violationTypeInput}" وتعديل الغرامة إلى ${data.fineAed} درهم وحالة الموقف تلقائياً.`
          : `Alert type updated to "${violationTypeInput}" — fine adjusted to AED ${data.fineAed} and bay status synced.`
      );
      await onRefreshState?.();
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Unable to update violation type');
    } finally {
      setUpdatingViolationType(false);
    }
  };

  const handleVerifyCasePlateFromPhoto = async (applyToCase: boolean) => {
    if (!selectedCase) return;
    setVerifyingPlate(true);
    setVerifyFeedback(null);
    try {
      const res = await fetch(
        `/api/hub/cases/${encodeURIComponent(selectedCase.id)}/verify-plate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ applyToCase }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Verification failed (HTTP ${res.status})`);
      }
      const rec = data.recognition || {};
      const vcv = rec.vehicleCv || null;
      if (rec.detected && rec.formattedPlate) {
        setPlateInput(rec.formattedPlate);
      }
      const vehicleSummary = vcv?.vehicleDetected
        ? `${vcv.fullName} · ${vcv.bodyType} (${vcv.color})`
        : rec.vehicleMakeModel && rec.vehicleMakeModel !== 'Unknown'
          ? rec.vehicleMakeModel
          : '';
      setVerifyFeedback({
        ok: true,
        detected: Boolean(rec.detected),
        formattedPlate: rec.formattedPlate || '',
        emirateName: rec.emirateName || '',
        confidence: typeof rec.confidence === 'number' ? rec.confidence : 0,
        vehicleMakeModel: vehicleSummary,
        vehicleBodyType: vcv?.bodyType || rec.vehicleBodyType || '',
        vehicleColor: vcv?.color || rec.vehicleColor || '',
        vehicleConfidence: typeof vcv?.modelConfidence === 'number' ? vcv.modelConfidence : undefined,
        vehicleDetected: Boolean(vcv?.vehicleDetected),
        mismatch: Boolean(data.mismatch),
        applied: Boolean(data.applied),
        reasoning: rec.reasoning || '',
        message: !rec.detected && !vcv?.vehicleDetected
          ? isAr
            ? 'لم يتم العثور على لوحة أو مركبة واضحة في الصورة.'
            : 'No readable plate or vehicle detected in this evidence photo.'
          : data.applied
            ? isAr
              ? `تم تحديث الحالة والموقف (${rec.formattedPlate || selectedCase.plate}${vehicleSummary ? ` · ${vehicleSummary}` : ''})`
              : `Updated case & bay (${rec.formattedPlate || selectedCase.plate}${vehicleSummary ? ` · ${vehicleSummary}` : ''})`
            : data.mismatch
              ? isAr
                ? `تم رصد اختلاف: الصورة تظهر ${rec.formattedPlate} بدلاً من ${data.previousPlate}`
                : `Mismatch detected: photo shows ${rec.formattedPlate} (current: ${data.previousPlate})`
              : rec.detected
                ? isAr
                  ? `تطابق مؤكد: ${rec.formattedPlate} (${rec.emirateName})`
                  : `Verified plate: ${rec.formattedPlate} (${rec.emirateName})`
                : isAr
                  ? `تم التعرف على المركبة: ${vehicleSummary}`
                  : `Vehicle identified: ${vehicleSummary}`,
      });
      if (onRefreshState) {
        await onRefreshState();
      }
    } catch (err) {
      setVerifyFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Plate verification failed',
      });
    } finally {
      setVerifyingPlate(false);
    }
  };

  const hasFilters =
    stageFilter !== 'all' ||
    zoneFilter !== 'ALL' ||
    violationFilter !== 'ALL' ||
    searchQuery.trim() !== '';

  const resetAlertFilters = () => {
    setStageFilter('all');
    setZoneFilter('ALL');
    setViolationFilter('ALL');
    setSearchQuery('');
  };

  const handleDecision = async (decision: 'confirm' | 'reject' | 'defer') => {
    if (!selectedCase) return;
    if (decision === 'reject' && notesInput.trim().length < 3) {
      setAuditNotice(
        isAr
          ? 'يرجى توثيق سبب الرفض في خانة الملاحظات (3 أحرف على الأقل) قبل إغلاق الحالة.'
          : 'Please document the rejection reason in the notes field (at least 3 characters) before closing the case.'
      );
      return;
    }
    setSubmitting(true);
    setAuditNotice(null);
    try {
      await onCaseDecision(selectedCase.id, {
        decision,
        correctedPlate: plateInput.trim() || selectedCase.plate,
        violationType: violationTypeInput,
        notes: notesInput.trim() || undefined,
      });
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Unable to apply decision');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatchSpecificRobot = async (robotId: string) => {
    if (!selectedCase) return;
    setDispatchBusyId(robotId);
    setSubmitting(true);
    setAuditNotice(null);
    try {
      await onDispatchRobot({
        robotId,
        taskType: 'reinspect',
        targetZoneId: selectedCase.zoneId,
        targetSpaceId: selectedCase.spaceId,
        caseId: selectedCase.id,
      });
      setDispatchPickerOpen(false);
      setAuditNotice(
        isAr
          ? `تم توجيه الروبوت ${robotId} لإعادة فحص الحالة ${selectedCase.id}.`
          : `Robot ${robotId} dispatched to inspect case ${selectedCase.id}.`
      );
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Unable to dispatch robot');
    } finally {
      setDispatchBusyId(null);
      setSubmitting(false);
    }
  };

  const handleDispatchSpecificInspector = async (inspectorId: string) => {
    if (!selectedCase) return;
    setDispatchBusyId(inspectorId);
    setSubmitting(true);
    setAuditNotice(null);
    try {
      const res = await authFetch(
        `/api/hub/cases/${encodeURIComponent(selectedCase.id)}/dispatch-inspector`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inspectorId,
            note: notesInput.trim() || undefined,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Dispatch failed (HTTP ${res.status})`);
      setDispatchPickerOpen(false);
      setAuditNotice(
        isAr
          ? `تم إرسال مهمة التفتيش وتنبيه فوري إلى المفتش ${data.inspector?.nameAr || data.inspector?.name || inspectorId} (${data.incident?.id || ''}).`
          : `Inspection task & live alert sent to Inspector ${data.inspector?.name || inspectorId} (${data.incident?.id || ''}).`
      );
      await onRefreshState?.();
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Unable to dispatch inspector');
    } finally {
      setDispatchBusyId(null);
      setSubmitting(false);
    }
  };

  const handleDispatchSpecificPatrol = async (patrolId: string) => {
    if (!selectedCase) return;
    setDispatchBusyId(patrolId);
    setSubmitting(true);
    setAuditNotice(null);
    try {
      const res = await authFetch(
        `/api/hub/cases/${encodeURIComponent(selectedCase.id)}/dispatch-patrol`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patrolId,
            note: notesInput.trim() || undefined,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Patrol dispatch failed (HTTP ${res.status})`);
      setDispatchPickerOpen(false);
      setAuditNotice(
        isAr
          ? `تم توجيه دورية المسح الذكي ${data.patrolId || patrolId} لفحص الحالة ${selectedCase.id}.`
          : `Mobile ANPR Patrol ${data.patrolId || patrolId} dispatched to inspect case ${selectedCase.id}.`
      );
      await onRefreshState?.();
    } catch (err) {
      setAuditNotice(err instanceof Error ? err.message : 'Unable to dispatch patrol');
    } finally {
      setDispatchBusyId(null);
      setSubmitting(false);
    }
  };

  const handleDispatchReinspect = async () => {
    if (!selectedCase) return;
    setDispatchPickerOpen(true);
  };

  const handleReplayRmsScenario = async (scenario: 'arrival' | 'departure' | 'pod_violation') => {
    setRmsReplayBusy(scenario);
    setRmsReplayNotice(null);
    const now = new Date().toISOString();
    const stamp = Date.now();
    const payload =
      scenario === 'arrival'
        ? {
            data: {
              payload: {
                original: {
                  photos: [
                    {
                      url: 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg',
                      sha256: '63c7565e0b80ee24c3f7495990715e69e39ec0414d5b87c7d6c23a0d29ff3380',
                      viewType: 'plate',
                      sizeBytes: 490466,
                      capturedAt: now,
                      contentType: 'image/jpeg',
                      facesMasked: true,
                    },
                  ],
                  eventId: `19e3c8b2-4f0e-4bf9-9c29-${stamp}`,
                  vehicle: {
                    region: 'RAK',
                    country: 'AE',
                    vehicleId: '19e3c8b2-4f0e-4bf9-9c29-78049cabea7e',
                    numberText: 'M88041',
                    plateFormat: null,
                    vehicle_bbox: {
                      corners: [
                        { lat: 55.7803265, lon: 37.7109617 },
                        { lat: 55.7803601, lon: 37.7109946 },
                        { lat: 55.780368, lon: 37.710969 },
                        { lat: 55.7803344, lon: 37.7109361 },
                      ],
                    },
                    identityStatus: 'reliable',
                  },
                  eventType: 'observation',
                  observedAt: now,
                  provenance: 'synthetic',
                  encounterId: '8a3c787c217841caf58b8745a2e98580',
                  mapRevision: 1,
                  territoryId: 'moscow-pilot',
                  qualityFlags: [],
                  operatorReview: 'confirmed',
                  violationTypes: [],
                  slotObservations: [
                    { slotId: 'PU_16', occupancy: 'occupied', parkingState: 'parked', bindingStatus: 'reliable' },
                  ],
                },
              },
              occurredAt: now,
              messageType: 'nonpayment.submitted',
              correlationId: `19e3c8b2-${stamp}`,
              contractVersion: '1.0.0-draft.6',
              integrationClientId: 'rms-ajman-01',
            },
            text: 'nonpayment.submitted',
            chat_id: '8a3c787c217841caf58b8745a2e98580',
            message_id: `nonpayment.submitted:PU_16:${stamp}`,
          }
        : scenario === 'departure'
          ? {
              data: {
                payload: {
                  original: {
                    photos: [],
                    eventId: `PU_16:${stamp}`,
                    vehicle: null,
                    eventType: 'observation',
                    observedAt: now,
                    provenance: 'synthetic',
                    encounterId: `e324588ad02f39c0eb5a98e8${stamp}`,
                    mapRevision: 1,
                    territoryId: 'moscow-pilot',
                    qualityFlags: [],
                    violationTypes: [],
                    slotObservations: [
                      { slotId: 'PU_16', occupancy: 'free', parkingState: 'unknown', bindingStatus: 'reliable' },
                    ],
                  },
                },
                occurredAt: now,
                messageType: 'nonpayment.submitted',
                correlationId: `PU_16:${stamp}`,
                contractVersion: '1.0.0-draft.6',
                integrationClientId: 'rms-ajman-01',
              },
              text: 'nonpayment.submitted',
              chat_id: `e324588ad02f39c0eb5a98e8${stamp}`,
              message_id: `nonpayment.submitted:PU_16:free:${stamp}`,
            }
          : {
              data: {
                payload: {
                  original: {
                    photos: [
                      {
                        url: 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg',
                        sha256: '3ee61739958cbe61f3148d9bc559869e27fc4d096786b262da0222a615f02e08',
                        viewType: 'plate',
                        sizeBytes: 504042,
                        capturedAt: now,
                        contentType: 'image/jpeg',
                        facesMasked: true,
                      },
                    ],
                    eventId: `f453c3c9-246e-43fa-9b89-${stamp}`,
                    vehicle: {
                      region: 'RAK',
                      country: 'AE',
                      vehicleId: 'f453c3c9-246e-43fa-9b89-e6279d8cf02d',
                      numberText: 'M88041',
                      plateFormat: null,
                      vehicle_bbox: {
                        corners: [
                          { lat: 55.7804151, lon: 37.7106057 },
                          { lat: 55.7804364, lon: 37.710665 },
                          { lat: 55.7804504, lon: 37.7106491 },
                          { lat: 55.780429, lon: 37.7105898 },
                        ],
                      },
                      identityStatus: 'reliable',
                    },
                    eventType: 'violation_candidate',
                    observedAt: now,
                    provenance: 'synthetic',
                    encounterId: '15cdc083972b2d76d100388620e33d41',
                    mapRevision: 1,
                    territoryId: 'moscow-pilot',
                    qualityFlags: [],
                    operatorReview: 'confirmed',
                    violationTypes: ['disabled_spot'],
                    slotObservations: [
                      { slotId: 'PU_12', occupancy: 'occupied', parkingState: 'parked', bindingStatus: 'reliable' },
                    ],
                  },
                },
                occurredAt: now,
                messageType: 'violation.submitted',
                correlationId: `f453c3c9-${stamp}`,
                contractVersion: '1.0.0-draft.6',
                integrationClientId: 'rms-ajman-01',
              },
              text: 'violation.submitted',
              chat_id: '15cdc083972b2d76d100388620e33d41',
              message_id: `violation.submitted:PU_12:${stamp}`,
            };

    try {
      const res = await fetch('/api/hub/ingest/rms-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (onRefreshState) await onRefreshState();
      setStageFilter('all');
      setZoneFilter('ALL');
      setViolationFilter('ALL');
      if (data.caseId) {
        setSelectedId(data.caseId);
        setMobileShowDetail(true);
      } else if (Array.isArray(data.affectedCaseIds) && data.affectedCaseIds[0]) {
        setSelectedId(data.affectedCaseIds[0]);
        setMobileShowDetail(true);
      }
      setRmsReplayNotice(
        scenario === 'departure'
          ? `RMS Departure: ${data.slotId || 'PU_16'} cleared to free${
              data.affectedCaseIds?.length ? ` · closed ${data.affectedCaseIds.join(', ')}` : ''
            }`
          : scenario === 'pod_violation'
            ? `RMS POD Violation: ${data.plate || 'RAK M 88041'} at ${data.slotId || 'PU_12'} → ${data.caseId || 'opened'}`
            : `RMS Arrival: ${data.plate || 'RAK M 88041'} at ${data.slotId || 'PU_16'} → ${data.caseId || 'updated'}`
      );
    } finally {
      setRmsReplayBusy(null);
    }
  };

  const graceStepIndex =
    selectedCase?.stage === 'initial_capture'
      ? 0
      : selectedCase?.stage === 'system_recheck_5m'
        ? 1
        : selectedCase?.stage === 'robot_reinspect_10m'
          ? 2
          : 3;

  const selectedIsViolation = selectedCase ? isViolationAlert(selectedCase) : false;
  const selectedSpace = selectedCase
    ? state.spaces.find((s) => s.id === selectedCase.spaceId) || null
    : null;
  const matchedVehicleModel = selectedSpace?.vehicleType || null;

  const rawInitialPhotoUrl = selectedCase
    ? resolveRealEvidencePhotoUrl(selectedCase.initialObservation.imageUrl)
    : null;
  const repeatPhotoUrl = selectedCase
    ? resolveRealEvidencePhotoUrl(selectedCase.repeatObservation?.imageUrl)
    : null;
  const initialPhotoUrl =
    rawInitialPhotoUrl && !rawInitialPhotoUrl.startsWith('/api/rms/s3-photo')
      ? rawInitialPhotoUrl
      : repeatPhotoUrl?.startsWith('data:image/')
        ? repeatPhotoUrl
        : rawInitialPhotoUrl || repeatPhotoUrl;

  const workbenchInner = !selectedCase ? (
    <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
      {t.inspSelectPrompt}
    </div>
  ) : (
    <div>
      {/* Case Header */}
      <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <UaeLicensePlate plate={selectedCase.plate} size="md" />
          <div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedCase.id} · {selectedCase.zoneId} · {t.parkingSpace} {selectedCase.spaceId}
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {getExactViolationLabel(selectedCase, selectedSpace?.type, lang)}
              </span>
              {getExactViolationTags(selectedCase, lang)
                .slice(1)
                .map((extraTag) => (
                  <span
                    key={extraTag}
                    className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-700 dark:text-slate-300"
                  >
                    + {extraTag}
                  </span>
                ))}
              {typeof selectedCase.fineAed === 'number' && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-rose-500/12 border border-rose-500/30 font-mono text-[11px] font-extrabold text-rose-700 dark:text-rose-300 tabular-nums">
                  AED {selectedCase.fineAed}
                </span>
              )}
              {selectedIsViolation && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#9F1239] text-white text-[10px] font-extrabold tracking-wide uppercase shadow-2xs">
                  <ShieldAlert className="w-3 h-3" />
                  <span>
                    {pickLang(lang, {
                      en: 'Violation Alert',
                      ar: 'تنبيه مخالفة',
                      ur: 'خلاف ورزی الرٹ',
                      ru: 'Нарушение',
                    })}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLocateSpace && (
            <button
              type="button"
              onClick={() => onLocateSpace(selectedCase.zoneId, selectedCase.spaceId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0054A6]/10 hover:bg-[#0054A6]/20 border border-[#0054A6]/30 text-xs font-bold text-[#0054A6] dark:text-sky-300 cursor-pointer whitespace-nowrap transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, { en: 'Locate on Map', ar: 'عرض على الخريطة', ur: 'نقشے پر دیکھیں', ru: 'На карте' })}
              </span>
            </button>
          )}
          {selectedCase.settlementStatus && selectedCase.settlementStatus !== 'unpaid' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {selectedCase.settlementStatus === 'waived'
                  ? pickLang(lang, { en: 'Waived', ar: 'معفى', ur: 'معاف', ru: 'Списан' })
                  : pickLang(lang, {
                      en: `Settled AED ${selectedCase.settledAmountAed ?? 0}`,
                      ar: `مسدد ${selectedCase.settledAmountAed ?? 0} درهم`,
                      ur: `ادا شدہ ${selectedCase.settledAmountAed ?? 0}`,
                      ru: `Оплачено ${selectedCase.settledAmountAed ?? 0}`,
                    })}
              </span>
            </span>
          ) : (
            selectedCase.stage === 'confirmed' &&
            onOpenBilling && (
              <button
                type="button"
                onClick={onOpenBilling}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-xs cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>
                  {pickLang(lang, { en: 'Collect Fine', ar: 'تحصيل الغرامة', ur: 'جرمانہ وصول', ru: 'Оплатить штраф' })}
                </span>
              </button>
            )
          )}

          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border ${
              selectedIsViolation
                ? 'bg-white dark:bg-slate-900 border-rose-300 dark:border-rose-800 text-[#E11D48] dark:text-rose-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {selectedIsViolation ? (
              <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
            ) : (
              <Clock className="w-4 h-4 text-amber-500" />
            )}
            <span>{stageLabels[selectedCase.stage]}</span>
          </span>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* 0m -> 5m -> 10m Grace Period & Re-Inspection Workflow (Gradient Bordered) */}
        <div
          className={`p-[1.5px] rounded-[17.5px] ${
            selectedIsViolation
              ? 'bg-gradient-to-r from-red-500/85 via-[#E11D48]/75 to-red-700/80'
              : 'bg-gradient-to-br from-sky-300/65 via-slate-200/80 to-teal-300/60 dark:from-sky-500/40 dark:via-slate-700 dark:to-emerald-500/35'
          }`}
        >
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {selectedCase.paymentCheckSummary}
              </div>
              {['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(
                selectedCase.stage
              ) && (
                <button
                  onClick={() => onAdvanceGrace(selectedCase.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-sm shadow-sky-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>{t.inspAdvanceGraceBtn}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
              {[
                {
                  step: t.inspStep1Title,
                  desc: t.inspStep1Desc,
                  active: graceStepIndex >= 0,
                },
                {
                  step: t.inspStep2Title,
                  desc: t.inspStep2Desc,
                  active: graceStepIndex >= 1,
                },
                {
                  step: t.inspStep3Title,
                  desc: t.inspStep3Desc,
                  active: graceStepIndex >= 2,
                },
                {
                  step: t.inspStep4Title,
                  desc: t.inspStep4Desc,
                  active: graceStepIndex >= 3,
                },
              ].map((s, idx) => (
                <div
                  key={s.step}
                  className={`p-[1px] rounded-[13px] ${
                    s.active
                      ? selectedIsViolation
                        ? 'bg-gradient-to-br from-red-500/80 via-[#E11D48]/60 to-rose-600/75'
                        : 'bg-gradient-to-br from-sky-400/75 via-blue-400/45 to-teal-400/65'
                      : 'bg-gradient-to-br from-slate-200/80 to-slate-300/60 dark:from-slate-800 dark:to-slate-700'
                  }`}
                >
                  <div
                    className={`h-full p-2.5 rounded-xl ${
                      s.active
                        ? 'bg-white dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'bg-slate-100/85 dark:bg-slate-900/70 text-slate-500'
                    }`}
                  >
                    <div className="font-bold">
                      0{idx + 1}. {s.step}
                    </div>
                    <div className="mt-0.5 text-[11px] opacity-85">{s.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Real Capture Evidence Photo(s) — Never inject dummy stock photos */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {initialPhotoUrl ? (
            <EvidencePhotoCard
              title={
                selectedIsViolation
                  ? isAr
                    ? 'صورة التقرير 01 · دليل المخالفة واللوحة'
                    : 'Report Photo 01 · Plate & Privacy Evidence'
                  : t.inspInitialObs
              }
              sourceLabel={`${selectedCase.initialObservation.sourceType} · ${selectedCase.initialObservation.sourceId}`}
              imageUrl={initialPhotoUrl}
              plate={selectedCase.initialObservation.plate}
              vehicleModel={matchedVehicleModel}
              confidence={selectedCase.initialObservation.confidence}
              timestamp={selectedCase.initialObservation.timestamp}
              note={selectedCase.initialObservation.note}
              isViolation={selectedIsViolation}
              isAr={isAr}
              onExpand={setLightboxPhoto}
            />
          ) : (
            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-slate-300/70 via-slate-200/80 to-slate-300/70 dark:from-slate-700 dark:via-slate-800 dark:to-slate-700">
              <div className="h-full min-h-[260px] rounded-2xl flex flex-col items-center justify-center p-6 text-center bg-slate-50/90 dark:bg-slate-900/80">
                <CameraOff className="w-8 h-8 text-slate-400 mb-2" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isAr ? 'لا توجد صورة مرفقة لهذه الحالة' : 'No Capture Photo Attached'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  {selectedCase.initialObservation.note}
                </p>
              </div>
            </div>
          )}

          {selectedCase.repeatObservation && repeatPhotoUrl ? (
            <EvidencePhotoCard
              title={
                selectedIsViolation
                  ? isAr
                    ? 'صورة التقرير 02 · تأكيد المخالفة'
                    : 'Report Photo 02 · Violation Verification'
                  : t.inspRepeatObs
              }
              sourceLabel={`${selectedCase.repeatObservation.sourceType} · ${selectedCase.repeatObservation.sourceId}`}
              imageUrl={repeatPhotoUrl}
              plate={selectedCase.repeatObservation.plate}
              vehicleModel={matchedVehicleModel}
              confidence={selectedCase.repeatObservation.confidence}
              timestamp={selectedCase.repeatObservation.timestamp}
              note={selectedCase.repeatObservation.note}
              isViolation={selectedIsViolation}
              isAr={isAr}
              onExpand={setLightboxPhoto}
            />
          ) : (
            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-400/60 via-slate-200/85 to-sky-400/55 dark:from-emerald-500/40 dark:via-slate-700 dark:to-sky-500/40">
              <div className="h-full min-h-[260px] rounded-2xl flex flex-col items-center justify-center p-6 text-center bg-slate-50/90 dark:bg-slate-900/80">
                <PatrolRobotSvgIcon className="w-9 h-9 mb-2" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t.inspNoRepeatTitle}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  {t.inspNoRepeatDesc} ({selectedCase.spaceId})
                </p>
                {!['confirmed', 'rejected'].includes(selectedCase.stage) && (
                  <button
                    type="button"
                    onClick={handleDispatchReinspect}
                    disabled={submitting}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-teal-600 hover:brightness-110 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <Bot className="w-3.5 h-3.5" />
                    <span>
                      {isAr ? 'توجيه مفتش أو روبوت' : 'Dispatch Inspector / Robot'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {selectedCase.rmsMeta && (
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-[11px] font-mono space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                <span className="font-sans font-extrabold text-xs text-slate-800 dark:text-slate-100">
                  {isAr
                    ? 'بيانات بروتوكول الروبوت (RMS 1.0.0-draft.6)'
                    : 'RMS Contract Telemetry (1.0.0-draft.6)'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-500/12 text-[#0054A6] dark:text-sky-300 text-[10px] font-bold">
                  {selectedCase.rmsMeta.closedReason === 'departed'
                    ? 'Departure · occupancy=free'
                    : selectedCase.rmsMeta.rawViolationTypes?.length
                      ? `violation.submitted (${selectedCase.rmsMeta.rawViolationTypes.join(', ')})`
                      : 'nonpayment.submitted (occupied)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {selectedCase.rmsMeta.integrationClientId || 'rms-ajman-01'} ·{' '}
                  {selectedCase.rmsMeta.territoryId || 'pilot'} (rev{' '}
                  {selectedCase.rmsMeta.mapRevision ?? 1})
                </span>
                <button
                  type="button"
                  onClick={() => setShowRmsJson((v) => !v)}
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-sans font-bold text-[#0054A6] dark:text-sky-400 hover:border-[#0054A6] cursor-pointer"
                >
                  {showRmsJson
                    ? isAr
                      ? 'إخفاء JSON'
                      : 'Hide JSON'
                    : isAr
                      ? 'عرض رسالة RMS'
                      : 'Inspect JSON'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-600 dark:text-slate-300">
              <div className="truncate">
                <span className="text-slate-400">encounter:</span>{' '}
                {selectedCase.rmsMeta.encounterId?.slice(0, 14) || '—'}
              </div>
              <div className="truncate">
                <span className="text-slate-400">rmsReview:</span>{' '}
                {selectedCase.rmsMeta.operatorReview || 'unreviewed'}
                {selectedCase.rmsMeta.rawViolationTypes?.length
                  ? ` (${selectedCase.rmsMeta.rawViolationTypes.join(', ')})`
                  : ''}
              </div>
              <div className="truncate">
                {selectedCase.rmsMeta.departedAt ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    departed: {selectedCase.rmsMeta.departedAt.slice(11, 19)} UTC
                  </span>
                ) : selectedCase.initialObservation.sha256 ? (
                  <span>
                    sha256: {selectedCase.initialObservation.sha256.slice(0, 12)}…
                  </span>
                ) : (
                  <span>provenance: {selectedCase.rmsMeta.provenance || 'live'}</span>
                )}
              </div>
            </div>
            {showRmsJson && (
              <pre
                dir="ltr"
                className="p-2.5 rounded-xl bg-slate-950 text-emerald-300 text-[10.5px] overflow-x-auto max-h-56 leading-relaxed"
              >
                {JSON.stringify(
                  {
                    message_id: selectedCase.rmsMeta.messageId,
                    chat_id: selectedCase.rmsMeta.encounterId,
                    data: {
                      contractVersion: selectedCase.rmsMeta.contractVersion || '1.0.0-draft.6',
                      integrationClientId: selectedCase.rmsMeta.integrationClientId || 'rms-ajman-01',
                      messageType: selectedCase.rmsMeta.rawViolationTypes?.length
                        ? 'violation.submitted'
                        : 'nonpayment.submitted',
                      payload: {
                        original: {
                          eventId: selectedCase.rmsMeta.eventId,
                          encounterId: selectedCase.rmsMeta.encounterId,
                          territoryId: selectedCase.rmsMeta.territoryId,
                          mapRevision: selectedCase.rmsMeta.mapRevision ?? 1,
                          operatorReview: selectedCase.rmsMeta.operatorReview,
                          violationTypes: selectedCase.rmsMeta.rawViolationTypes || [],
                          slotObservations: [
                            {
                              slotId: selectedCase.spaceId,
                              occupancy:
                                selectedCase.rmsMeta.closedReason === 'departed'
                                  ? 'free'
                                  : 'occupied',
                              parkingState:
                                selectedCase.rmsMeta.closedReason === 'departed'
                                  ? 'unknown'
                                  : 'parked',
                              bindingStatus: 'reliable',
                            },
                          ],
                          vehicle:
                            selectedCase.rmsMeta.closedReason === 'departed'
                              ? null
                              : {
                                  numberText: selectedCase.rawPlate,
                                  plateFormatted: selectedCase.plate,
                                  identityStatus: 'reliable',
                                  vehicle_bbox: selectedSpace?.vehicleBbox || undefined,
                                },
                          photos: selectedCase.initialObservation.sha256
                            ? [
                                {
                                  viewType: 'plate',
                                  sha256: selectedCase.initialObservation.sha256,
                                  facesMasked: selectedCase.initialObservation.facesMasked ?? true,
                                  capturedAt: selectedCase.initialObservation.timestamp,
                                },
                              ]
                            : [],
                        },
                      },
                    },
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>
        )}

        {/* Plate Correction & Decision Controls */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.inspVerifiedPlateLabel}
                </label>
                <button
                  type="button"
                  disabled={verifyingPlate}
                  onClick={() => void handleVerifyCasePlateFromPhoto(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6]/20 border border-[#0054A6]/30 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {verifyingPlate ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <ScanLine className="w-3 h-3" />
                  )}
                  <span>
                    {verifyingPlate
                      ? isAr
                        ? 'جاري الفحص...'
                        : 'Scanning Photo...'
                      : isAr
                        ? 'فحص اللوحة محلياً (ANPR)'
                        : 'Scan Photo (Local ANPR)'}
                  </span>
                </button>
              </div>
              <input
                type="text"
                dir="ltr"
                value={plateInput}
                onChange={(e) => setPlateInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono font-semibold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {t.inspRawOutputNote}{' '}
                <span className="font-mono">{selectedCase.rawPlate}</span>
              </p>

              {/* Live or persisted UAE ANPR Vision verification banner */}
              {verifyFeedback ? (
                <div
                  className={`mt-2 p-2.5 rounded-xl border text-[11px] space-y-1.5 ${
                    !verifyFeedback.ok
                      ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      : verifyFeedback.mismatch && !verifyFeedback.applied
                        ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{verifyFeedback.message}</span>
                    {typeof verifyFeedback.confidence === 'number' && verifyFeedback.detected && (
                      <span className="font-mono font-bold">
                        {Math.round(verifyFeedback.confidence * 100)}%
                      </span>
                    )}
                  </div>
                  {verifyFeedback.vehicleMakeModel && (
                    <div className="text-[11px] font-semibold">
                      {isAr ? 'المركبة (CV محلي):' : 'Vehicle CV:'} {verifyFeedback.vehicleMakeModel}
                      {typeof verifyFeedback.vehicleConfidence === 'number'
                        ? ` (${Math.round(verifyFeedback.vehicleConfidence * 100)}%)`
                        : ''}
                    </div>
                  )}
                  {verifyFeedback.reasoning && (
                    <p className="text-[10.5px] opacity-85">{verifyFeedback.reasoning}</p>
                  )}
                  {verifyFeedback.ok &&
                    (verifyFeedback.mismatch || verifyFeedback.vehicleDetected) &&
                    !verifyFeedback.applied && (
                      <button
                        type="button"
                        disabled={verifyingPlate}
                        onClick={() => void handleVerifyCasePlateFromPhoto(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>
                          {isAr
                            ? 'اعتماد اللوحة ونوع المركبة للحالة والموقف'
                            : 'Apply Plate & Vehicle Model to Case & Bay'}
                        </span>
                      </button>
                    )}
                </div>
              ) : selectedCase.anprVerification ? (
                <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-sky-50/75 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/60 text-[11px] text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400 shrink-0" />
                    <span className="truncate">
                      {isAr
                        ? `تم التحقق محلياً: ${selectedCase.anprVerification.formattedPlate}${selectedCase.anprVerification.vehicleMakeModel && selectedCase.anprVerification.vehicleMakeModel !== 'Unknown' ? ` · ${selectedCase.anprVerification.vehicleMakeModel}` : ''}`
                        : `Local CV Verified: ${selectedCase.anprVerification.formattedPlate}${selectedCase.anprVerification.vehicleMakeModel && selectedCase.anprVerification.vehicleMakeModel !== 'Unknown' ? ` · ${selectedCase.anprVerification.vehicleMakeModel}` : ''}`}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    {Math.round(selectedCase.anprVerification.confidence * 100)}%
                  </span>
                </div>
              ) : null}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isAr ? 'تصحيح نوع المخالفة (حسب التنبيه)' : 'Violation / Alert Type Correction'}
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={violationTypeInput}
                    disabled={selectedCase.stage === 'rejected' || updatingViolationType}
                    onChange={(e) =>
                      setViolationTypeInput(e.target.value as InspectionCase['violationType'])
                    }
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-60"
                  >
                    {(
                      [
                        'Non-payment',
                        'Overstay',
                        'POD misuse',
                        'EV non-charging',
                        'Restricted zone',
                        'Double parking',
                      ] as InspectionCase['violationType'][]
                    ).map((vt) => (
                      <option key={vt} value={vt}>
                        {vt} · AED {getConfiguredFineForType(vt)}
                      </option>
                    ))}
                  </select>
                  {selectedCase.stage !== 'rejected' &&
                    violationTypeInput !== selectedCase.violationType && (
                      <button
                        type="button"
                        disabled={updatingViolationType}
                        onClick={() => void handleUpdateViolationType()}
                        className="px-3 py-2 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {updatingViolationType
                          ? '...'
                          : isAr
                            ? 'تطبيق التعديل'
                            : 'Apply Type'}
                      </button>
                    )}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr
                    ? `الغرامة المرتبطة تلقائياً: ${getConfiguredFineForType(violationTypeInput)} درهم`
                    : `Auto-adjusted fine & bay rule: AED ${getConfiguredFineForType(violationTypeInput)}`}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t.inspNotesLabel}
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder={t.inspNotesPlaceholder}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Live Unified PlateStatus Verdict Banner */}
          {livePlateStatus && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                livePlateStatus.compliant
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : livePlateStatus.elsewhereZoneCode
                  ? 'bg-amber-50/85 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[10.5px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10">
                  {livePlateStatus.status}
                </span>
                {livePlateStatus.elsewhereZoneCode && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white font-mono text-[10px] font-bold">
                    Paid in {livePlateStatus.elsewhereZoneCode}
                  </span>
                )}
                <span className="truncate font-medium">{livePlateStatus.summary}</span>
              </div>
              {selectedCase.reviewRounds ? (
                <span className="font-mono text-[10.5px] font-bold text-amber-600 dark:text-amber-400">
                  Round {selectedCase.reviewRounds}
                </span>
              ) : null}
            </div>
          )}

          {auditNotice && (
            <div className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-[#0054A6] dark:text-sky-300">
              {auditNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {selectedCase.stage === 'disputed' && selectedCase.disputeReason
                ? `${isAr ? 'سبب الاعتراض:' : 'Driver Appeal:'} ${selectedCase.disputeReason}`
                : selectedCase.stage === 'returned' && selectedCase.returnReason
                ? `${isAr ? 'سبب الإعادة:' : 'Returned:'} ${selectedCase.returnReason}`
                : selectedCase.decisionBy
                ? `${t.inspLastDecisionBy} ${selectedCase.decisionBy}`
                : t.inspPendingDecision}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedCase.stage === 'rejected' ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300/80 dark:border-slate-700">
                  <X className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? 'تم رفض الحالة وإغلاقها — لا توجد إجراءات متاحة'
                      : 'Case Rejected & Closed — No Further Actions'}
                  </span>
                </span>
              ) : selectedCase.stage === 'confirmed' ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? 'تم اعتماد المخالفة وإصدارها'
                      : 'Violation Confirmed & Issued'}
                  </span>
                </span>
              ) : (
                <>
                  {selectedCase.stage === 'returned' ? (
                    <button
                      type="button"
                      onClick={handleResubmitCase}
                      disabled={auditActionBusy}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إعادة التقديم للمراجعة' : 'Resubmit for Audit'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleReturnCase}
                      disabled={auditActionBusy || submitting}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-amber-400/70 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إعادة للأدلة' : 'Return'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDispatchPickerOpen(true)}
                    disabled={submitting || auditActionBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-sky-400/70 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 text-[#0054A6] dark:text-sky-300 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{isAr ? 'توجيه للتفتيش' : 'Dispatch'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('reject')}
                    disabled={submitting || auditActionBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t.inspRejectBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('defer')}
                    disabled={submitting || auditActionBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white shadow-sm shadow-amber-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    <span>{t.inspDeferBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('confirm')}
                    disabled={submitting || auditActionBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#9F1239] hover:from-[#F43F5E] hover:to-[#E11D48] text-white shadow-sm shadow-rose-500/25 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.inspConfirmBtn}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Persistent Case Communication Chat (Admin/Ops <-> Inspector) & Start-to-End Lifecycle Log */}
          <div className="pt-2">
            <CaseHistoryAndChatPanel
              caseItem={selectedCase}
              lang={lang}
              currentRole="ops"
            />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Interactive Parking Ticket Alerts KPI & Quick Filter Strip with Gradient Borders */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={`p-[1.5px] rounded-[17.5px] transition-all ${
            stageFilter === 'all'
              ? 'bg-gradient-to-br from-[#0054A6] via-sky-400 to-cyan-500 shadow-sm shadow-sky-500/20'
              : 'bg-gradient-to-br from-sky-300/70 via-slate-200/85 to-teal-300/60 dark:from-sky-500/40 dark:via-slate-700 dark:to-teal-500/40'
          }`}
        >
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`w-full h-full text-start p-3.5 rounded-2xl backdrop-blur-xl transition-all cursor-pointer ${
              stageFilter === 'all'
                ? 'bg-white dark:bg-[#111827]'
                : 'bg-white/90 dark:bg-[#111827]/90 hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>{isAr ? 'إجمالي تنبيهات التذاكر' : 'All Ticket Alerts'}</span>
              <Ticket className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {alertCounts.total}
            </div>
          </button>
        </div>

        {/* Violation KPI Wrapped in Sleek Red Gradient Border (No Red Bg Shadow) */}
        <div
          className={`rounded-[17.5px] transition-all ${
            stageFilter === 'violations'
              ? 'p-[2px] bg-gradient-to-r from-red-600 via-[#E11D48] to-[#9F1239] shadow-xs'
              : 'p-[1.5px] bg-gradient-to-r from-red-500/85 via-[#E11D48]/80 to-red-700/85 hover:from-red-600 hover:to-[#9F1239] shadow-none'
          }`}
        >
          <button
            type="button"
            onClick={() => setStageFilter('violations')}
            className={`w-full h-full text-start p-3.5 rounded-2xl transition-all cursor-pointer ${
              stageFilter === 'violations'
                ? 'bg-white dark:bg-[#111827]'
                : 'bg-white/95 dark:bg-[#111827]/95 hover:bg-white dark:hover:bg-[#111827]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-[#E11D48] dark:text-rose-400">
              <span>{isAr ? 'تنبيهات المخالفات' : 'Violation Alerts'}</span>
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#E11D48] dark:text-rose-400">
              {alertCounts.violations}
            </div>
          </button>
        </div>

        <div
          className={`p-[1.5px] rounded-[17.5px] transition-all ${
            stageFilter === 'grace'
              ? 'bg-gradient-to-br from-amber-500 via-orange-400 to-rose-400 shadow-sm shadow-amber-500/20'
              : 'bg-gradient-to-br from-amber-300/70 via-slate-200/85 to-orange-300/60 dark:from-amber-500/40 dark:via-slate-700 dark:to-orange-500/40'
          }`}
        >
          <button
            type="button"
            onClick={() => setStageFilter('grace')}
            className={`w-full h-full text-start p-3.5 rounded-2xl backdrop-blur-xl transition-all cursor-pointer ${
              stageFilter === 'grace'
                ? 'bg-white dark:bg-[#111827]'
                : 'bg-white/90 dark:bg-[#111827]/90 hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400">
              <span>{isAr ? 'تنبيهات فترة المهلة' : 'Grace Check Alerts'}</span>
              <Clock className="w-4 h-4" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-amber-600 dark:text-amber-400">
              {alertCounts.grace}
            </div>
          </button>
        </div>

        <div
          className={`p-[1.5px] rounded-[17.5px] transition-all ${
            stageFilter === 'resolved'
              ? 'bg-gradient-to-br from-emerald-500 via-teal-400 to-cyan-500 shadow-sm shadow-emerald-500/20'
              : 'bg-gradient-to-br from-emerald-300/70 via-slate-200/85 to-teal-300/60 dark:from-emerald-500/40 dark:via-slate-700 dark:to-teal-500/40'
          }`}
        >
          <button
            type="button"
            onClick={() => setStageFilter('resolved')}
            className={`w-full h-full text-start p-3.5 rounded-2xl backdrop-blur-xl transition-all cursor-pointer ${
              stageFilter === 'resolved'
                ? 'bg-white dark:bg-[#111827]'
                : 'bg-white/90 dark:bg-[#111827]/90 hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <span>{isAr ? 'مكتمل / ملتزم' : 'Resolved & Closed'}</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {alertCounts.resolved}
            </div>
          </button>
        </div>
      </div>

      {/* Collapsible RMS 1.0.0-draft.6 Scenario Replay Bar — keeps cases & evidence photos above the fold */}
      <div className="rounded-2xl bg-white/95 dark:bg-[#111827]/95 border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRmsSimulator((prev) => !prev)}
          aria-expanded={showRmsSimulator}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-start hover:bg-slate-50/80 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-400 flex items-center justify-center shrink-0">
              <Bot className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
              {isAr
                ? 'محاكاة رسائل روبوت RMS (1.0.0-draft.6)'
                : 'RMS Test Scenarios (1.0.0-draft.6)'}
            </span>
            {rmsReplayNotice && (
              <span className="hidden sm:inline text-[11px] font-medium text-emerald-700 dark:text-emerald-300 truncate">
                · {rmsReplayNotice}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
            <span>
              {showRmsSimulator
                ? isAr
                  ? 'إخفاء'
                  : 'Hide'
                : isAr
                  ? 'اختبار'
                  : 'Replay'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                showRmsSimulator ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        {showRmsSimulator && (
          <div className="px-3.5 pb-3 pt-1 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {rmsReplayNotice ||
                (isAr
                  ? 'اختبر وصول المركبة أو مغادرتها أو مخالفة ذوي الهمم مباشرة في قائمة الحالات'
                  : 'Replay Arrival, Departure (free), or Accessible Violation payloads straight into this Cases queue')}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={rmsReplayBusy !== null}
                onClick={() => void handleReplayRmsScenario('arrival')}
                className="px-2.5 py-1.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-500/30 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 cursor-pointer disabled:opacity-50"
              >
                {rmsReplayBusy === 'arrival' ? '...' : '1. Arrival · RAK M 88041 (PU_16)'}
              </button>
              <button
                type="button"
                disabled={rmsReplayBusy !== null}
                onClick={() => void handleReplayRmsScenario('departure')}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
              >
                {rmsReplayBusy === 'departure' ? '...' : '2. Departure · Free (PU_16)'}
              </button>
              <button
                type="button"
                disabled={rmsReplayBusy !== null}
                onClick={() => void handleReplayRmsScenario('pod_violation')}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/30 text-[11px] font-bold text-[#E11D48] dark:text-rose-300 cursor-pointer disabled:opacity-50"
              >
                {rmsReplayBusy === 'pod_violation' ? '...' : '3. POD Violation · RAK M 88041 (PU_12)'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Split Inspection & Ticket Alerts Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Queue List — Sticky on desktop, clean single-elevation border */}
        <div
          className={`xl:col-span-4 xl:sticky xl:top-0 ${
            mobileShowDetail ? 'hidden xl:block' : 'block'
          } rounded-[24px] bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden`}
        >
          <div>
            <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.inspSearchPlaceholder}
                    className="w-full ps-8 pe-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                  {filteredCases.length}
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetAlertFilters}
                    title={isAr ? 'إعادة ضبط الفلاتر' : 'Reset filters'}
                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Ticket Alert Stage Tabs */}
              <div className="grid grid-cols-6 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
                {(
                  [
                    ['all', t.inspFilterAll],
                    ['violations', isAr ? 'مخالفات' : 'Violations'],
                    ['open', t.inspFilterOpen],
                    ['returned', isAr ? 'مُعاد' : 'Returned'],
                    ['disputed', isAr ? 'اعتراضات' : 'Appeals'],
                    ['resolved', isAr ? 'مكتمل' : 'Closed'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    title={label}
                    onClick={() => setStageFilter(k)}
                    className={`min-w-0 truncate py-1.5 px-1 text-[11px] font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                      stageFilter === k
                        ? k === 'violations'
                          ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-xs'
                          : k === 'returned' || k === 'disputed'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {clearEligibleCount > 0 && (
                <button
                  type="button"
                  disabled={auditActionBusy}
                  onClick={handleApproveClearCases}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? `اعتماد الحالات الواضحة (${clearEligibleCount})`
                      : `Approve Clear Cases (${clearEligibleCount})`}
                  </span>
                </button>
              )}

              {/* Separate Violation Types Quick Pill Bar (mirrored with Inspector System) */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(
                  [
                    'ALL',
                    'Non-payment',
                    'Overstay',
                    'POD misuse',
                    'EV non-charging',
                    'Restricted zone',
                    'Double parking',
                  ] as Array<'ALL' | InspectionCase['violationType']>
                ).map((vt) => {
                  const vtCount =
                    vt === 'ALL'
                      ? state.cases.length
                      : state.cases.filter((c) => c.violationType === vt).length;
                  const activeVt = violationFilter === vt;
                  return (
                    <button
                      key={vt}
                      type="button"
                      onClick={() => setViolationFilter(vt)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        activeVt
                          ? vt === 'ALL'
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'bg-rose-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>{vt === 'ALL' ? (isAr ? 'الكل' : 'All Types') : vt}</span>
                      <span
                        className={`px-1 rounded-full font-mono text-[9px] ${
                          activeVt ? 'bg-white/20 text-white dark:text-slate-900' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {vtCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Zone + Violation Type + Sort Alert Filters */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="relative">
                  <select
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    aria-label={isAr ? 'تصفية المنطقة' : 'Filter zone'}
                    className="w-full appearance-none ps-2.5 pe-8 py-1.5 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    <option value="ALL">{isAr ? 'كل المناطق' : 'All Zones'}</option>
                    {state.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.code}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                </div>

                <div className="relative">
                  <select
                    value={violationFilter}
                    onChange={(e) =>
                      setViolationFilter(e.target.value as 'ALL' | InspectionCase['violationType'])
                    }
                    aria-label={isAr ? 'نوع المخالفة' : 'Filter violation type'}
                    className="w-full appearance-none ps-2.5 pe-8 py-1.5 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    <option value="ALL">{isAr ? 'كل التنبيهات' : 'All Alerts'}</option>
                    <option value="Non-payment">{isAr ? 'عدم سداد' : 'Non-payment'}</option>
                    <option value="Overstay">{isAr ? 'تجاوز الوقت' : 'Overstay'}</option>
                    <option value="POD misuse">{isAr ? 'موقف أصحاب الهمم' : 'POD misuse'}</option>
                    <option value="EV non-charging">{isAr ? 'موقف شحن كهربائي' : 'EV non-charging'}</option>
                    <option value="Restricted zone">{isAr ? 'منطقة محظورة' : 'Restricted zone'}</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                </div>

                <div className="relative">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'grace')}
                    aria-label={isAr ? 'ترتيب الحالات' : 'Sort alerts'}
                    className="w-full appearance-none ps-2.5 pe-8 py-1.5 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  >
                    <option value="newest">{isAr ? 'الأحدث' : 'Newest'}</option>
                    <option value="grace">{isAr ? 'أولوية المهلة' : 'Urgent Grace'}</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            <div className="p-2.5 space-y-2 max-h-[calc(100vh-290px)] min-h-[360px] overflow-y-auto">
              {filteredCases.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t.inspEmptyQueue}
                </div>
              ) : (
                filteredCases.map((item) => {
                  const active = selectedCase?.id === item.id;
                  const violationAlert = isViolationAlert(item);
                  const cardThumbUrl =
                    item.initialObservation?.imageUrl || item.repeatObservation?.imageUrl || '';

                  const cardBtn = (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setMobileShowDetail(true);
                      }}
                      className={`w-full text-start p-3 rounded-2xl border transition-all cursor-pointer ${
                        violationAlert
                          ? active
                            ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/25 ring-1 ring-rose-500/30 shadow-2xs'
                            : 'border-rose-200/90 dark:border-rose-900/60 bg-white dark:bg-[#111827] hover:border-rose-400 hover:bg-rose-50/30 dark:hover:bg-slate-900'
                          : active
                            ? 'border-[#0054A6] bg-sky-50/75 dark:bg-sky-950/35 ring-1 ring-[#0054A6]/25 shadow-2xs'
                            : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-sky-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300 font-mono text-[10.5px] font-extrabold tabular-nums">
                            {item.id}
                          </span>
                          {item.rmsMeta && (
                            <span className="px-1.5 py-0.2 rounded bg-sky-500/12 text-[#0054A6] dark:text-sky-300 font-mono text-[9.5px] font-bold shrink-0">
                              {item.rmsMeta.closedReason === 'departed' ? 'RMS · Free' : 'RMS 1.0'}
                            </span>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 font-bold text-[11px] ${
                            violationAlert
                              ? 'text-[#E11D48] dark:text-rose-400'
                              : item.stage === 'rejected'
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {violationAlert ? (
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 shrink-0 opacity-75" />
                          )}
                          <span>{stageLabels[item.stage]}</span>
                        </span>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <UaeLicensePlate plate={item.plate} size="sm" />
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono font-semibold tabular-nums">
                          {item.zoneId} · {item.spaceId}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold ${
                            violationAlert
                              ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {getExactViolationLabel(item, undefined, lang)}
                        </span>
                        <div className="flex items-center gap-2">
                          {item.stage !== 'rejected' && typeof item.fineAed === 'number' && item.fineAed > 0 && (
                            <span className="font-mono text-[10.5px] font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                              AED {item.fineAed}
                            </span>
                          )}
                          {item.graceRemainingSec > 0 && !['confirmed', 'rejected'].includes(item.stage) && (
                            <span className="font-mono text-[11px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                              {formatSec(item.graceRemainingSec)}
                            </span>
                          )}
                        </div>
                      </div>

                      {cardThumbUrl && (
                        <div className="mt-2 relative rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-slate-950 h-20">
                          <img
                            src={cardThumbUrl}
                            alt={`Evidence ${item.id}`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1 start-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[9px] font-bold">
                            {item.id} · {item.violationType}
                          </span>
                        </div>
                      )}
                    </button>
                  );

                  return <React.Fragment key={item.id}>{cardBtn}</React.Fragment>;
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Case Review Workbench — Surrounded by Red Gradient Border for Violations or Sky/Teal Gradient Border */}
        <div className={`xl:col-span-8 ${mobileShowDetail ? 'block' : 'hidden xl:block'}`}>
          {mobileShowDetail && (
            <button
              type="button"
              onClick={() => setMobileShowDetail(false)}
              className="xl:hidden mb-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-2xs cursor-pointer"
            >
              <ArrowLeft className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
              <span>
                {pickLang(lang, {
                  en: 'Back to Cases Queue',
                  ar: 'العودة لقائمة الحالات',
                  ur: 'کیس فہرست پر واپس',
                  ru: 'К списку дел',
                })}
              </span>
            </button>
          )}
          <div className="rounded-[24px] bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden transition-all">
            <div
              className={`h-[3.5px] w-full ${
                selectedIsViolation
                  ? 'bg-gradient-to-r from-red-600 via-[#E11D48] to-[#9F1239]'
                  : 'bg-gradient-to-r from-sky-400 via-[#0284C7] to-teal-400'
              }`}
            />
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedCase?.id || 'empty'}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                {workbenchInner}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Full-Resolution Violation & Report Photo Evidence Lightbox Modal (Portal-Rendered + Animated) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {lightboxPhoto && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setLightboxPhoto(null)}
                className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  onClick={(e) => e.stopPropagation()}
                  className={`w-full max-w-4xl p-[2px] rounded-[26px] ${
                    lightboxPhoto.isViolation
                      ? 'bg-gradient-to-br from-[#E11D48] via-[#F43F5E] to-amber-500'
                      : 'bg-gradient-to-br from-sky-400 via-teal-400 to-indigo-500'
                  } shadow-2xl`}
                >
                  <div className="bg-white dark:bg-[#0F172A] rounded-[24px] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UaeLicensePlate plate={lightboxPhoto.plate} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {lightboxPhoto.title}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {lightboxPhoto.sourceLabel} · {lightboxPhoto.timestamp.slice(0, 19).replace('T', ' ')} UTC
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(null)}
                        className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="relative bg-slate-950">
                      <ResilientImage
                        src={lightboxPhoto.imageUrl}
                        alt={lightboxPhoto.title}
                        className="w-full max-h-[65vh] object-contain mx-auto"
                      />
                    </div>

                    <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <p className="text-slate-600 dark:text-slate-300">{lightboxPhoto.note}</p>
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        ANPR {(lightboxPhoto.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Animated 3-Tab Dispatch Inspection Order Popup (Inspectors · Robots · Patrols) with 3D Icons */}
      {typeof document !== 'undefined' &&
        dispatchPickerOpen &&
        selectedCase &&
        (() => {
          const caseZone = state.zones.find((z) => z.id === selectedCase.zoneId);
          const caseAreaId = caseZone?.areaId;
          const caseAreaName = caseZone?.areaName || caseZone?.name || selectedCase.zoneId;

          // Strictly area-scoped roster: max 2 Inspectors (logged-in first), 1 Robot, 1 Patrol
          const allInspectors = state.fieldInspectors || [];
          const areaMatchedInspectors = allInspectors.filter(
            (ins) =>
              ins.isLoggedIn ||
              ins.zoneId === selectedCase.zoneId ||
              (caseAreaId && ins.areaId === caseAreaId)
          );
          const inspectorPool = areaMatchedInspectors.length > 0 ? areaMatchedInspectors : allInspectors;
          const areaInspectors = [...inspectorPool]
            .sort((a, b) => {
              const aLogged = a.isLoggedIn ? 1 : 0;
              const bLogged = b.isLoggedIn ? 1 : 0;
              if (aLogged !== bLogged) return bLogged - aLogged;
              const aZone = a.zoneId === selectedCase.zoneId ? 1 : 0;
              const bZone = b.zoneId === selectedCase.zoneId ? 1 : 0;
              if (aZone !== bZone) return bZone - aZone;
              const aAvail = a.status === 'available' ? 1 : 0;
              const bAvail = b.status === 'available' ? 1 : 0;
              return bAvail - aAvail;
            })
            .slice(0, 2);

          const areaRobots = [
            ...(state.robots.filter((r) => r.zoneId === selectedCase.zoneId) || []),
            ...(state.robots.filter((r) => r.zoneId !== selectedCase.zoneId) || []),
          ].slice(0, 1);

          const patrolCode = `PATROL-${caseZone?.code || selectedCase.zoneId}`;
          const areaPatrols = [
            {
              id: patrolCode,
              name: isAr ? `دورية المسح الذكي · ${caseZone?.code || selectedCase.zoneId}` : `Mobile ANPR Patrol · ${caseZone?.code || selectedCase.zoneId}`,
              areaLabel: caseAreaName,
              zoneId: selectedCase.zoneId,
              vehicle: 'SAAED Smart Patrol SUV · 360° ANPR',
              status: 'available' as const,
            },
          ];

          const render3DIcon = (kind: 'inspectors' | 'robots' | 'patrols', size = 36) => {
            if (kind === 'inspectors') {
              return (
                <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className="drop-shadow-md shrink-0">
                  <defs>
                    <linearGradient id="insShieldGrad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#38BDF8" />
                      <stop offset="0.5" stopColor="#0054A6" />
                      <stop offset="1" stopColor="#0F2942" />
                    </linearGradient>
                    <linearGradient id="insGloss" x1="12" y1="6" x2="36" y2="28" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#FFFFFF" stopOpacity="0.55" />
                      <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M24 4L40 10V23C40 33.2 33.1 41.3 24 44C14.9 41.3 8 33.2 8 23V10L24 4Z" fill="url(#insShieldGrad)" stroke="#BAE6FD" strokeWidth="1.5" />
                  <path d="M24 6.5L37.5 11.5V22.5C37.5 26 36.2 29.5 34 32.5C30 22 18 18 10.5 21V11.5L24 6.5Z" fill="url(#insGloss)" />
                  <circle cx="24" cy="18.5" r="5" fill="#FFFFFF" />
                  <path d="M15.5 31.5C15.5 27.6 19.3 25 24 25C28.7 25 32.5 27.6 32.5 31.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
                </svg>
              );
            }
            if (kind === 'robots') {
              return (
                <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className="drop-shadow-md shrink-0">
                  <defs>
                    <linearGradient id="robBodyGrad" x1="8" y1="8" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#34D399" />
                      <stop offset="0.55" stopColor="#059669" />
                      <stop offset="1" stopColor="#064E3B" />
                    </linearGradient>
                    <linearGradient id="robVisorGrad" x1="14" y1="18" x2="34" y2="28" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#0F172A" />
                      <stop offset="1" stopColor="#1E293B" />
                    </linearGradient>
                  </defs>
                  <rect x="22" y="5" width="4" height="6" rx="2" fill="#6EE7B7" />
                  <circle cx="24" cy="5" r="3" fill="#A7F3D0" />
                  <rect x="9" y="11" width="30" height="24" rx="9" fill="url(#robBodyGrad)" stroke="#A7F3D0" strokeWidth="1.5" />
                  <rect x="14" y="17" width="20" height="10" rx="5" fill="url(#robVisorGrad)" />
                  <circle cx="20" cy="22" r="2.6" fill="#38BDF8" />
                  <circle cx="28" cy="22" r="2.6" fill="#38BDF8" />
                  <rect x="14" y="37" width="7" height="5" rx="2.5" fill="#0F172A" />
                  <rect x="27" y="37" width="7" height="5" rx="2.5" fill="#0F172A" />
                </svg>
              );
            }
            return (
              <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className="drop-shadow-md shrink-0">
                <defs>
                  <linearGradient id="patCarGrad" x1="6" y1="12" x2="42" y2="40" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FBBF24" />
                    <stop offset="0.55" stopColor="#D97706" />
                    <stop offset="1" stopColor="#92400E" />
                  </linearGradient>
                </defs>
                <rect x="18" y="8" width="12" height="5" rx="2.5" fill="#EF4444" stroke="#FEF08A" strokeWidth="1.2" />
                <path d="M12 22L16 14H32L36 22H12Z" fill="#0F172A" stroke="#FDE68A" strokeWidth="1.2" />
                <rect x="7" y="21" width="34" height="13" rx="5" fill="url(#patCarGrad)" stroke="#FEF3C7" strokeWidth="1.4" />
                <circle cx="15" cy="34" r="4.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1.5" />
                <circle cx="33" cy="34" r="4.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1.5" />
                <rect x="19" y="25" width="10" height="4" rx="1.5" fill="#FFFFFF" fillOpacity="0.9" />
              </svg>
            );
          };

          const tabDefs: Array<{
            id: 'inspectors' | 'robots' | 'patrols';
            label: string;
            count: number;
            maxCap: number;
          }> = [
            {
              id: 'inspectors',
              label: isAr ? 'المفتشون' : 'Inspectors',
              count: areaInspectors.length,
              maxCap: 2,
            },
            {
              id: 'robots',
              label: isAr ? 'الروبوتات' : 'Robots',
              count: areaRobots.length,
              maxCap: 1,
            },
            {
              id: 'patrols',
              label: isAr ? 'الدوريات' : 'Patrols',
              count: areaPatrols.length,
              maxCap: 1,
            },
          ];

          return createPortal(
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[1200] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => !dispatchBusyId && setDispatchPickerOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
              >
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-white dark:from-slate-900 dark:to-[#0F172A]">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{isAr ? 'توجيه أمر تفتيش للحالة' : 'Dispatch Inspection Order'}</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300 font-mono text-[10.5px] font-extrabold">
                        {selectedCase.id}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {caseAreaName} · <span className="font-mono font-bold">{selectedCase.plate}</span> ·{' '}
                      <span className="font-mono">{selectedCase.spaceId}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(dispatchBusyId)}
                    onClick={() => setDispatchPickerOpen(false)}
                    className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Animated 3-Tab Switcher with 3D Icons */}
                <div className="px-4 pt-3.5 pb-2">
                  <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    {tabDefs.map((tb) => {
                      const active = dispatchTab === tb.id;
                      return (
                        <button
                          key={tb.id}
                          type="button"
                          onClick={() => setDispatchTab(tb.id)}
                          className={`relative py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                            active
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {active && (
                            <motion.div
                              layoutId="dispatchOrderActiveTab"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200/80 dark:border-slate-700"
                            />
                          )}
                          <div className="relative z-10">{render3DIcon(tb.id, 34)}</div>
                          <div className="relative z-10 flex items-center gap-1 text-[11px] font-extrabold">
                            <span>{tb.label}</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-700 text-[9.5px] font-mono">
                              {tb.count}/{tb.maxCap}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Animated Tab Content Body */}
                <div className="px-4 pb-5 pt-2 min-h-[210px]">
                  <AnimatePresence mode="wait">
                    {dispatchTab === 'inspectors' && (
                      <motion.div
                        key="tab-inspectors"
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 12 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                          <span className="font-bold">
                            {isAr
                              ? `مفتشو منطقة ${caseAreaName} (الحد الأقصى 2)`
                              : `Assigned Inspectors · ${caseAreaName} (Max 2)`}
                          </span>
                          <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                            {areaInspectors.filter((i) => i.isLoggedIn).length}{' '}
                            {isAr ? 'متصل الآن' : 'Logged In'}
                          </span>
                        </div>
                        {areaInspectors.map((ins) => {
                          const isBusyThis = dispatchBusyId === ins.id;
                          return (
                            <div
                              key={ins.id}
                              className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                                ins.isLoggedIn
                                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25'
                                  : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/70'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {render3DIcon('inspectors', 38)}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                      {isAr ? ins.nameAr || ins.name : ins.name}
                                    </span>
                                    {ins.isLoggedIn && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-extrabold">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                                        {isAr ? 'متصل الآن' : 'Logged In'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    {ins.id} · {ins.email}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={Boolean(dispatchBusyId)}
                                onClick={() => void handleDispatchSpecificInspector(ins.id)}
                                className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-110 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {isBusyThis ? '...' : isAr ? 'إرسال مهمة' : 'Assign Task'}
                              </button>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}

                    {dispatchTab === 'robots' && (
                      <motion.div
                        key="tab-robots"
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 12 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-2.5"
                      >
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
                          {isAr
                            ? `روبوت التفتيش المخصص لمنطقة ${caseAreaName} (1 روبوت)`
                            : `Assigned Autonomous Robot · ${caseAreaName} (1 Unit)`}
                        </div>
                        {areaRobots.map((r) => {
                          const isOnline = r.status !== 'offline';
                          const isBusyThis = dispatchBusyId === r.id;
                          return (
                            <div
                              key={r.id}
                              className="p-3.5 rounded-2xl border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {render3DIcon('robots', 40)}
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {r.name}
                                  </div>
                                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    {r.id} · {r.zoneId} · Battery {Math.round((r.battery1 + r.battery2) / 2)}%
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={!isOnline || Boolean(dispatchBusyId)}
                                onClick={() => void handleDispatchSpecificRobot(r.id)}
                                className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {isBusyThis ? '...' : isAr ? 'توجيه الروبوت' : 'Dispatch Robot'}
                              </button>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}

                    {dispatchTab === 'patrols' && (
                      <motion.div
                        key="tab-patrols"
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 12 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-2.5"
                      >
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
                          {isAr
                            ? `دورية المسح الذكي المخصصة لمنطقة ${caseAreaName} (1 دورية)`
                            : `Assigned Mobile ANPR Patrol · ${caseAreaName} (1 Unit)`}
                        </div>
                        {areaPatrols.map((pt) => {
                          const isBusyThis = dispatchBusyId === pt.id;
                          return (
                            <div
                              key={pt.id}
                              className="p-3.5 rounded-2xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {render3DIcon('patrols', 40)}
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {pt.name}
                                  </div>
                                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    {pt.id} · {pt.vehicle}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={Boolean(dispatchBusyId)}
                                onClick={() => void handleDispatchSpecificPatrol(pt.id)}
                                className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {isBusyThis ? '...' : isAr ? 'توجيه الدورية' : 'Dispatch Patrol'}
                              </button>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            </motion.div>,
            document.body
          );
        })()}
    </div>
  );
}
