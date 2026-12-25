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
  FileCode2,
  History,
  Loader2,
  MapPin,
  Maximize2,
  MessageSquare,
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
import { getShortProcedureBadge } from '../data/abuDhabiViolations2017';
import { PatrolRobotSvgIcon, UaeLicensePlate } from './UaePlateAndDossier';
import { ADMIN_TASK_TEMPLATES, type AdminTaskActionType } from './AdminTaskAssignModal';
import { authFetch } from '../utils/authClient';
import { CaseHistoryAndChatPanel } from './CaseHistoryAndChatPanel';
import { VehiclesRegistryGrid } from './VehiclesRegistryGrid';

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
  onLocateSpace?: (zoneId: string, spaceId: string, caseId?: string) => void;
}


const STAGE_LABELS_EN: Record<InspectionCase['stage'], string> = {
  initial_capture: '0m Initial Capture',
  system_recheck_5m: '5m System Recheck',
  robot_reinspect_10m: '10m Robot Re-Inspect',
  awaiting_review: '',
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
  awaiting_review: '',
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

function isCaseInActiveGrace(item: InspectionCase): boolean {
  const isZeroGrace =
    item.violationType === 'Restricted zone' ||
    item.violationType === 'POD misuse' ||
    item.violationType === 'Double parking' ||
    item.violationType === 'EV non-charging';
  if (isZeroGrace) return false;
  return (
    ['initial_capture', 'system_recheck_5m'].includes(item.stage) &&
    (item.graceRemainingSec || 0) > 0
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
      <div className="h-full flex flex-col rounded-xl overflow-hidden bg-white dark:bg-slate-900">
        <div className="px-2.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{title}</span>
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
            {sourceLabel}
          </span>
        </div>

        {/* Real Capture Evidence Photo */}
        <div className="relative group bg-slate-950 overflow-hidden">
          <ResilientImage
            src={imageUrl}
            alt={title}
            className="w-full h-28 object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />

          {/* Top Left Privacy Pill */}
          <div className="absolute top-1.5 start-1.5 flex items-center gap-1">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-950/80 backdrop-blur-md border border-white/15 text-[9.5px] font-mono font-bold text-amber-300">
              <ShieldCheck className="w-2.5 h-2.5" />
              <span>{isAr ? 'الخصوصية مفعلة' : 'Privacy Blur Verified'}</span>
            </span>
          </div>

          {/* Top Right Fullscreen Lightbox */}
          <div className="absolute top-1.5 end-1.5 flex items-center gap-1">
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
              className="w-6 h-6 rounded-md bg-slate-950/75 hover:bg-[#0054A6] text-white border border-white/20 flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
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
            className="absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between text-[9.5px] font-mono text-white/95 cursor-pointer"
          >
            <span>{timestamp.slice(0, 19).replace('T', ' ')} UTC</span>
            <span className="text-sky-300 font-bold">
              {isAr ? 'انقر للتكبير ↗' : 'Click to inspect ↗'}
            </span>
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-between p-2 text-[11px] space-y-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 font-mono text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-1.5">
                <UaeLicensePlate plate={plate} size="sm" />
                {isViolation && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/12 border border-rose-500/30 text-[#E11D48] dark:text-rose-400 text-[9.5px] font-extrabold">
                    {isAr ? 'دليل مخالفة' : 'EVIDENCE'}
                  </span>
                )}
              </div>
              <span className="tabular-nums font-bold text-[10.5px]">
                ANPR: {(confidence * 100).toFixed(1)}%
              </span>
            </div>
            {vehicleModel && (
              <div className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                {vehicleModel}
              </div>
            )}
          </div>
          <p className="text-slate-500 dark:text-slate-400 leading-snug line-clamp-2 text-[10.5px]">{note}</p>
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
  const [detailTab, setDetailTab] = useState<'review' | 'chat' | 'telemetry'>('review');
  const [showVehiclesGridView, setShowVehiclesGridView] = useState(false);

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
    const graceWaiting = state.cases.filter((c) => isCaseInActiveGrace(c)).length;
    const resolved = state.cases.filter((c) => ['confirmed', 'rejected'].includes(c.stage)).length;
    return { total, violations, grace, graceWaiting, resolved };
  }, [state.cases]);

  const violationTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of state.cases) {
      counts[c.violationType] = (counts[c.violationType] || 0) + 1;
    }
    return counts;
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
    filteredCases.find((c) => c.id === selectedId) ||
    filteredCases[0] ||
    state.cases.find((c) => c.id === selectedId) ||
    state.cases[0];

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
      const res = await authFetch(`/api/hub/cases/${encodeURIComponent(selectedCase.id)}/return`, {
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
      const res = await authFetch(`/api/hub/cases/${encodeURIComponent(selectedCase.id)}/resubmit`, {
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
      const res = await authFetch('/api/hub/cases/approve-clear', {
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
  const [dispatchTaskType, setDispatchTaskType] = useState<AdminTaskActionType>('verify_vehicle');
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
      setAuditNotice(null);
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
      setDetailTab('review');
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
      const tpl =
        ADMIN_TASK_TEMPLATES.find((t) => t.key === dispatchTaskType) || ADMIN_TASK_TEMPLATES[0];
      const res = await authFetch(
        `/api/hub/cases/${encodeURIComponent(selectedCase.id)}/dispatch-inspector`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inspectorId,
            taskActionType: tpl.key,
            taskChecklist: isAr ? tpl.processAr : tpl.processEn,
            title: `${tpl.titleEn} · ${selectedCase.spaceId}`,
            titleAr: `${tpl.titleAr} · ${selectedCase.spaceId}`,
            note: notesInput.trim() || (isAr ? tpl.descAr : tpl.descEn),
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
      const res = await authFetch('/api/hub/ingest/rms-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRmsReplayNotice(data.error || `RMS replay failed (HTTP ${res.status})`);
        return;
      }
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
    } catch (err) {
      setRmsReplayNotice(err instanceof Error ? err.message : 'RMS replay request failed');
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
    <div className="flex-1 min-h-0 flex items-center justify-center p-12 text-center text-sm text-slate-500 dark:text-slate-400">
      {t.inspSelectPrompt}
    </div>
  ) : (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Fixed Case Header */}
      <div className="shrink-0 px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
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
              {(selectedCase.towingRequired ||
                ['POD misuse', 'Restricted zone', 'Double parking'].includes(selectedCase.violationType)) &&
                selectedCase.stage !== 'rejected' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{isAr ? 'فوري / قطر مركبة' : 'Immediate · Towing Eligible'}</span>
                  </span>
                )}
              {((selectedCase.initialObservation?.confidence ?? 1) < 0.9 || selectedCase.confidenceGateReview) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-400/40 text-indigo-800 dark:text-indigo-300 text-[10px] font-extrabold">
                  <ScanLine className="w-3 h-3" />
                  <span>
                    {isAr
                      ? `مراجعة ثقة ANPR (${Math.round((selectedCase.initialObservation?.confidence ?? 0) * 100)}%)`
                      : `Low ANPR Confidence (${Math.round((selectedCase.initialObservation?.confidence ?? 0) * 100)}%) · Manual Review`}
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
              onClick={() => onLocateSpace(selectedCase.zoneId, selectedCase.spaceId, selectedCase.id)}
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

          {selectedCase.stage !== 'awaiting_review' && (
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
          )}
        </div>
      </div>

      {/* Clean Workspace Sub-Navigation Tabs inside Case Detail */}
      <div className="shrink-0 px-4 py-2 bg-slate-50/90 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setDetailTab('review')}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              detailTab === 'review'
                ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#0054A6]" />
            <span>{isAr ? 'الأدلة والقرار' : 'Evidence & Audit'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDetailTab('chat')}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              detailTab === 'chat'
                ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-600" />
            <span>{isAr ? 'المحادثة وسجل الحالة' : 'Chat & Case Log'}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300">
              {(selectedCase.communications?.length || 0) + (selectedCase.lifecycleLog?.length || 0)}
            </span>
          </button>
          {selectedCase.rmsMeta && (
            <button
              type="button"
              onClick={() => setDetailTab('telemetry')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                detailTab === 'telemetry'
                  ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
              <span>{isAr ? 'بيانات RMS' : 'RMS Telemetry'}</span>
            </button>
          )}
        </div>

        {/* Compact inline 4-step stage pill strip */}
        <div className="hidden sm:flex items-center gap-1.5 text-[10.5px] font-bold">
          {[
            { label: isAr ? '1. رصد' : '1. Capture', active: graceStepIndex >= 0 },
            { label: isAr ? '2. مهلة' : '2. Grace', active: graceStepIndex >= 1 },
            { label: isAr ? '3. إعادة فحص' : '3. Re-Inspect', active: graceStepIndex >= 2 },
            { label: isAr ? '4. تدقيق' : '4. Audit', active: graceStepIndex >= 3 },
          ].map((st) => (
            <span
              key={st.label}
              className={`px-2 py-0.5 rounded-full border ${
                st.active
                  ? selectedIsViolation
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-[#0054A6] dark:text-sky-300'
                  : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              {st.label}
            </span>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4">
        {detailTab === 'chat' ? (
          <CaseHistoryAndChatPanel
            caseItem={selectedCase}
            lang={lang}
            currentRole="ops"
          />
        ) : detailTab === 'telemetry' && selectedCase.rmsMeta ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                <span className="font-sans font-extrabold text-sm text-slate-900 dark:text-white">
                  {isAr
                    ? 'بيانات بروتوكول الروبوت (RMS 1.0.0-draft.6)'
                    : 'RMS Contract Telemetry (1.0.0-draft.6)'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/12 text-[#0054A6] dark:text-sky-300 text-[10.5px] font-bold">
                  {selectedCase.rmsMeta.closedReason === 'departed'
                    ? 'Departure · occupancy=free'
                    : selectedCase.rmsMeta.rawViolationTypes?.length
                      ? `violation.submitted (${selectedCase.rmsMeta.rawViolationTypes.join(', ')})`
                      : 'nonpayment.submitted (occupied)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowRmsJson((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-sans font-bold text-[#0054A6] dark:text-sky-400 hover:border-[#0054A6] cursor-pointer"
              >
                {showRmsJson ? (isAr ? 'إخفاء JSON' : 'Hide JSON') : (isAr ? 'عرض JSON' : 'Show Raw JSON')}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-sans font-bold">Encounter / Client</div>
                <div className="truncate mt-0.5 font-bold">{selectedCase.rmsMeta.encounterId || '—'}</div>
                <div className="text-[10px] text-slate-400">{selectedCase.rmsMeta.integrationClientId || 'rms-ajman-01'}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-sans font-bold">RMS Operator Review</div>
                <div className="truncate mt-0.5 font-bold">{selectedCase.rmsMeta.operatorReview || 'unreviewed'}</div>
                <div className="text-[10px] text-slate-400">
                  {selectedCase.rmsMeta.territoryId || 'pilot'} (rev {selectedCase.rmsMeta.mapRevision ?? 1})
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-sans font-bold">Integrity / SHA-256</div>
                <div className="truncate mt-0.5 font-bold">
                  {selectedCase.initialObservation.sha256 ? selectedCase.initialObservation.sha256.slice(0, 16) + '…' : selectedCase.rmsMeta.provenance || 'live'}
                </div>
              </div>
            </div>
            {showRmsJson && (
              <pre
                dir="ltr"
                className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-[10.5px] overflow-x-auto max-h-72 leading-relaxed"
              >
                {JSON.stringify(
                  {
                    message_id: selectedCase.rmsMeta.messageId,
                    encounterId: selectedCase.rmsMeta.encounterId,
                    contractVersion: selectedCase.rmsMeta.contractVersion || '1.0.0-draft.6',
                    violationTypes: selectedCase.rmsMeta.rawViolationTypes || [],
                    spaceId: selectedCase.spaceId,
                    plate: selectedCase.plate,
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>
        ) : (
        <>
        {/* Compact Payment Summary + Advance Grace Bar */}
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
            {selectedCase.paymentCheckSummary}
          </div>
          {['initial_capture', 'system_recheck_5m', 'robot_reinspect_10m'].includes(
            selectedCase.stage
          ) && (
            <button
              onClick={() => onAdvanceGrace(selectedCase.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>{t.inspAdvanceGraceBtn}</span>
            </button>
          )}
        </div>

        {/* Real Capture Evidence Photo(s) — Never inject dummy stock photos */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-4xl items-stretch">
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
            <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-br from-slate-300/70 via-slate-200/80 to-slate-300/70 dark:from-slate-700 dark:via-slate-800 dark:to-slate-700">
              <div className="h-full min-h-[130px] rounded-xl flex flex-col items-center justify-center p-3 text-center bg-slate-50/90 dark:bg-slate-900/80">
                <CameraOff className="w-6 h-6 text-slate-400 mb-1.5" />
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {isAr ? 'لا توجد صورة مرفقة لهذه الحالة' : 'No Capture Photo Attached'}
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs line-clamp-2">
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
            <div className="p-[1.5px] rounded-[13.5px] bg-gradient-to-br from-emerald-400/60 via-slate-200/85 to-sky-400/55 dark:from-emerald-500/40 dark:via-slate-700 dark:to-sky-500/40">
              <div className="h-full min-h-[130px] rounded-xl flex flex-col items-center justify-center p-3 text-center bg-slate-50/90 dark:bg-slate-900/80">
                <PatrolRobotSvgIcon className="w-7 h-7 mb-1.5" />
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {t.inspNoRepeatTitle}
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs line-clamp-2">
                  {t.inspNoRepeatDesc} ({selectedCase.spaceId})
                </p>
                {!['confirmed', 'rejected'].includes(selectedCase.stage) && (
                  <button
                    type="button"
                    onClick={handleDispatchReinspect}
                    disabled={submitting}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg bg-gradient-to-r from-[#0054A6] to-teal-600 hover:brightness-110 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                  >
                    <UserCheck className="w-3 h-3" />
                    <Bot className="w-3 h-3" />
                    <span>
                      {isAr ? 'توجيه مفتش أو روبوت' : 'Dispatch Inspector / Robot'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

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
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                  <span>
                    {isAr
                      ? `الغرامة المرتبطة تلقائياً: ${getConfiguredFineForType(violationTypeInput)} درهم`
                      : `Auto-adjusted fine & bay rule: AED ${getConfiguredFineForType(violationTypeInput)}`}
                  </span>
                  {selectedCase.violationCode && (
                    <span className="font-mono font-bold text-[#0054A6] dark:text-sky-300">
                      {selectedCase.violationCode}
                    </span>
                  )}
                  {(selectedCase.towPolicy || selectedCase.addsParkingFees || selectedCase.requiresHolderRequest) && (
                    <span className="font-semibold text-rose-700 dark:text-rose-300">
                      · {getShortProcedureBadge(
                        {
                          towPolicy: selectedCase.towPolicy,
                          towDelayHours: selectedCase.towingDelayHours,
                          addsParkingFees: selectedCase.addsParkingFees,
                          requiresHolderRequest: selectedCase.requiresHolderRequest,
                        },
                        isAr
                      )}
                    </span>
                  )}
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
        </div>
        </>
        )}
      </div>

      {/* Fixed Bottom Decision & Function Buttons Bar (Always Locked at Bottom of Case Detail) */}
      <div className="shrink-0 z-20 px-4 py-2.5 border-t border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-[0_-6px_18px_rgba(15,23,42,0.06)] space-y-2">
        {auditNotice && (
          <div className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-[#0054A6] dark:text-sky-300 flex items-center justify-between gap-2">
            <span>{auditNotice}</span>
            <button
              type="button"
              onClick={() => setAuditNotice(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {(() => {
          const isGraceActiveLock = isCaseInActiveGrace(selectedCase);
          if (!isGraceActiveLock) return null;
          return (
            <div className="mb-2.5 px-3 py-2 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  en: `In grace period (${Math.ceil((selectedCase.graceRemainingSec || 0) / 60)}m remaining) — No admin or operations action required until the timer expires.`,
                  ar: `مهلة السماح لا تزال سارية (${Math.ceil((selectedCase.graceRemainingSec || 0) / 60)} د متبقية) — لا يلزم أي إجراء من الإدارة أو العمليات حتى انتهاء المهلة.`,
                })}
              </span>
            </div>
          );
        })()}
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
          {isCaseInActiveGrace(selectedCase)
            ? pickLang(lang, {
                en: 'Monitoring automatically — waiting for grace timer',
                ar: 'مراقبة تلقائية — بانتظار انتهاء المهلة',
              })
            : selectedCase.stage === 'disputed' && selectedCase.disputeReason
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
          ) : isCaseInActiveGrace(selectedCase) ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono tabular-nums">
                {pickLang(lang, {
                  en: `Grace Active · ${formatSec(selectedCase.graceRemainingSec || 0)} · No Action Needed`,
                  ar: `مهلة نشطة · ${formatSec(selectedCase.graceRemainingSec || 0)} · لا يلزم إجراء`,
                })}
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-600/20 transition-all whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t.inspRejectBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDecision('defer')}
                disabled={submitting || auditActionBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white shadow-sm shadow-amber-500/20 transition-all whitespace-nowrap cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>{t.inspDeferBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDecision('confirm')}
                disabled={submitting || auditActionBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#9F1239] hover:from-[#F43F5E] hover:to-[#E11D48] text-white shadow-sm shadow-rose-500/25 transition-all whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:from-[#E11D48] disabled:hover:to-[#9F1239]"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t.inspConfirmBtn}</span>
              </button>
            </>
          )}
        </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-full flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Fixed Top KPIs Row (Always Locked at Top) */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setShowVehiclesGridView(false);
            setStageFilter('all');
          }}
          className={`text-start p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer ${
            !showVehiclesGridView && stageFilter === 'all'
              ? 'bg-white dark:bg-[#111827] border-[#0054A6] ring-2 ring-[#0054A6]/15 shadow-xs'
              : 'bg-white/95 dark:bg-[#111827]/95 border-slate-200/90 dark:border-slate-800 hover:border-sky-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>{isAr ? 'إجمالي الحالات' : 'All Cases'}</span>
            <Ticket className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
          </div>
          <div className="mt-0.5 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
            {alertCounts.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowVehiclesGridView(false);
            setStageFilter('violations');
          }}
          className={`text-start p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer ${
            !showVehiclesGridView && stageFilter === 'violations'
              ? 'bg-white dark:bg-[#111827] border-[#E11D48] ring-2 ring-[#E11D48]/15 shadow-xs'
              : 'bg-white/95 dark:bg-[#111827]/95 border-rose-200/80 dark:border-rose-900/60 hover:border-rose-400'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-[#E11D48] dark:text-rose-400">
            <span>{isAr ? 'تنبيهات المخالفات' : 'Violation Alerts'}</span>
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="mt-0.5 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#E11D48] dark:text-rose-400">
            {alertCounts.violations}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowVehiclesGridView(false);
            setStageFilter('grace');
          }}
          className={`text-start p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer ${
            !showVehiclesGridView && stageFilter === 'grace'
              ? 'bg-white dark:bg-[#111827] border-amber-500 ring-2 ring-amber-500/15 shadow-xs'
              : 'bg-white/95 dark:bg-[#111827]/95 border-amber-200/80 dark:border-amber-900/50 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400">
            <span>{isAr ? 'فترة المهلة والمراقبة' : 'Grace & Monitoring'}</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-amber-600 dark:text-amber-400">
              {alertCounts.grace}
            </span>
            {alertCounts.graceWaiting > 0 && (
              <span className="text-[10px] font-bold text-amber-700/80 dark:text-amber-300/80">
                {pickLang(lang, {
                  en: `${alertCounts.graceWaiting} waiting`,
                  ar: `${alertCounts.graceWaiting} بانتظار المهلة`,
                })}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowVehiclesGridView(false);
            setStageFilter('resolved');
          }}
          className={`text-start p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer ${
            !showVehiclesGridView && stageFilter === 'resolved'
              ? 'bg-white dark:bg-[#111827] border-emerald-500 ring-2 ring-emerald-500/15 shadow-xs'
              : 'bg-white/95 dark:bg-[#111827]/95 border-emerald-200/80 dark:border-emerald-900/50 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <span>{isAr ? 'مكتمل ومغلق' : 'Resolved & Closed'}</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-0.5 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
            {alertCounts.resolved}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowVehiclesGridView((v) => !v)}
          className={`col-span-2 lg:col-span-1 text-start p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer ${
            showVehiclesGridView
              ? 'bg-white dark:bg-[#111827] border-[#0054A6] ring-2 ring-[#0054A6]/20 shadow-xs'
              : 'border-sky-200/90 dark:border-sky-900/70 bg-gradient-to-br from-sky-50/90 to-white dark:from-sky-950/40 dark:to-[#111827] hover:border-[#0054A6]'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-[#0054A6] dark:text-sky-400">
            <span>{isAr ? 'جدول المركبات الموحّد' : 'Vehicles Grid'}</span>
            <Search className="w-4 h-4" />
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
              {state.observedVehicles?.length || 0}
            </span>
            <span className="text-[10px] font-bold text-[#0054A6] dark:text-sky-300">
              {showVehiclesGridView
                ? isAr
                  ? '← العودة للحالات'
                  : '← Back to Cases'
                : isAr
                  ? 'عرض الجدول'
                  : 'Open Grid View'}
            </span>
          </div>
        </button>
      </div>

      {/* Inline Full-Width Paginated Unified Vehicles & Plate Recognition Grid (Scrolls Under Fixed KPIs) */}
      {showVehiclesGridView ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pe-0.5">
          <VehiclesRegistryGrid state={state} lang={lang} />
        </div>
      ) : (
        /* Main Locked Split Inspection & Cases Workbench — Fixed Left Cases Column + Fixed Right Header & Bottom Function Buttons */
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
          {/* Left Queue Column — Locked in Place, Only Inner Cases List Scrolls Vertically */}
          <div
            className={`lg:col-span-4 ${
              mobileShowDetail ? 'hidden lg:flex' : 'flex'
            } flex-col h-full min-h-0 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden`}
          >
          <div className="flex flex-col h-full min-h-0">
            <div className="shrink-0 p-3 border-b border-slate-200/80 dark:border-slate-800 space-y-2.5">
              {/* Row 1: Search + Count + Reset */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.inspSearchPlaceholder}
                    className="w-full ps-8 pe-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]/25 focus:border-[#0054A6]"
                  />
                </div>
                <span className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                  {filteredCases.length}
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetAlertFilters}
                    title={isAr ? 'إعادة ضبط الفلاتر' : 'Reset filters'}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Row 2: Clean 5-Tab Stage Switcher */}
              <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200/70 dark:border-slate-800">
                {(
                  [
                    ['all', t.inspFilterAll],
                    ['open', t.inspFilterOpen],
                    ['returned', isAr ? 'مُعاد' : 'Returned'],
                    ['disputed', isAr ? 'اعتراض' : 'Appeals'],
                    ['resolved', isAr ? 'مغلق' : 'Closed'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    title={label}
                    onClick={() => setStageFilter(k)}
                    className={`min-w-0 truncate py-1.5 px-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      stageFilter === k
                        ? k === 'returned' || k === 'disputed'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-[#0054A6] text-white shadow-xs'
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

              {/* Row 3: Unified Zone + Violation Type (with live counts) + Sort Dropdowns */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="relative">
                  <select
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    aria-label={isAr ? 'تصفية المنطقة' : 'Filter zone'}
                    className="w-full appearance-none ps-2.5 pe-7 py-2 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0054A6]/25 focus:border-[#0054A6]"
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

                <div className="relative">
                  <select
                    value={violationFilter}
                    onChange={(e) =>
                      setViolationFilter(e.target.value as 'ALL' | InspectionCase['violationType'])
                    }
                    aria-label={isAr ? 'نوع المخالفة' : 'Filter violation type'}
                    className="w-full appearance-none ps-2.5 pe-7 py-2 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0054A6]/25 focus:border-[#0054A6]"
                  >
                    <option value="ALL">
                      {isAr ? `كل الأنواع (${state.cases.length})` : `All Types (${state.cases.length})`}
                    </option>
                    <option value="Non-payment">
                      {isAr ? 'عدم سداد' : 'Non-payment'} ({violationTypeCounts['Non-payment'] || 0})
                    </option>
                    <option value="Overstay">
                      {isAr ? 'تجاوز الوقت' : 'Overstay'} ({violationTypeCounts['Overstay'] || 0})
                    </option>
                    <option value="POD misuse">
                      {isAr ? 'أصحاب الهمم' : 'POD misuse'} ({violationTypeCounts['POD misuse'] || 0})
                    </option>
                    <option value="EV non-charging">
                      {isAr ? 'شحن كهربائي' : 'EV non-charging'} ({violationTypeCounts['EV non-charging'] || 0})
                    </option>
                    <option value="Restricted zone">
                      {isAr ? 'منطقة محظورة' : 'Restricted zone'} ({violationTypeCounts['Restricted zone'] || 0})
                    </option>
                    <option value="Double parking">
                      {isAr ? 'وقوف مزدوج' : 'Double parking'} ({violationTypeCounts['Double parking'] || 0})
                    </option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
                </div>

                <div className="relative">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'grace')}
                    aria-label={isAr ? 'ترتيب الحالات' : 'Sort alerts'}
                    className="w-full appearance-none ps-2.5 pe-7 py-2 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0054A6]/25 focus:border-[#0054A6]"
                  >
                    <option value="newest">{isAr ? 'الأحدث' : 'Newest'}</option>
                    <option value="grace">{isAr ? 'أولوية المهلة' : 'Urgent Grace'}</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-2.5 space-y-2 overflow-y-auto overscroll-contain">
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
                        setDetailTab('review');
                        setMobileShowDetail(true);
                      }}
                      className={`w-full text-start p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2.5 ${
                        active
                          ? violationAlert
                            ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-500/25 shadow-2xs'
                            : 'border-[#0054A6] bg-sky-50/80 dark:bg-sky-950/35 ring-1 ring-[#0054A6]/25 shadow-2xs'
                          : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-900'
                      }`}
                    >
                      {/* Compact Side Evidence Thumbnail */}
                      {cardThumbUrl ? (
                        <div className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-slate-950 shrink-0">
                          <img
                            src={cardThumbUrl}
                            alt={`Evidence ${item.id}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-14 h-14 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-400 shrink-0">
                          <CameraOff className="w-4 h-4" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 font-mono text-[10px] font-extrabold tabular-nums truncate">
                            {item.id}
                          </span>
                          {(isCaseInActiveGrace(item) || item.stage !== 'awaiting_review') && (
                            <span
                              className={`inline-flex items-center gap-1 font-bold text-[10px] shrink-0 ${
                                violationAlert
                                  ? 'text-[#E11D48] dark:text-rose-400'
                                  : item.stage === 'rejected'
                                    ? 'text-slate-500 dark:text-slate-400'
                                    : item.stage === 'confirmed'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {isCaseInActiveGrace(item)
                                ? pickLang(lang, {
                                    en: `Grace · ${Math.ceil((item.graceRemainingSec || 0) / 60)}m`,
                                    ar: `مهلة · ${Math.ceil((item.graceRemainingSec || 0) / 60)} د`,
                                  })
                                : stageLabels[item.stage]}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {item.plate}
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono font-semibold shrink-0">
                            {item.zoneId} · {item.spaceId}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          <Clock className="w-3 h-3 text-[#0054A6] dark:text-sky-400 shrink-0" />
                          <span className="truncate">
                            {new Date(item.decisionAt || item.initialObservation.timestamp).toLocaleString(
                              lang === 'ar' ? 'ar-AE' : 'en-GB',
                              {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              }
                            )}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold truncate ${
                              violationAlert
                                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {getExactViolationLabel(item, undefined, lang)}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(item.communications?.length || 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400">
                                <MessageSquare className="w-3 h-3" />
                                {item.communications!.length}
                              </span>
                            )}
                            {isCaseInActiveGrace(item) ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                <Clock className="w-2.5 h-2.5" />
                                {pickLang(lang, { en: 'No action', ar: 'بانتظار المهلة' })}
                              </span>
                            ) : (
                              item.stage !== 'rejected' &&
                              typeof item.fineAed === 'number' &&
                              item.fineAed > 0 && (
                                <span className="font-mono text-[10px] font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                                  AED {item.fineAed}
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );

                  return <React.Fragment key={item.id}>{cardBtn}</React.Fragment>;
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Case Review Workbench — Fixed Top Header & Fixed Bottom Function Buttons, Inner Body Scrolls */}
        <div
          className={`lg:col-span-8 h-full min-h-0 flex flex-col overflow-hidden ${
            mobileShowDetail ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {mobileShowDetail && (
            <button
              type="button"
              onClick={() => setMobileShowDetail(false)}
              className="lg:hidden mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-2xs cursor-pointer shrink-0 self-start"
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
          <div className="flex-1 min-h-0 flex flex-col rounded-[24px] bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden transition-all">
            <div
              className={`shrink-0 h-[3.5px] w-full ${
                selectedIsViolation
                  ? 'bg-gradient-to-r from-red-600 via-[#E11D48] to-[#9F1239]'
                  : 'bg-gradient-to-r from-sky-400 via-[#0284C7] to-teal-400'
              }`}
            />
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedCase?.id || 'empty'}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {workbenchInner}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        </div>
      )}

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

          const render3DIcon = (kind: 'inspectors' | 'robots' | 'patrols' | 'drone', size = 44) => {
            const srcMap: Record<'inspectors' | 'robots' | 'patrols' | 'drone', { src: string; alt: string }> = {
              inspectors: {
                src: '/assets/icons/dispatch-inspector-3d.png?v=2',
                alt: isAr ? 'المفتش الميداني' : 'Field Inspector',
              },
              robots: {
                src: '/assets/icons/dispatch-robot-3d.png?v=2',
                alt: isAr ? 'روبوت التفتيش الذكي' : 'Autonomous Patrol Robot',
              },
              patrols: {
                src: '/assets/icons/dispatch-patrol-3d.png?v=3',
                alt: isAr ? 'دورية المسح الذكي' : 'Smart ANPR Patrol SUV',
              },
              drone: {
                src: '/assets/icons/dispatch-drone-3d.png?v=1',
                alt: isAr ? 'طائرة التفتيش الذكية (درون)' : 'Autonomous Inspection Drone',
              },
            };
            const item = srcMap[kind];
            return (
              <div
                style={{ width: size, height: size }}
                className={`rounded-2xl bg-white border border-slate-200/80 dark:border-slate-700/80 shadow-xs overflow-hidden flex items-center justify-center shrink-0 ${
                  kind === 'drone' ? 'grayscale opacity-75' : ''
                }`}
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  className="w-full h-full object-contain p-0.5 select-none pointer-events-none"
                  loading="eager"
                />
              </div>
            );
          };

          const tabDefs: Array<{
            id: 'inspectors' | 'robots' | 'patrols' | 'drone';
            label: string;
            count: number;
            maxCap: number;
            disabled?: boolean;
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
            {
              id: 'drone',
              label: isAr ? 'الدرون' : 'Drone',
              count: 0,
              maxCap: 1,
              disabled: true,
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
                className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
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

                {/* Animated 4-Tab Switcher with 3D Icons (Drone tab prepared as inactive) */}
                <div className="px-4 pt-3.5 pb-2">
                  <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    {tabDefs.map((tb) => {
                      const active = !tb.disabled && dispatchTab === tb.id;
                      return (
                        <button
                          key={tb.id}
                          type="button"
                          disabled={tb.disabled}
                          title={
                            tb.disabled
                              ? isAr
                                ? 'وحدة الدرون غير مفعّلة حالياً — جاهزة للتكامل المستقبلي'
                                : 'Autonomous Drone dispatch is currently inactive — ready for future activation'
                              : undefined
                          }
                          onClick={() => {
                            if (!tb.disabled && tb.id !== 'drone') {
                              setDispatchTab(tb.id);
                            }
                          }}
                          className={`relative py-2.5 px-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                            tb.disabled
                              ? 'opacity-55 cursor-not-allowed text-slate-400 dark:text-slate-500 select-none'
                              : active
                                ? 'cursor-pointer text-slate-900 dark:text-white'
                                : 'cursor-pointer text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {active && (
                            <motion.div
                              layoutId="dispatchOrderActiveTab"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200/80 dark:border-slate-700"
                            />
                          )}
                          <div className="relative z-10">{render3DIcon(tb.id, 46)}</div>
                          <div className="relative z-10 flex items-center gap-1 text-[10.5px] font-extrabold">
                            <span>{tb.label}</span>
                            {tb.disabled ? (
                              <span className="px-1.5 py-0.2 rounded-full bg-slate-200/90 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[8.5px] font-bold uppercase">
                                {isAr ? 'غير مفعل' : 'Inactive'}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-700 text-[9px] font-mono">
                                {tb.count}/{tb.maxCap}
                              </span>
                            )}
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
                        {(() => {
                          const activeTpl =
                            ADMIN_TASK_TEMPLATES.find((t) => t.key === dispatchTaskType) || ADMIN_TASK_TEMPLATES[0];
                          return (
                            <div className="p-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/70 space-y-1.5">
                              <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-[#0054A6] dark:text-sky-300">
                                {isAr ? 'اختر المهمة المطلوبة للمفتش' : 'Select Task to Assign to Inspector'}
                              </label>
                              <select
                                value={dispatchTaskType}
                                onChange={(e) => setDispatchTaskType(e.target.value as AdminTaskActionType)}
                                className="w-full h-9 px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                              >
                                {ADMIN_TASK_TEMPLATES.map((tpl) => (
                                  <option key={tpl.key} value={tpl.key}>
                                    {isAr ? tpl.titleAr : tpl.titleEn}
                                  </option>
                                ))}
                              </select>
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {(isAr ? activeTpl.processAr : activeTpl.processEn).map((st, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-sky-200/70 dark:border-sky-800/60 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    <span className="w-3.5 h-3.5 rounded-full bg-[#0054A6] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                                      {idx + 1}
                                    </span>
                                    <span>{st}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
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
