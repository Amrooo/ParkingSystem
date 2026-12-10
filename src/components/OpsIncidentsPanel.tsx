import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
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

function formatTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function OpsIncidentsPanel({
  incidents,
  inspectors,
  lang,
  onRefreshState,
}: OpsIncidentsPanelProps) {
  const isRtl = isRtlLanguage(lang);
  const activeCount = useMemo(
    () => incidents.filter((i) => i.status !== 'closed').length,
    [incidents]
  );
  const closedCount = incidents.length - activeCount;

  // Collapsible panel: starts collapsed when no active incidents so Inspection & Cases sits above the fold
  const [expanded, setExpanded] = useState<boolean>(activeCount > 0);
  const [expandedIncidentIds, setExpandedIncidentIds] = useState<Record<string, boolean>>({});
  const [selectedInspectorByIncident, setSelectedInspectorByIncident] = useState<Record<string, string>>({});
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const availableInspectors = useMemo(
    () => inspectors.filter((i) => i.status === 'available').length,
    [inspectors]
  );

  const onlineInspectors = useMemo(
    () => inspectors.filter((i) => i.isLoggedIn).length,
    [inspectors]
  );

  const filtered = useMemo(() => {
    return incidents.filter((inc) => {
      if (typeFilter !== 'all' && inc.type !== typeFilter) return false;
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      return true;
    });
  }, [incidents, typeFilter, statusFilter]);

  const toggleIncidentCard = (id: string) => {
    setExpandedIncidentIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDispatchInspector = async (incidentId: string) => {
    setBusyId(incidentId);
    setBanner(null);
    const preferredInspectorId = selectedInspectorByIncident[incidentId] || undefined;
    try {
      const res = await authFetch(`/api/hub/incidents/${encodeURIComponent(incidentId)}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preferredInspectorId ? { inspectorId: preferredInspectorId } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      setBanner(
        pickLang(lang, {
          en: `Dispatched ${data.inspector?.name} (${data.distanceMeters}m away) to ${incidentId}.`,
          ar: `تم توجيه المفتش ${data.inspector?.nameAr || data.inspector?.name} (${data.distanceMeters} م) إلى البلاغ ${incidentId}.`,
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
      setBanner(
        pickLang(lang, {
          en: `Incident ${incidentId} closed and synced.`,
          ar: `تم إغلاق البلاغ ${incidentId} ومزامنته.`,
        })
      );
      await onRefreshState();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Unable to close incident');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden transition-all">
      {/* Clickable Collapsible Header Bar */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-start hover:bg-slate-50/80 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white truncate">
                {pickLang(lang, {
                  en: 'Operations Incidents & Field Dispatch',
                  ar: 'بلاغات غرفة العمليات وتوجيه المفتشين',
                })}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold font-mono ${
                  activeCount > 0
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                }`}
              >
                {activeCount} {pickLang(lang, { en: 'Active', ar: 'نشط' })}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {closedCount} {pickLang(lang, { en: 'Closed', ar: 'مغلق' })}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2.5 mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-emerald-600" />
                {availableInspectors}/{inspectors.length}{' '}
                {pickLang(lang, { en: 'available', ar: 'متاح' })}
                {onlineInspectors > 0 && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    · {onlineInspectors} {pickLang(lang, { en: 'online', ar: 'متصل' })}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
          <span>
            {expanded
              ? pickLang(lang, { en: 'Collapse', ar: 'طيّ' })
              : pickLang(lang, { en: 'Expand', ar: 'توسيع' })}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Expandable Body */}
      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
          {/* Filters Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['all', pickLang(lang, { en: 'All', ar: 'الكل' })],
                  ['open', pickLang(lang, { en: 'Open', ar: 'مفتوح' })],
                  ['dispatched', pickLang(lang, { en: 'Dispatched', ar: 'موجّه' })],
                  ['in_progress', pickLang(lang, { en: 'In Progress', ar: 'قيد التنفيذ' })],
                  ['closed', pickLang(lang, { en: 'Closed', ar: 'مغلق' })],
                ] as const
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-[#0054A6] text-white shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="relative">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="appearance-none ps-3 pe-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">{pickLang(lang, { en: 'All Incident Types', ar: 'كل أنواع البلاغات' })}</option>
                <option value="pod_misuse">{pickLang(lang, { en: 'POD Misuse', ar: 'أصحاب الهمم' })}</option>
                <option value="obstruction">{pickLang(lang, { en: 'Obstruction', ar: 'إعاقة / موقفين' })}</option>
                <option value="unpaid_cluster">{pickLang(lang, { en: 'Unpaid / Case Dispatch', ar: 'توجيه فحص حالة' })}</option>
                <option value="camera_fault">{pickLang(lang, { en: 'Camera Fault', ar: 'صيانة كاميرا' })}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {banner && (
            <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-sky-900 dark:text-sky-200">
              {banner}
            </div>
          )}

          {/* Expandable Incident Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.map((inc) => {
              const cardOpen = Boolean(expandedIncidentIds[inc.id]);
              return (
                <div
                  key={inc.id}
                  className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden"
                >
                  {/* Card Summary Header (click to expand details) */}
                  <button
                    type="button"
                    onClick={() => toggleIncidentCard(inc.id)}
                    className="w-full p-3 text-start flex items-start justify-between gap-2 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400">
                          {inc.id}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            inc.status === 'closed'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : inc.status === 'open'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                          }`}
                        >
                          {inc.stage.replace('_', ' ')}
                        </span>
                        {inc.linkedViolationId && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-700 dark:text-rose-300 font-mono text-[10px] font-bold">
                            {inc.linkedViolationId}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {isRtl ? inc.titleAr : inc.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>
                          {inc.zoneName} · {inc.spaceId}
                        </span>
                        {inc.plate && (
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            · {inc.plate}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 mt-0.5 transition-transform duration-200 ${
                        cardOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Expanded Incident Details + Dispatch Controls */}
                  {cardOpen && (
                    <div className="px-3 pb-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2.5 text-xs">
                      {(inc.description || inc.descriptionAr) && (
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {isRtl ? inc.descriptionAr : inc.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {pickLang(lang, { en: 'Opened:', ar: 'الفتح:' })} {formatTimeShort(inc.createdAt)}
                        </span>
                        {inc.dispatchedAt && (
                          <span>
                            {pickLang(lang, { en: 'Dispatched:', ar: 'التوجيه:' })} {formatTimeShort(inc.dispatchedAt)}
                          </span>
                        )}
                        {inc.closedAt && (
                          <span>
                            {pickLang(lang, { en: 'Closed:', ar: 'الإغلاق:' })} {formatTimeShort(inc.closedAt)}
                          </span>
                        )}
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
                        <div className="p-2.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900 text-[11px] space-y-1.5">
                          <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {pickLang(lang, { en: 'Outcome:', ar: 'النتيجة:' })} {inc.outcome || 'resolved'}
                            </span>
                          </div>
                          {inc.closeNote && (
                            <div className="text-slate-700 dark:text-slate-300">{inc.closeNote}</div>
                          )}
                          {inc.closePhotoUrl && (
                            <img
                              src={inc.closePhotoUrl}
                              alt="Field closure proof"
                              className="w-full h-28 object-cover rounded-lg border border-emerald-200"
                            />
                          )}
                        </div>
                      )}

                      {inc.status !== 'closed' && (
                        <div className="space-y-2 pt-1">
                          {!inc.assignedInspectorId && (
                            <div className="flex items-center gap-2">
                              <select
                                value={selectedInspectorByIncident[inc.id] || ''}
                                onChange={(e) =>
                                  setSelectedInspectorByIncident((prev) => ({
                                    ...prev,
                                    [inc.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                              >
                                <option value="">
                                  {pickLang(lang, {
                                    en: 'Auto · Nearest Available Inspector',
                                    ar: 'تلقائي · أقرب مفتش متاح',
                                  })}
                                </option>
                                {inspectors.map((ins) => (
                                  <option key={ins.id} value={ins.id}>
                                    {ins.isLoggedIn ? '● ' : ''}
                                    {isRtl ? ins.nameAr || ins.name : ins.name} ({ins.status})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={busyId === inc.id}
                                onClick={() => handleDispatchInspector(inc.id)}
                                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                <Send className="w-3 h-3" />
                                <span>{pickLang(lang, { en: 'Dispatch', ar: 'توجيه' })}</span>
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={busyId === inc.id}
                            onClick={() => handleCloseIncident(inc.id)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{pickLang(lang, { en: 'Close Incident', ar: 'إغلاق البلاغ' })}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-full py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>
                  {pickLang(lang, {
                    en: 'No incidents match the selected filters.',
                    ar: 'لا توجد بلاغات مطابقة للفلتر.',
                  })}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
