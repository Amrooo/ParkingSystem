import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Radar,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import type { OpsIncident, ParkingHubState } from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

export type AdminTaskActionType = NonNullable<OpsIncident['taskActionType']>;
export type RobotTaskActionType = 'reinspect' | 'patrol' | 'return_dock';
export type PatrolTaskActionType = 'patrol_sweep' | 'verify_vehicle' | 'obstruction_clear';

export interface SelectedMapAsset {
  kind: 'inspector' | 'robot' | 'patrol';
  id: string;
  name: string;
  zoneId?: string;
  spaceId?: string;
}

interface TaskTemplateDef {
  key: AdminTaskActionType;
  incidentType: OpsIncident['type'];
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  processEn: string[];
  processAr: string[];
  defaultSeverity: 'low' | 'medium' | 'high';
  needsPlate?: boolean;
}

export const ADMIN_TASK_TEMPLATES: TaskTemplateDef[] = [
  {
    key: 'verify_vehicle',
    incidentType: 'unpaid_cluster',
    titleEn: 'Verify Vehicle & Plate Compliance',
    titleAr: 'فحص مركبة والتحقق من الالتزام',
    descEn: 'Inspect parked vehicle, capture stamped photo, and verify payment or grace status.',
    descAr: 'فحص المركبة المتوقفة والتقاط صورة مختومة والتحقق من الدفع أو المهلة.',
    processEn: ['Navigate to assigned bay', 'Capture stamped vehicle & plate photo', 'Run compliance check (Paid / Auto-Grace / Violation)'],
    processAr: ['التوجه للموقف المحدد', 'التقاط صورة مختومة للمركبة واللوحة', 'إجراء الاستعلام (مدفوع / مهلة تلقائية / مخالفة)'],
    defaultSeverity: 'high',
    needsPlate: true,
  },
  {
    key: 'check_empty',
    incidentType: 'unpaid_cluster',
    titleEn: 'Confirm Slot Vacated / Empty',
    titleAr: 'تأكيد خلو الموقف ومغادرة المركبة',
    descEn: 'Re-check a violated or occupied bay and release it to Free once vehicle has departed.',
    descAr: 'إعادة فحص موقف مخالف أو مشغول وتحريره إلى شاغر بمجرد مغادرة المركبة.',
    processEn: ['Inspect assigned bay on site', 'Verify whether vehicle departed', 'Confirm Empty to immediately release bay to Free'],
    processAr: ['فحص الموقف في الموقع', 'التأكد من مغادرة المركبة', 'تأكيد الخلو لتحرير الموقف فوراً إلى شاغر'],
    defaultSeverity: 'medium',
  },
  {
    key: 'pod_audit',
    incidentType: 'pod_misuse',
    titleEn: 'POD / Permit Physical Audit',
    titleAr: 'التدقيق الميداني لتصريح أصحاب الهمم / المقيم',
    descEn: 'Check physical dashboard permit card and confirm eligibility for accessible or permit bay.',
    descAr: 'التحقق من بطاقة التصريح على لوحة القيادة والتأكد من أهلية الموقف.',
    processEn: ['Inspect dashboard permit card', 'Capture proof photo of bay & vehicle', 'Verify compliant or issue immediate rule violation'],
    processAr: ['فحص بطاقة التصريح بالمركبة', 'التقاط صورة إثبات للمركبة والموقف', 'اعتماد الالتزام أو إصدار مخالفة فورية'],
    defaultSeverity: 'high',
    needsPlate: true,
  },
  {
    key: 'obstruction_clear',
    incidentType: 'obstruction',
    titleEn: 'Obstruction / Restricted Bay Check',
    titleAr: 'فحص إعاقة مرورية أو وقوف ممنوع',
    descEn: 'Investigate double parking, fire-hydrant, or restricted zone violation immediately.',
    descAr: 'التحقق الفوري من الوقوف المزدوج أو المنطقة المحظورة أو الإعاقة المرورية.',
    processEn: ['Locate obstructed or restricted bay', 'Capture stamped photo evidence', 'Issue zero-grace violation or confirm area cleared'],
    processAr: ['تحديد موقع الإعاقة أو المنطقة المحظورة', 'التقاط صورة إثبات مختومة', 'إصدار مخالفة فورية أو تأكيد إزالة الإعاقة'],
    defaultSeverity: 'high',
    needsPlate: true,
  },
  {
    key: 'site_patrol',
    incidentType: 'unpaid_cluster',
    titleEn: 'Zone Patrol & Full Slot Sweep',
    titleAr: 'جولة مسح ميداني شاملة للمنطقة',
    descEn: 'Perform a scheduled sweep across bays in the selected zone and log occupancy updates.',
    descAr: 'إجراء جولة مسح شاملة لمواقف المنطقة المحددة وتحديث حالات الإشغال.',
    processEn: ['Open target zone on Inspector Map/Grid', 'Scan bays & update Occupied / Empty status', 'Complete sweep report'],
    processAr: ['فتح المنطقة المستهدفة في خريطة/شبكة المفتش', 'مسح المواقف وتحديث حالة مشغول/فارغ', 'إغلاق تقرير الجولة'],
    defaultSeverity: 'medium',
  },
  {
    key: 'camera_sensor_check',
    incidentType: 'camera_fault',
    titleEn: 'Camera / Sensor / Signage Check',
    titleAr: 'فحص الكاميرات والمستشعرات واللوحات',
    descEn: 'Inspect on-site ANPR camera, bay sensor, or parking signage and submit a photo report.',
    descAr: 'فحص كاميرا ANPR أو مستشعر الموقف أو اللوحات الإرشادية وإرسال تقرير مصور.',
    processEn: ['Inspect target hardware or signage on site', 'Capture condition photo', 'Submit condition note & close task'],
    processAr: ['فحص الجهاز أو اللوحة في الموقع', 'التقاط صورة للحالة الراهنة', 'إرسال التقرير وإغلاق المهمة'],
    defaultSeverity: 'low',
  },
];

