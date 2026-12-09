import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Send,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import type { FieldInspectorUnit, OpsIncident } from '../types/parkingHub';
import { authFetch } from '../utils/authClient';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';

interface OpsIncidentsPanelProps {
  incidents: OpsIncident[];
  inspectors: FieldInspectorUnit[];
  lang: Language;
  onRefreshState: () => Promise<void> | void;
}

export function OpsIncidentsPanel({
  incidents,
  inspectors,
  lang,
  onRefreshState,
}: OpsIncidentsPanelProps) {
  const isRtl = isRtlLanguage(lang);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const availableInspectors = useMemo(
    () => inspectors.filter((i) => i.status === 'available').length,
    [inspectors]
  );

  const filtered = useMemo(() => {
    return incidents.filter((inc) => {
      if (typeFilter !== 'all' && inc.type !== typeFilter) return false;
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      return true;
    });
  }, [incidents, typeFilter, statusFilter]);

  const handleDispatchNearest = async (incidentId: string) => {
    setBusyId(incidentId);
    setBanner(null);
    try {
      const res = await authFetch(`/api/hub/incidents/${encodeURIComponent(incidentId)}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      setBanner(
        pickLang(lang, {
          en: `Dispatched nearest inspector ${data.inspector?.name} (${data.distanceMeters}m away) to ${incidentId}.`,
          ar: `تم توجيه أقرب مفتش متاح ${data.inspector?.nameAr || data.inspector?.name} (${data.distanceMeters} م) إلى البلاغ ${incidentId}.`,
        })
      );
      await onRefreshState();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Unable to dispatch inspector');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseIncident = async (incidentId: string) => {
    setBusyId(incidentId);
    setBanner(null);
    try {
      const res = await authFetch(`/api/hub/incidents/${encodeURIComponent(incidentId)}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome: 'resolved', note: 'Closed from Operations Control Room' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Close failed');
      await onRefreshState();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Unable to close incident');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white">
              {pickLang(lang, { en: 'Operations Incidents & Field Dispatch', ar: 'بلاغات غرفة العمليات وتوجيه المفتشين' })}
            </h3>
            <div className="text-[11px] text-slate-500 flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-emerald-600" />
                {availableInspectors}/{inspectors.length}{' '}
                {pickLang(lang, { en: 'inspectors available', ar: 'مفتش متاح الآن' })}
              </span>
            </div>
          </div>
        </div>

        {/* Filters (UC-18) */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="all">{pickLang(lang, { en: 'All Types', ar: 'كل الأنواع' })}</option>
            <option value="pod_misuse">{pickLang(lang, { en: 'POD Misuse', ar: 'أصحاب الهمم' })}</option>
            <option value="obstruction">{pickLang(lang, { en: 'Obstruction', ar: 'إعاقة / موقفين' })}</option>
            <option value="unpaid_cluster">{pickLang(lang, { en: 'Unpaid Cluster', ar: 'عدم دفع' })}</option>
            <option value="camera_fault">{pickLang(lang, { en: 'Camera Fault', ar: 'صيانة كاميرا' })}</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="all">{pickLang(lang, { en: 'All Statuses', ar: 'كل الحالات' })}</option>
            <option value="open">{pickLang(lang, { en: 'Open', ar: 'مفتوح' })}</option>
            <option value="dispatched">{pickLang(lang, { en: 'Dispatched', ar: 'موجّه' })}</option>
            <option value="in_progress">{pickLang(lang, { en: 'In Progress', ar: 'قيد التنفيذ' })}</option>
            <option value="closed">{pickLang(lang, { en: 'Closed', ar: 'مغلق' })}</option>
          </select>
        </div>
      </div>

      {banner && (
        <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-sky-900 dark:text-sky-200">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((inc) => (
          <div
            key={inc.id}
            className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-[11px] font-extrabold text-[#0054A6]">{inc.id}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      inc.status === 'closed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : inc.status === 'open'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {inc.stage.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                  {isRtl ? inc.titleAr : inc.title}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>
                    {inc.zoneName} · {inc.spaceId}
                  </span>
                  {inc.plate && <span className="font-mono font-bold text-slate-700 dark:text-slate-300">· {inc.plate}</span>}
                </div>
              </div>
            </div>

            {inc.assignedInspectorName && (
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  {isRtl ? inc.assignedInspectorNameAr || inc.assignedInspectorName : inc.assignedInspectorName} (
                  {inc.assignedInspectorId})
                </span>
              </div>
            )}

            {inc.status === 'closed' && (inc.outcome || inc.closeNote || inc.closePhotoUrl) && (
              <div className="p-2 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900 text-[11px] space-y-1.5">
                <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {pickLang(lang, { en: 'Outcome:', ar: 'النتيجة:' })} {inc.outcome || 'resolved'}
                  </span>
                  {inc.linkedViolationId && (
                    <span className="font-mono text-rose-700 ms-auto">{inc.linkedViolationId}</span>
                  )}
                </div>
                {inc.closeNote && <div className="text-slate-700 dark:text-slate-300">{inc.closeNote}</div>}
                {inc.closePhotoUrl && (
                  <img
                    src={inc.closePhotoUrl}
                    alt="Field closure proof"
                    className="w-full h-24 object-cover rounded-lg border border-emerald-200"
                  />
                )}
              </div>
            )}

            {inc.status !== 'closed' && (
              <div className="flex items-center gap-2 pt-1">
                {!inc.assignedInspectorId && (
                  <button
                    type="button"
                    disabled={busyId === inc.id}
                    onClick={() => handleDispatchNearest(inc.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    <span>{pickLang(lang, { en: 'Dispatch Nearest Inspector', ar: 'توجيه أقرب مفتش' })}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === inc.id}
                  onClick={() => handleCloseIncident(inc.id)}
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{pickLang(lang, { en: 'Close', ar: 'إغلاق' })}</span>
                </button>
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-full py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>{pickLang(lang, { en: 'No incidents match the selected filters.', ar: 'لا توجد بلاغات مطابقة للفلتر.' })}</span>
          </div>
        )}
      </div>
    </div>
  );
}
