import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  User,
  Wrench,
  X,
} from 'lucide-react';
import type { OpsIncident, ParkingHubState } from '../types/parkingHub';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';
import { Icon3DInspectorFace } from './Rich3DIcons';

const TASK_STAGES = ['dispatched', 'accepted', 'en_route', 'arrived', 'closed'] as const;

export function TasksStatusDashboardView({
  state,
  lang,
  onRefresh,
}: {
  state: ParkingHubState;
  lang: Language;
  onRefresh?: () => void;
}) {
  const isRtl = isRtlLanguage(lang);
  const isAr = lang === 'ar';
  const [stageFilter, setStageFilter] = useState<'all' | 'dispatched' | 'in_progress' | 'closed'>('all');
  const [search, setSearch] = useState('');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; label: string } | null>(null);
  const [closeModalTask, setCloseModalTask] = useState<{
    task: OpsIncident;
    kind: 'close_empty' | 'close_camera' | 'close_patrol' | 'close_resolved';
  } | null>(null);
  const [closeOutcome, setCloseOutcome] = useState<'resolved' | 'no_violation' | 'escalated' | 'fine_issued'>('resolved');
  const [closeReason, setCloseReason] = useState('');

  const openCloseTaskModal = (
    task: OpsIncident,
    kind: 'close_empty' | 'close_camera' | 'close_patrol' | 'close_resolved'
  ) => {
    setCloseOutcome('resolved');
    setCloseReason(
      kind === 'close_empty'
        ? `Confirmed slot ${task.spaceId} is empty and released bay to Free.`
        : kind === 'close_camera'
          ? `Camera / sensor inspected and verified operational at ${task.zoneId} ${task.spaceId || ''}.`
          : kind === 'close_patrol'
            ? `Zone patrol sweep verified complete in ${task.zoneName || task.zoneId}.`
            : ''
    );
    setCloseModalTask({ task, kind });
  };

  const runTaskAction = async (
    task: OpsIncident,
    kind: 'advance_arrived' | 'close_empty' | 'close_camera' | 'close_patrol' | 'close_resolved',
    customNote?: string,
    customOutcome?: string
  ) => {
    setBusyTaskId(task.id);
    setActionToast(null);
    try {
      if (kind === 'advance_arrived') {
        const res = await authFetch(`/api/field/tasks/${encodeURIComponent(task.id)}/stage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stage: 'arrived' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed to update task stage');
        setActionToast({
          tone: 'ok',
          msg: pickLang(lang, { en: `${task.id} marked Arrived.`, ar: `تم تحديث ${task.id} إلى وصل للموقع.` }),
        });
      } else {
        const finalNote = (customNote || '').trim();
        if (!finalNote) {
          throw new Error(pickLang(lang, { en: 'Please enter a reason for closing this task.', ar: 'يرجى إدخال سبب إغلاق المهمة.' }));
        }
        if (kind === 'close_empty' && task.spaceId) {
          await authFetch('/api/field/record-scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              zoneId: task.zoneId,
              spaceId: task.spaceId,
              slotOccupancy: 'empty',
            }),
          }).catch(() => {});
        }
        const res = await authFetch(`/api/field/tasks/${encodeURIComponent(task.id)}/close`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            outcome: customOutcome || 'resolved',
            note: finalNote,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed to close task');
        setCloseModalTask(null);
        setCloseReason('');
        setActionToast({
          tone: 'ok',
          msg: pickLang(lang, { en: `${task.id} closed successfully.`, ar: `تم إغلاق المهمة ${task.id} بنجاح.` }),
        });
      }
      onRefresh?.();
    } catch (err) {
      setActionToast({
        tone: 'err',
        msg: err instanceof Error ? err.message : 'Action failed',
      });
    } finally {
      setBusyTaskId(null);
      window.setTimeout(() => setActionToast(null), 4000);
    }
  };

  const tasks: OpsIncident[] = useMemo(() => {
    const raw = Array.isArray(state.opsIncidents) ? state.opsIncidents : [];
    return [...raw].sort((a, b) => {
      const aTime = new Date(a.closedAt || a.createdAt || 0).getTime();
      const bTime = new Date(b.closedAt || b.createdAt || 0).getTime();
      return bTime - aTime;
    });
  }, [state.opsIncidents]);

  const counts = useMemo(() => {
    const dispatched = tasks.filter((t) => t.stage === 'dispatched' && t.status !== 'closed').length;
    const inProgress = tasks.filter(
      (t) => t.status !== 'closed' && ['accepted', 'en_route', 'arrived'].includes(t.stage || '')
    ).length;
    const closed = tasks.filter((t) => t.status === 'closed' || t.stage === 'closed').length;
    return { total: tasks.length, dispatched, inProgress, closed };
  }, [tasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const isClosed = t.status === 'closed' || t.stage === 'closed';
      if (stageFilter === 'dispatched' && (isClosed || t.stage !== 'dispatched')) return false;
      if (
        stageFilter === 'in_progress' &&
        (isClosed || !['accepted', 'en_route', 'arrived'].includes(t.stage || ''))
      )
        return false;
      if (stageFilter === 'closed' && !isClosed) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        (t.title || '').toLowerCase().includes(q) ||
        (t.plate || '').toLowerCase().includes(q) ||
        (t.zoneName || '').toLowerCase().includes(q) ||
        (t.spaceId || '').toLowerCase().includes(q) ||
        (t.assignedInspectorName || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, stageFilter, search]);

  const stageLabel = (stage: string) => {
    if (stage === 'dispatched') return pickLang(lang, { en: 'Dispatched', ar: 'مُوجّهة' });
    if (stage === 'accepted') return pickLang(lang, { en: 'Accepted', ar: 'مقبولة' });
    if (stage === 'en_route') return pickLang(lang, { en: 'En Route', ar: 'في الطريق' });
    if (stage === 'arrived') return pickLang(lang, { en: 'Arrived', ar: 'وصل للموقع' });
    return pickLang(lang, { en: 'Closed', ar: 'مغلقة' });
  };

  const formatTime = (iso?: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString(isAr ? 'ar-AE' : 'en-GB', {
        timeZone: 'Asia/Dubai',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F2942] to-[#0054A6] text-white flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-[#0F2942] dark:text-white truncate">
              {pickLang(lang, { en: 'Tasks Status', ar: 'حالة المهام الميدانية' })}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {pickLang(lang, {
                en: 'Assigned field tasks tracked separately from violation cases.',
                ar: 'متابعة المهام الميدانية المسندة بشكل مستقل عن ملفات المخالفات.',
              })}
            </p>
          </div>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{pickLang(lang, { en: 'Refresh', ar: 'تحديث' })}</span>
          </button>
        )}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: 'all' as const, label: pickLang(lang, { en: 'Total Tasks', ar: 'إجمالي المهام' }), val: counts.total, cls: 'text-[#0F2942] dark:text-white' },
          { key: 'dispatched' as const, label: pickLang(lang, { en: 'Dispatched', ar: 'مُوجّهة' }), val: counts.dispatched, cls: 'text-amber-600 dark:text-amber-400' },
          { key: 'in_progress' as const, label: pickLang(lang, { en: 'In Progress', ar: 'قيد التنفيذ' }), val: counts.inProgress, cls: 'text-[#0054A6] dark:text-sky-400' },
          { key: 'closed' as const, label: pickLang(lang, { en: 'Closed', ar: 'مغلقة' }), val: counts.closed, cls: 'text-emerald-600 dark:text-emerald-400' },
        ].map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => setStageFilter(k.key)}
            className={`text-start p-3.5 rounded-2xl border bg-white dark:bg-slate-900 transition-all cursor-pointer ${
              stageFilter === k.key
                ? 'border-[#0054A6] ring-2 ring-[#0054A6]/15 shadow-sm'
                : 'border-slate-200/80 dark:border-slate-800 hover:border-[#0054A6]/40'
            }`}
          >
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className={`text-2xl font-black font-mono tabular-nums mt-0.5 ${k.cls}`}>{k.val}</div>
          </button>
        ))}
      </div>

      {/* Filter & Search Bar */}
      {actionToast && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-extrabold flex items-center gap-2 ${
            actionToast.tone === 'err'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionToast.msg}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800">
        <div className="inline-flex items-center gap-1 flex-wrap">
          {([
            ['all', pickLang(lang, { en: 'All', ar: 'الكل' })],
            ['dispatched', pickLang(lang, { en: 'Dispatched', ar: 'مُوجّهة' })],
            ['in_progress', pickLang(lang, { en: 'In Progress', ar: 'قيد التنفيذ' })],
            ['closed', pickLang(lang, { en: 'Closed', ar: 'مغلقة' })],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStageFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                stageFilter === key
                  ? 'bg-[#0054A6] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pickLang(lang, { en: 'Search task ID, inspector, plate...', ar: 'بحث برقم المهمة أو المفتش أو اللوحة...' })}
            className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold outline-none focus:border-[#0054A6]"
          />
        </div>
      </div>

      {/* Tasks Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500">
          {pickLang(lang, { en: 'No field tasks match this filter.', ar: 'لا توجد مهام ميدانية مطابقة.' })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((task) => {
            const isClosed = task.status === 'closed' || task.stage === 'closed';
            const currentStage = isClosed ? 'closed' : task.stage || 'dispatched';
            const curIdx = TASK_STAGES.indexOf(currentStage as (typeof TASK_STAGES)[number]);
            const photos: string[] = [];
            if (task.closePhotoUrl) photos.push(task.closePhotoUrl);
            if (Array.isArray((task as any).closePhotoUrls)) {
              for (const u of (task as any).closePhotoUrls) {
                if (u && !photos.includes(u)) photos.push(u);
              }
            }
            const topBarCls = isClosed
              ? 'border-t-emerald-500'
              : currentStage === 'dispatched'
                ? 'border-t-amber-500'
                : currentStage === 'arrived'
                  ? 'border-t-teal-500'
                  : 'border-t-[#0054A6]';
            const badgeCls = isClosed
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
              : currentStage === 'dispatched'
                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                : currentStage === 'arrived'
                  ? 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800'
                  : 'bg-sky-50 text-[#0054A6] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
            return (
              <div
                key={task.id}
                className={`group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 border-t-4 ${topBarCls} shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all p-4 flex flex-col gap-3`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-0.5 shrink-0">
                      <Icon3DInspectorFace className="w-full h-full" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[10.5px] font-black text-[#0054A6] dark:text-sky-400">
                          {task.id}
                        </span>
                        {task.plate && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0F2942] text-white font-mono text-[9.5px] font-extrabold">
                            {task.plate}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                        {isAr ? task.titleAr || task.title : task.title}
                      </div>
                    </div>
                  </div>
                  <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold ${badgeCls}`}>
                    {stageLabel(currentStage)}
                  </span>
                </div>

                {/* Progress Track */}
                <div className="grid grid-cols-5 gap-1">
                  {TASK_STAGES.map((st, idx) => (
                    <div key={st} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          idx === curIdx && !isClosed
                            ? 'bg-[#0054A6] animate-pulse'
                            : idx <= curIdx
                              ? 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />
                      <div
                        className={`text-[8px] font-extrabold text-center truncate ${
                          idx === curIdx && !isClosed
                            ? 'text-[#0054A6] dark:text-sky-300'
                            : idx <= curIdx
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {stageLabel(st)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Meta Pill Row */}
                <div className="px-2.5 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1 font-bold truncate">
                    <User className="w-3.5 h-3.5 text-[#0054A6] shrink-0" />
                    <span className="truncate">
                      {(isAr ? task.assignedInspectorNameAr : task.assignedInspectorName) ||
                        task.assignedInspectorName ||
                        pickLang(lang, { en: 'Unassigned', ar: 'غير معين' })}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold truncate">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span className="truncate">
                      {task.zoneName || task.zoneId} · {task.spaceId}
                    </span>
                  </span>
                </div>

                {(task.outcome || task.closeNote) && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-[11px] space-y-0.5">
                    {task.outcome && (
                      <div className="font-extrabold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="capitalize">{String(task.outcome).replace(/_/g, ' ')}</span>
                      </div>
                    )}
                    {task.closeNote && (
                      <div className="text-slate-600 dark:text-slate-300">{task.closeNote}</div>
                    )}
                  </div>
                )}

                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {photos.slice(0, 3).map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            url,
                            label: `${task.id} · ${pickLang(lang, { en: 'Evidence Photo', ar: 'صورة إثبات' })} ${idx + 1}`,
                          })
                        }
                        className="group relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        title={pickLang(lang, { en: 'Click to view full image', ar: 'اضغط لعرض الصورة كاملة' })}
                      >
                        <img
                          src={url}
                          alt={`Task ${task.id} evidence ${idx + 1}`}
                          className="w-full h-16 object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Context-Aware Admin / Ops Action Buttons Based on Task Type */}
                {!isClosed && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {currentStage !== 'arrived' && (
                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => void runTaskAction(task, 'advance_arrived')}
                        className="h-8 px-2.5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-[#0054A6] dark:text-sky-300 text-[10.5px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {pickLang(lang, { en: 'Mark Arrived', ar: 'تأكيد الوصول' })}
                      </button>
                    )}
                    {task.taskActionType === 'check_empty' ? (
                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => openCloseTaskModal(task, 'close_empty')}
                        className="flex-1 h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: `Release Slot ${task.spaceId} Empty`, ar: `تحرير الموقف ${task.spaceId}` })}</span>
                      </button>
                    ) : task.taskActionType === 'camera_sensor_check' || task.type === 'camera_fault' ? (
                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => openCloseTaskModal(task, 'close_camera')}
                        className="flex-1 h-8 px-3 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Verify Camera & Close', ar: 'اعتماد فحص الكاميرا وإغلاق' })}</span>
                      </button>
                    ) : task.taskActionType === 'site_patrol' ? (
                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => openCloseTaskModal(task, 'close_patrol')}
                        className="flex-1 h-8 px-3 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Complete Patrol & Close', ar: 'إتمام الجولة وإغلاق' })}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => openCloseTaskModal(task, 'close_resolved')}
                        className="flex-1 h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Resolve & Close Task', ar: 'معالجة وإغلاق المهمة' })}</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatTime(task.closedAt || task.createdAt)}
                  </span>
                  {typeof task.lat === 'number' && typeof task.lng === 'number' && (
                    <a
                      href={`https://www.google.com/maps?q=${task.lat},${task.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-sans font-bold text-[#0054A6] dark:text-sky-400 hover:underline"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>{pickLang(lang, { en: 'Map', ar: 'خريطة' })}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Close Task Modal (Outcome + Required Closure Reason) */}
      {closeModalTask && (
        <div
          className="fixed inset-0 z-[1510] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCloseModalTask(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void runTaskAction(closeModalTask.task, closeModalTask.kind, closeReason, closeOutcome);
            }}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0F2942] to-emerald-700 text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[10.5px] text-emerald-200 font-bold">{closeModalTask.task.id}</div>
                <div className="text-sm font-extrabold truncate">
                  {pickLang(lang, { en: 'Close Field Task', ar: 'إغلاق المهمة الميدانية' })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCloseModalTask(null)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, { en: 'Closure Outcome', ar: 'نتيجة الإغلاق' })}
                </label>
                <select
                  value={closeOutcome}
                  onChange={(e) => setCloseOutcome(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  <option value="resolved">{pickLang(lang, { en: 'Resolved / Completed', ar: 'تمت المعالجة والإنجاز' })}</option>
                  <option value="no_violation">{pickLang(lang, { en: 'No Issue / Compliant', ar: 'لا توجد مشكلة / ملتزم' })}</option>
                  <option value="escalated">{pickLang(lang, { en: 'Escalated', ar: 'تم التصعيد' })}</option>
                  <option value="fine_issued">{pickLang(lang, { en: 'Violation Issued', ar: 'تم إصدار مخالفة' })}</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, { en: 'Reason for Closing *', ar: 'سبب إغلاق المهمة *' })}
                </label>
                <textarea
                  rows={3}
                  required
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value)}
                  placeholder={pickLang(lang, {
                    en: 'Enter clear reason for closing this task...',
                    ar: 'أدخل سبب إغلاق المهمة بوضوح...',
                  })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCloseModalTask(null)}
                  className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
                >
                  {pickLang(lang, { en: 'Cancel', ar: 'إلغاء' })}
                </button>
                <button
                  type="submit"
                  disabled={busyTaskId === closeModalTask.task.id || !closeReason.trim()}
                  className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {pickLang(lang, { en: 'Confirm & Close', ar: 'تأكيد الإغلاق' })}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Full-Screen Evidence Image Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[1500] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full rounded-2xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-900/95 border-b border-white/10 flex items-center justify-between gap-2 text-white">
              <span className="text-xs font-extrabold font-mono truncate">{previewImage.label}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 bg-slate-950 flex items-center justify-center">
              <img
                src={previewImage.url}
                alt={previewImage.label}
                className="max-h-[80dvh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