export const ROBOT_TASK_TEMPLATES: Array<{
  key: RobotTaskActionType;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  processEn: string[];
  processAr: string[];
}> = [
  {
    key: 'reinspect',
    titleEn: 'Autonomous Bay Re-Inspection & ANPR Scan',
    titleAr: 'إعادة فحص ذاتي للموقف ومسح اللوحة',
    descEn: 'Robot navigates autonomously to the target bay, scans plate, and updates occupancy/violation status.',
    descAr: 'يتجه الروبوت ذاتياً للموقف المستهدف ويمسح اللوحة ويحدّث حالة الإشغال والمخالفة.',
    processEn: ['Autonomous route to bay', 'LiDAR & ANPR plate capture', 'Sync live bay status to Hub'],
    processAr: ['توجيه ذاتي للموقف', 'مسح LiDAR وقراءة اللوحة', 'مزامنة حالة الموقف للمنظومة'],
  },
  {
    key: 'patrol',
    titleEn: 'Autonomous Zone Patrol Sweep',
    titleAr: 'جولة مسح ذاتية للمنطقة بالكامل',
    descEn: 'Robot performs a full autonomous sweep across all bays in the selected parking zone.',
    descAr: 'ينفذ الروبوت جولة مسح ذاتية شاملة لجميع مواقف المنطقة المحددة.',
    processEn: ['Depart dock & enter zone', 'Scan every bay sequentially', 'Report occupancy & violations'],
    processAr: ['مغادرة المحطة ودخول المنطقة', 'مسح جميع المواقف تباعاً', 'رفع تقرير الإشغال والمخالفات'],
  },
  {
    key: 'return_dock',
    titleEn: 'Return to Charging Dock',
    titleAr: 'العودة إلى محطة الشحن',
    descEn: 'Recall robot immediately to its charging dock station and set status to Docking.',
    descAr: 'استدعاء الروبوت فوراً للعودة إلى محطة الشحن وتحديث حالته.',
    processEn: ['Cancel current patrol path', 'Navigate to dock station', 'Engage inductive charger'],
    processAr: ['إلغاء المسار الحالي', 'التوجه لمحطة الشحن', 'بدء الشحن التلقائي'],
  },
];

