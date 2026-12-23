import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  Bot,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  Radar,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { OpsIncident, ParkingHubState } from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';
import { Icon3DInspectorFace, Icon3DTowingTruck } from './Rich3DIcons';

export type AdminTaskActionType = NonNullable<OpsIncident['taskActionType']>;
export type RobotTaskActionType = 'reinspect' | 'patrol' | 'return_dock';
export type PatrolTaskActionType = 'patrol_sweep' | 'verify_vehicle' | 'obstruction_clear';

export interface SelectedMapAsset {
  kind: 'inspector' | 'robot' | 'patrol' | 'towing';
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
    titleEn: 'Inspect Registered Asset',
    titleAr: 'فحص أصل موقف مسجل',
    descEn: 'Select a registered asset (sign, camera, sensor, kiosk, EV charger) to inspect and attach a photo report.',
    descAr: 'اختر أصلاً مسجلاً (لوحة، كاميرا، مستشعر، جهاز دفع، شاحن EV) لفحصه وإرفاق تقرير مصور.',
    processEn: ['Navigate to target asset location', 'Capture condition evidence photo', 'Set asset status (Operational / Damaged / Broken)'],
    processAr: ['التوجه لموقع الأصل المستهدف', 'التقاط صورة إثبات للحالة', 'تحديد حالة الأصل (سليم / متضرر / معطل)'],
    defaultSeverity: 'medium',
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
  initialTaskKey?: AdminTaskActionType;
  initialRegisteredAssetId?: string;
  lang: Language;
  onAssigned?: (message: string) => void;
}

export function AdminTaskAssignModal({
  open,
  onClose,
  state,
  selectedAreaId,
  initialAsset = null,
  initialTaskKey,
  initialRegisteredAssetId,
  lang,
  onAssigned,
}: AdminTaskAssignModalProps) {
  const isAr = lang === 'ar';
  const [assetKind, setAssetKind] = useState<'inspector' | 'robot' | 'patrol' | 'towing'>('inspector');
  const [taskKey, setTaskKey] = useState<AdminTaskActionType>('verify_vehicle');
  const [robotTaskKey, setRobotTaskKey] = useState<RobotTaskActionType>('reinspect');
  const [patrolTaskKey, setPatrolTaskKey] = useState<PatrolTaskActionType>('patrol_sweep');
  const [towingServiceKey, setTowingServiceKey] = useState<'towing' | 'battery' | 'tire' | 'fuel' | 'lockout'>('towing');
  const [towingTruckId, setTowingTruckId] = useState<string>('TOW-01');
  const [towingFleet] = useState([
    { id: 'TOW-01', name: 'TOW-01 · Flatbed Recovery 01', nameAr: 'TOW-01 · ونش مسطّح 01' },
    { id: 'TOW-02', name: 'TOW-02 · EV Low-Loader 02', nameAr: 'TOW-02 · ونش كهربائي 02' },
    { id: 'TOW-03', name: 'TOW-03 · Roadside Van 03', nameAr: 'TOW-03 · وحدة مساعدة 03' },
  ]);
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
  const [registeredAssets, setRegisteredAssets] = useState<
    Array<{ id: string; code: string; name: string; nameAr?: string; assetType: string; zoneId: string; bayCode?: string; condition: string; photoUrl?: string }>
  >([]);
  const [selectedRegisteredAssetId, setSelectedRegisteredAssetId] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    authFetch('/api/assets')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.assets)) {
          setRegisteredAssets(json.assets);
        }
      })
      .catch(() => {});
    if (initialTaskKey) {
      setTaskKey(initialTaskKey);
    }
    if (initialRegisteredAssetId) {
      setSelectedRegisteredAssetId(initialRegisteredAssetId);
    }
    if (initialAsset) {
      setAssetKind(initialAsset.kind);
      if (initialAsset.kind === 'inspector') setInspectorId(initialAsset.id);
      if (initialAsset.kind === 'robot') setRobotId(initialAsset.id);
      if (initialAsset.kind === 'patrol') setPatrolId(initialAsset.id);
      if (initialAsset.zoneId) setZoneId(initialAsset.zoneId);
      if (initialAsset.spaceId) setSpaceId(initialAsset.spaceId);
    }
  }, [open, initialAsset, initialTaskKey, initialRegisteredAssetId]);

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

      if (assetKind === 'towing') {
        const zObj = availableZones.find((z) => z.id === effectiveZoneId) || availableZones[0];
        const spaceObj = spacesInZone.find((s) => s.code === spaceId);
        const createRes = await authFetch('/api/hub/towing/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plate: plate.trim().toUpperCase() || spaceObj?.plate || 'OPS-TOW-TARGET',
            serviceKey: towingServiceKey,
            pickupLat: spaceObj?.lat ?? zObj?.lat ?? 24.4945,
            pickupLng: spaceObj?.lng ?? zObj?.lng ?? 54.3695,
            pickupAddress: spaceObj ? `${zObj?.code || effectiveZoneId} · ${spaceObj.code}` : zObj?.name || effectiveZoneId,
            notes: instructions.trim() || undefined,
          }),
        });
        const created = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !created?.request?.id) {
          throw new Error(created?.error || 'Failed to create towing task');
        }
        const assignRes = await authFetch(`/api/hub/towing/${encodeURIComponent(created.request.id)}/approve-dispatch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            truckId: towingTruckId,
            etaMin: 12,
            dispatchNote: instructions.trim() || undefined,
          }),
        });
        if (!assignRes.ok) throw new Error('Failed to assign towing vehicle');
        onAssigned?.(
          pickLang(lang, {
            en: `Towing vehicle ${towingTruckId} dispatched to ${spaceObj?.code || effectiveZoneId} (${created.request.id}).`,
            ar: `تم توجيه مركبة السحب ${towingTruckId} إلى ${spaceObj?.code || effectiveZoneId}.`,
          })
        );
        onClose();
        return;
      }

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
      className="fixed inset-0 z-[1400] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={() => !submitting && onClose()}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-xl max-h-[88dvh] rounded-[26px] bg-white dark:bg-slate-900 shadow-[0_24px_64px_-12px_rgba(11,34,57,0.5)] overflow-hidden flex flex-col"
      >
        {/* Sleek Gradient Header */}
        <div className="shrink-0 px-5 py-3.5 bg-gradient-to-r from-[#0B2239] via-[#0054A6] to-[#0284C7] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
              {pickLang(lang, { en: 'Dispatch Mission', ar: 'توجيه وإسناد مهمة' })}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Visual Body (No Walls of Text) */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* 1. Studio 3D Unit Type Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                id: 'inspector' as const,
                en: 'Inspectors',
                ar: 'المفتشون',
                count: inspectors.length,
                icon: (
                  <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 dark:border-slate-700 shadow-xs overflow-hidden flex items-center justify-center p-0.5">
                    <Icon3DInspectorFace className="w-full h-full" />
                  </div>
                ),
                ring: 'border-[#0054A6] bg-[#0054A6]/8 dark:bg-sky-950/40 ring-2 ring-[#0054A6]/20',
              },
              {
                id: 'robot' as const,
                en: 'Robots',
                ar: 'الروبوتات',
                count: robots.length,
                icon: (
                  <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 dark:border-slate-700 shadow-xs overflow-hidden flex items-center justify-center p-0.5">
                    <img src="/assets/icons/dispatch-robot-3d.png?v=2" alt="Robot" className="w-full h-full object-contain" />
                  </div>
                ),
                ring: 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20',
              },
              {
                id: 'patrol' as const,
                en: 'Patrols',
                ar: 'الدوريات',
                count: patrols.length,
                icon: (
                  <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 dark:border-slate-700 shadow-xs overflow-hidden flex items-center justify-center p-0.5">
                    <img src="/assets/icons/dispatch-patrol-3d.png?v=3" alt="ANPR Patrol" className="w-full h-full object-contain" />
                  </div>
                ),
                ring: 'border-violet-600 bg-violet-50/90 dark:bg-violet-950/40 ring-2 ring-violet-500/25',
              },
              {
                id: 'towing' as const,
                en: 'Towing',
                ar: 'السحب',
                count: towingFleet.length,
                icon: (
                  <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 dark:border-slate-700 shadow-xs overflow-hidden flex items-center justify-center p-0.5">
                    <Icon3DTowingTruck className="w-9 h-9" />
                  </div>
                ),
                ring: 'border-amber-500 bg-amber-50/90 dark:bg-amber-950/40 ring-2 ring-amber-500/20',
              },
            ].map((a) => {
              const active = assetKind === a.id;
              return (
                <motion.button
                  key={a.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setAssetKind(a.id)}
                  className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? a.ring
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300'
                  }`}
                >
                  {a.icon}
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">{isAr ? a.ar : a.en}</span>
                  <span className="text-[10px] font-mono font-bold text-slate-500">{a.count} {isAr ? 'متاح' : 'ready'}</span>
                </motion.button>
              );
            })}
          </div>

          {/* 2. Compact Visual Mission Chips */}
          {assetKind === 'inspector' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                    className={`p-2.5 rounded-xl border text-start flex items-center gap-2 transition-all cursor-pointer ${
                      active
                        ? 'border-[#0054A6] bg-[#0054A6] text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:border-sky-300'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-200' : 'text-[#0054A6] dark:text-sky-400'}`} />
                    <span className="text-[11px] font-extrabold leading-tight line-clamp-2">
                      {isAr ? tpl.titleAr : tpl.titleEn}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {assetKind !== 'towing' && registeredAssets.length > 0 && (() => {
            const lockedAsset = initialRegisteredAssetId
              ? registeredAssets.find((a) => a.id === initialRegisteredAssetId)
              : null;
            return (
              <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800 space-y-1.5">
                <label className="text-[11px] font-extrabold text-[#0054A6] dark:text-sky-300 flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>
                    {lockedAsset
                      ? pickLang(lang, { en: 'Target Parking Asset (Selected)', ar: 'الأصل المستهدف (محدد)' })
                      : pickLang(lang, { en: 'Parking Asset to Inspect (Optional)', ar: 'اختر أصل الموقف للفحص (اختياري)' })}
                  </span>
                </label>

                {lockedAsset ? (
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-[#0054A6]/35">
                    {lockedAsset.photoUrl ? (
                      <img src={lockedAsset.photoUrl} alt={lockedAsset.name} className="w-10 h-10 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-slate-800 flex items-center justify-center text-[#0054A6] shrink-0">
                        <Camera className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {isAr && lockedAsset.nameAr ? lockedAsset.nameAr : lockedAsset.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">
                        {lockedAsset.zoneId}{lockedAsset.bayCode ? ` · ${lockedAsset.bayCode}` : ''} · {lockedAsset.assetType.replace(/_/g, ' ')} · {lockedAsset.condition.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <select
                    value={selectedRegisteredAssetId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedRegisteredAssetId(nextId);
                      const ast = registeredAssets.find((a) => a.id === nextId);
                      if (ast) {
                        setZoneId(ast.zoneId);
                        if (ast.bayCode) setSpaceId(ast.bayCode);
                        if (assetKind === 'inspector') setTaskKey('camera_sensor_check');
                        setInstructions(
                          `Inspect ${ast.name} (${ast.assetType.replace(/_/g, ' ')}) at ${ast.zoneId}${ast.bayCode ? ` / ${ast.bayCode}` : ''}. Capture evidence photo and confirm condition (Operational / Damaged / Broken).`
                        );
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6] cursor-pointer"
                  >
                    <option value="">
                      {pickLang(lang, { en: '— Select a registered asset (optional) —', ar: '— اختر أصلاً مسجلاً (اختياري) —' })}
                    </option>
                    {registeredAssets.map((ast) => (
                      <option key={ast.id} value={ast.id}>
                        {(isAr && ast.nameAr ? ast.nameAr : ast.name)} · {ast.zoneId}
                        {ast.bayCode ? ` / ${ast.bayCode}` : ''} ({ast.condition.replace(/_/g, ' ')})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            );
          })()}

          {assetKind === 'robot' && (
            <div className="grid grid-cols-3 gap-2">
              {ROBOT_TASK_TEMPLATES.map((tpl) => {
                const active = tpl.key === robotTaskKey;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => setRobotTaskKey(tpl.key)}
                    className={`p-3 rounded-xl border text-center text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isAr ? tpl.titleAr : tpl.titleEn}
                  </button>
                );
              })}
            </div>
          )}

          {assetKind === 'patrol' && (
            <div className="grid grid-cols-3 gap-2">
              {PATROL_TASK_TEMPLATES.map((tpl) => {
                const active = tpl.key === patrolTaskKey;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => setPatrolTaskKey(tpl.key)}
                    className={`p-3 rounded-xl border text-center text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isAr ? tpl.titleAr : tpl.titleEn}
                  </button>
                );
              })}
            </div>
          )}

          {assetKind === 'towing' && (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'towing' as const, en: 'Flatbed Tow', ar: 'سحب وونش' },
                  { key: 'battery' as const, en: 'Battery Jump', ar: 'شحن بطارية' },
                  { key: 'tire' as const, en: 'Tire / Roadside', ar: 'إطار / مساعدة' },
                ] as const
              ).map((tpl) => {
                const active = tpl.key === towingServiceKey;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => setTowingServiceKey(tpl.key)}
                    className={`p-3 rounded-xl border text-center text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isAr ? tpl.ar : tpl.en}
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. Unit, Location & Priority Controls */}
          <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {assetKind === 'robot' ? (
                <select
                  value={effectiveRobotId}
                  onChange={(e) => setRobotId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0054A6]"
                >
                  {robots.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.battery1}%
                    </option>
                  ))}
                </select>
              ) : assetKind === 'patrol' ? (
                <select
                  value={patrolId}
                  onChange={(e) => setPatrolId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0054A6]"
                >
                  {patrols.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isAr ? p.nameAr : p.name}
                    </option>
                  ))}
                </select>
              ) : assetKind === 'towing' ? (
                <select
                  value={towingTruckId}
                  onChange={(e) => setTowingTruckId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-amber-500"
                >
                  {towingFleet.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isAr ? t.nameAr : t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={effectiveInspectorId}
                  onChange={(e) => setInspectorId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0054A6]"
                >
                  {inspectors.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {isAr ? ins.nameAr || ins.name : ins.name} · {ins.status}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-[#0054A6] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={effectiveZoneId}
                  onChange={(e) => {
                    setZoneId(e.target.value);
                    setSpaceId('');
                  }}
                  className="w-full h-10 ps-8 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0054A6]"
                >
                  {availableZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.code} — {z.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {!(assetKind === 'robot' && robotTaskKey === 'return_dock') && (
                <select
                  value={spaceId}
                  onChange={(e) => {
                    setSpaceId(e.target.value);
                    const found = spacesInZone.find((s) => s.code === e.target.value);
                    if (found?.plate) setPlate(found.plate);
                  }}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-[#0054A6]"
                >
                  <option value="">{pickLang(lang, { en: 'Entire Zone', ar: 'المنطقة بالكامل' })}</option>
                  {spacesInZone.map((sp) => (
                    <option key={sp.id} value={sp.code}>
                      {sp.code} {sp.plate ? `· ${sp.plate}` : `(${sp.status})`}
                    </option>
                  ))}
                </select>
              )}

              {assetKind !== 'robot' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'low' as const, en: 'Low', ar: 'عادي', cls: 'bg-emerald-600 text-white' },
                      { id: 'medium' as const, en: 'Medium', ar: 'متوسط', cls: 'bg-amber-500 text-white' },
                      { id: 'high' as const, en: 'Urgent', ar: 'عاجل', cls: 'bg-rose-600 text-white' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSeverity(p.id)}
                      className={`h-10 rounded-xl text-[11px] font-extrabold cursor-pointer transition-all ${
                        severity === p.id
                          ? p.cls
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isAr ? p.ar : p.en}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {assetKind !== 'robot' && (
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={pickLang(lang, { en: 'Quick note (optional)...', ar: 'ملاحظة سريعة (اختياري)...' })}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#0054A6]"
              />
            )}
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Clean Action Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
          </button>
          <motion.button
            type="submit"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            disabled={submitting}
            className="h-10 px-5 rounded-full bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md shadow-[#0054A6]/30 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? pickLang(lang, { en: 'Dispatching...', ar: 'جاري الإرسال...' })
                : pickLang(lang, { en: 'Dispatch Now', ar: 'إرسال المهمة الآن' })}
            </span>
          </motion.button>
        </div>
      </motion.form>
    </div>,
    document.body
  );
}