export const PATROL_TASK_TEMPLATES: Array<{
  key: PatrolTaskActionType;
  incidentType: OpsIncident['type'];
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  processEn: string[];
  processAr: string[];
}> = [
  {
    key: 'patrol_sweep',
    incidentType: 'unpaid_cluster',
    titleEn: 'Mobile ANPR Drive-By Patrol Sweep',
    titleAr: 'جولة مسح ميداني عبر دورية ANPR',
    descEn: 'Mobile patrol vehicle performs high-speed roof ANPR scan across the target zone.',
    descAr: 'تنفذ مركبة الدورية مسحاً سريعاً بكاميرات ANPR عبر المنطقة المستهدفة.',
    processEn: ['Route patrol to zone', 'Run roof ANPR multi-bay sweep', 'Sync detections to Control Room'],
    processAr: ['توجيه الدورية للمنطقة', 'تشغيل مسح ANPR المتعدد', 'مزامنة الرصد لغرفة العمليات'],
  },
  {
    key: 'verify_vehicle',
    incidentType: 'unpaid_cluster',
    titleEn: 'Verify Vehicle & Capture Plate Evidence',
    titleAr: 'التحقق من المركبة والتقاط صورة اللوحة',
    descEn: 'Patrol vehicle drives to target bay to verify vehicle presence and capture high-res plate frame.',
    descAr: 'تتوجه الدورية للموقف المستهدف للتحقق من وجود المركبة والتقاط صورة واضحة للوحة.',
    processEn: ['Drive to target bay', 'Capture high-res ANPR frame', 'Confirm Paid / Grace / Violation'],
    processAr: ['التوجه للموقف المستهدف', 'التقاط إطار ANPR عالي الدقة', 'تأكيد الدفع أو المهلة أو المخالفة'],
  },
  {
    key: 'obstruction_clear',
    incidentType: 'obstruction',
    titleEn: 'Respond to Obstruction / Double-Parking',
    titleAr: 'الاستجابة لإعاقة مرورية / وقوف مزدوج',
    descEn: 'Immediate mobile patrol response to clear double parking or restricted-zone obstruction.',
    descAr: 'استجابة فورية من الدورية لإزالة الوقوف المزدوج أو الإعاقة في المنطقة المحظورة.',
    processEn: ['Urgent patrol dispatch', 'Document obstruction photo', 'Issue zero-grace violation or clear'],
    processAr: ['توجيه عاجل للدورية', 'توثيق الإعاقة بالصورة', 'إصدار مخالفة فورية أو إخلاء'],
  },
];

interface AdminTaskAssignModalProps {
  open: boolean;
  onClose: () => void;
  state: ParkingHubState;
  selectedAreaId?: string;
  initialAsset?: SelectedMapAsset | null;
  lang: Language;
  onAssigned?: (message: string) => void;
}

export function AdminTaskAssignModal({
  open,
  onClose,
  state,
  selectedAreaId,
  initialAsset = null,
  lang,
  onAssigned,
}: AdminTaskAssignModalProps) {
  const isAr = lang === 'ar';
  const [assetKind, setAssetKind] = useState<'inspector' | 'robot' | 'patrol'>('inspector');
  const [taskKey, setTaskKey] = useState<AdminTaskActionType>('verify_vehicle');
  const [robotTaskKey, setRobotTaskKey] = useState<RobotTaskActionType>('reinspect');
  const [patrolTaskKey, setPatrolTaskKey] = useState<PatrolTaskActionType>('patrol_sweep');
  const [inspectorId, setInspectorId] = useState<string>('');
  const [robotId, setRobotId] = useState<string>('');
  const [patrolId, setPatrolId] = useState<string>('PATROL-01');
  const [zoneId, setZoneId] = useState<string>('');
  const [spaceId, setSpaceId] = useState<string>('');
  const [plate, setPlate] = useState<string>('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high'>('high');
  const [instructions, setInstructions] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (initialAsset) {
      setAssetKind(initialAsset.kind);
      if (initialAsset.kind === 'inspector') setInspectorId(initialAsset.id);
      if (initialAsset.kind === 'robot') setRobotId(initialAsset.id);
      if (initialAsset.kind === 'patrol') setPatrolId(initialAsset.id);
      if (initialAsset.zoneId) setZoneId(initialAsset.zoneId);
      if (initialAsset.spaceId) setSpaceId(initialAsset.spaceId);
    }
  }, [open, initialAsset]);

  const selectedInspectorTemplate = useMemo(
    () => ADMIN_TASK_TEMPLATES.find((t) => t.key === taskKey) || ADMIN_TASK_TEMPLATES[0],
    [taskKey]
  );
  const selectedRobotTemplate = useMemo(
    () => ROBOT_TASK_TEMPLATES.find((t) => t.key === robotTaskKey) || ROBOT_TASK_TEMPLATES[0],
    [robotTaskKey]
  );
  const selectedPatrolTemplate = useMemo(
    () => PATROL_TASK_TEMPLATES.find((t) => t.key === patrolTaskKey) || PATROL_TASK_TEMPLATES[0],
    [patrolTaskKey]
  );

  const availableZones = useMemo(() => {
    if (selectedAreaId && selectedAreaId !== 'ALL') {
      const filtered = state.zones.filter((z) => z.areaId === selectedAreaId);
      if (filtered.length > 0) return filtered;
    }
    return state.zones;
  }, [state.zones, selectedAreaId]);

  const effectiveZoneId = zoneId || availableZones[0]?.id || state.zones[0]?.id || '';
  const spacesInZone = useMemo(
    () => state.spaces.filter((s) => s.zoneId === effectiveZoneId),
    [state.spaces, effectiveZoneId]
  );
  const inspectors = state.fieldInspectors || [];
  const robots = state.robots || [];
  const patrols = [
    { id: 'PATROL-01', name: 'ANPR Patrol SUV 01', nameAr: 'دورية ANPR 01' },
    { id: 'PATROL-02', name: 'ANPR Patrol SUV 02', nameAr: 'دورية ANPR 02' },
  ];
  const effectiveInspectorId = inspectorId || inspectors[0]?.id || '';
  const effectiveRobotId = robotId || robots[0]?.id || '';

  if (!open || typeof document === 'undefined') return null;

  const activeProcessSteps =
    assetKind === 'robot'
      ? isAr ? selectedRobotTemplate.processAr : selectedRobotTemplate.processEn
      : assetKind === 'patrol'
        ? isAr ? selectedPatrolTemplate.processAr : selectedPatrolTemplate.processEn
        : isAr ? selectedInspectorTemplate.processAr : selectedInspectorTemplate.processEn;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const targetSpace = spacesInZone.find((s) => s.code === spaceId || s.id === spaceId);
      const effectivePlate = (plate.trim() || targetSpace?.plate || '').toUpperCase();

      if (assetKind === 'robot') {
        if (!effectiveRobotId) throw new Error('No robot selected');
        const res = await authFetch('/api/hub/dispatch/robot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            robotId: effectiveRobotId,
            taskType: robotTaskKey,
            targetZoneId: effectiveZoneId,
            targetSpaceId: targetSpace?.id || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Unable to dispatch robot');
        const robName = robots.find((r) => r.id === effectiveRobotId)?.name || effectiveRobotId;
        onAssigned?.(
          pickLang(lang, {
            en: `Robot "${robName}" assigned: ${selectedRobotTemplate.titleEn}.`,
            ar: `تم توجيه الروبوت "${robName}": ${selectedRobotTemplate.titleAr}.`,
          })
        );
      } else if (assetKind === 'patrol') {
        const res = await authFetch('/api/hub/incidents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `${patrolId} · ${selectedPatrolTemplate.titleEn}`,
            titleAr: `${patrolId} · ${selectedPatrolTemplate.titleAr}`,
            type: selectedPatrolTemplate.incidentType,
            taskActionType:
              patrolTaskKey === 'patrol_sweep' ? 'site_patrol' : patrolTaskKey,
            taskChecklist: isAr ? selectedPatrolTemplate.processAr : selectedPatrolTemplate.processEn,
            severity,
            zoneId: effectiveZoneId,
            spaceId: targetSpace?.code || spaceId || undefined,
            plate: effectivePlate || undefined,
            description: instructions.trim() || selectedPatrolTemplate.descEn,
            descriptionAr: instructions.trim() || selectedPatrolTemplate.descAr,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Unable to dispatch patrol');
        onAssigned?.(
          pickLang(lang, {
            en: `Patrol ${patrolId} dispatched: ${selectedPatrolTemplate.titleEn}.`,
            ar: `تم توجيه الدورية ${patrolId}: ${selectedPatrolTemplate.titleAr}.`,
          })
        );
      } else {
        if (!effectiveInspectorId) throw new Error('Please select an inspector.');
        const res = await authFetch('/api/hub/incidents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: selectedInspectorTemplate.titleEn,
            titleAr: selectedInspectorTemplate.titleAr,
            type: selectedInspectorTemplate.incidentType,
            taskActionType: selectedInspectorTemplate.key,
            taskChecklist: isAr ? selectedInspectorTemplate.processAr : selectedInspectorTemplate.processEn,
            severity,
            zoneId: effectiveZoneId,
            spaceId: targetSpace?.code || spaceId || undefined,
            plate: effectivePlate || undefined,
            inspectorId: effectiveInspectorId,
            description: instructions.trim() || selectedInspectorTemplate.descEn,
            descriptionAr: instructions.trim() || selectedInspectorTemplate.descAr,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Unable to assign task');
        const insName =
          inspectors.find((i) => i.id === effectiveInspectorId)?.name || effectiveInspectorId;
        onAssigned?.(
          pickLang(lang, {
            en: `Task "${selectedInspectorTemplate.titleEn}" assigned to ${insName} (${data.incident?.id || ''}).`,
            ar: `تم إرسال مهمة "${selectedInspectorTemplate.titleAr}" إلى ${insName}.`,
          })
        );
      }

      setInstructions('');
      setPlate('');
      setSpaceId('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to assign task');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1400] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-2xl max-h-[90dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 bg-gradient-to-r from-[#0054A6] via-sky-600 to-teal-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {assetKind === 'robot' ? (
                <Bot className="w-5 h-5 text-white" />
              ) : assetKind === 'patrol' ? (
                <Car className="w-5 h-5 text-white" />
              ) : (
                <ClipboardCheck className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-100">
                {pickLang(lang, { en: 'ASSET-AWARE TASK DISPATCH', ar: 'توجيه المهام حسب نوع الوحدة' })}
              </div>
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                {assetKind === 'robot'
                  ? pickLang(lang, { en: 'Assign Autonomous Robot Mission', ar: 'إسناد مهمة لروبوت ذكي' })
                  : assetKind === 'patrol'
                    ? pickLang(lang, { en: 'Dispatch Mobile ANPR Patrol', ar: 'توجيه دورية ANPR المتنقلة' })
                    : pickLang(lang, { en: 'Assign Task to Field Inspector', ar: 'إسناد مهمة لمفتش ميداني' })}
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* Asset Type Switcher */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'inspector' as const, en: 'Field Inspector', ar: 'مفتش ميداني', icon: UserCheck },
                { id: 'robot' as const, en: 'Autonomous Robot', ar: 'روبوت ذكي', icon: Bot },
                { id: 'patrol' as const, en: 'ANPR Patrol', ar: 'دورية ANPR', icon: Car },
              ] as const
            ).map((a) => {
              const Icon = a.icon;
              const active = assetKind === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAssetKind(a.id)}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-[#0054A6] border-[#0054A6] text-white shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{isAr ? a.ar : a.en}</span>
                </button>
              );
            })}
          </div>

          {/* 1. Asset-Specific Task Templates */}
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {assetKind === 'robot'
                ? pickLang(lang, { en: '1. Select Robot Mission Type', ar: '1. اختر نوع مهمة الروبوت' })
                : assetKind === 'patrol'
                  ? pickLang(lang, { en: '1. Select Patrol Mission Type', ar: '1. اختر نوع مهمة الدورية' })
                  : pickLang(lang, { en: '1. Select Required Inspector Task', ar: '1. اختر نوع مهمة المفتش' })}
            </div>

            {assetKind === 'inspector' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ADMIN_TASK_TEMPLATES.map((tpl) => {
                  const active = tpl.key === taskKey;
                  const Icon =
                    tpl.key === 'verify_vehicle'
                      ? Car
                      : tpl.key === 'check_empty'
                        ? CheckCircle2
                        : tpl.key === 'pod_audit' || tpl.key === 'obstruction_clear'
                          ? ShieldAlert
                          : tpl.key === 'site_patrol'
                            ? Radar
                            : Camera;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => {
                        setTaskKey(tpl.key);
                        setSeverity(tpl.defaultSeverity);
                      }}
                      className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                        active
                          ? 'border-[#0054A6] bg-sky-50/90 dark:bg-sky-950/50 ring-2 ring-[#0054A6]/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#0054A6]' : 'text-slate-400'}`} />
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {isAr ? tpl.titleAr : tpl.titleEn}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug line-clamp-2">
                        {isAr ? tpl.descAr : tpl.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {assetKind === 'robot' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ROBOT_TASK_TEMPLATES.map((tpl) => {
                  const active = tpl.key === robotTaskKey;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => setRobotTaskKey(tpl.key)}
                      className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                        active
                          ? 'border-teal-600 bg-teal-50/90 dark:bg-teal-950/45 ring-2 ring-teal-500/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-teal-300'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {isAr ? tpl.titleAr : tpl.titleEn}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        {isAr ? tpl.descAr : tpl.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {assetKind === 'patrol' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {PATROL_TASK_TEMPLATES.map((tpl) => {
                  const active = tpl.key === patrolTaskKey;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => setPatrolTaskKey(tpl.key)}
                      className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                        active
                          ? 'border-[#0054A6] bg-sky-50/90 dark:bg-sky-950/50 ring-2 ring-[#0054A6]/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-sky-300'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {isAr ? tpl.titleAr : tpl.titleEn}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        {isAr ? tpl.descAr : tpl.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workflow Preview Strip */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#0054A6] dark:text-sky-400">
              {pickLang(lang, { en: 'Automated Process Workflow', ar: 'مسار تنفيذ المهمة' })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeProcessSteps.map((step, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <span className="w-4 h-4 rounded-full bg-[#0054A6] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </span>
              ))}
            </div>
          </div>

          {/* 2. Target Asset + Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {assetKind === 'robot'
                  ? pickLang(lang, { en: 'Select Autonomous Robot', ar: 'اختر الروبوت' })
                  : assetKind === 'patrol'
                    ? pickLang(lang, { en: 'Select Patrol Vehicle', ar: 'اختر الدورية' })
                    : pickLang(lang, { en: 'Assign to Inspector', ar: 'تعيين إلى المفتش' })}
              </label>
              {assetKind === 'robot' ? (
                <select
                  value={effectiveRobotId}
                  onChange={(e) => setRobotId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                >
                  {robots.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.status} · {r.battery1}%)
                    </option>
                  ))}
                </select>
              ) : assetKind === 'patrol' ? (
                <select
                  value={patrolId}
                  onChange={(e) => setPatrolId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                >
                  {patrols.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isAr ? p.nameAr : p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={effectiveInspectorId}
                  onChange={(e) => setInspectorId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                >
                  {inspectors.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {isAr ? ins.nameAr || ins.name : ins.name} ({ins.status})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {pickLang(lang, { en: 'Parking Zone', ar: 'منطقة المواقف' })}
              </label>
              <select
                value={effectiveZoneId}
                onChange={(e) => {
                  setZoneId(e.target.value);
                  setSpaceId('');
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
              >
                {availableZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} — {z.name}
                  </option>
                ))}
              </select>
            </div>

            {!(assetKind === 'robot' && robotTaskKey === 'return_dock') && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {pickLang(lang, { en: 'Target Slot / Bay (Optional)', ar: 'الموقف المستهدف (اختياري)' })}
                </label>
                <select
                  value={spaceId}
                  onChange={(e) => {
                    setSpaceId(e.target.value);
                    const found = spacesInZone.find((s) => s.code === e.target.value);
                    if (found?.plate) setPlate(found.plate);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                >
                  <option value="">
                    {pickLang(lang, { en: 'Entire Zone / Any Bay', ar: 'المنطقة بالكامل / أي موقف' })}
                  </option>
                  {spacesInZone.map((sp) => (
                    <option key={sp.id} value={sp.code}>
                      {sp.code} ({sp.status}{sp.plate ? ` · ${sp.plate}` : ''})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {assetKind !== 'robot' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {pickLang(lang, { en: 'Specific Instructions', ar: 'تعليمات إضافية' })}
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={pickLang(lang, { en: 'Optional field note...', ar: 'ملاحظة اختيارية...' })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                />
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
          >
            <UserCheck className="w-4 h-4" />
            <span>
              {submitting
                ? pickLang(lang, { en: 'Dispatching...', ar: 'جاري التوجيه...' })
                : assetKind === 'robot'
                  ? pickLang(lang, { en: 'Send Robot Mission', ar: 'إرسال مهمة للروبوت' })
                  : assetKind === 'patrol'
                    ? pickLang(lang, { en: 'Dispatch Patrol Now', ar: 'توجيه الدورية الآن' })
                    : pickLang(lang, { en: 'Assign Task Now', ar: 'إسناد المهمة الآن' })}
            </span>
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
