import React, { useMemo, useState } from 'react';
import {
  Clock,
  History,
  MessageSquare,
  Send,
  ShieldCheck,
  UserCheck,
  UserCog,
} from 'lucide-react';
import type {
  CaseCommunicationMessage,
  CaseLifecycleEvent,
  InspectionCase,
} from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

interface CaseHistoryAndChatPanelProps {
  caseItem: InspectionCase;
  lang: Language;
  currentRole: 'admin' | 'ops' | 'inspector';
  currentUserName?: string;
  onCaseUpdated?: (patch: {
    communications: CaseCommunicationMessage[];
    lifecycleLog: CaseLifecycleEvent[];
  }) => void;
}

function formatDateTimeStamp(iso: string | null | undefined, lang: Language): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'ar' ? 'ar-AE' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function roleLabel(role: string, lang: Language): string {
  switch (role) {
    case 'admin':
      return pickLang(lang, { en: 'Admin', ar: 'مدير النظام' });
    case 'ops':
      return pickLang(lang, { en: 'Operator', ar: 'مشغّل العمليات' });
    case 'inspector':
      return pickLang(lang, { en: 'Field Inspector', ar: 'المفتش الميداني' });
    case 'customer':
      return pickLang(lang, { en: 'Customer', ar: 'المتعامل' });
    default:
      return pickLang(lang, { en: 'System', ar: 'النظام' });
  }
}

export function CaseHistoryAndChatPanel({
  caseItem,
  lang,
  currentRole,
  currentUserName,
  onCaseUpdated,
}: CaseHistoryAndChatPanelProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'log'>('chat');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<CaseCommunicationMessage[] | null>(null);
  const [localLog, setLocalLog] = useState<CaseLifecycleEvent[] | null>(null);

  // Reset local optimistic cache when switching to a different case
  const [lastCaseId, setLastCaseId] = useState(caseItem.id);
  if (lastCaseId !== caseItem.id) {
    setLastCaseId(caseItem.id);
    setLocalMessages(null);
    setLocalLog(null);
    setDraft('');
    setError(null);
  }

  const messages = useMemo<CaseCommunicationMessage[]>(() => {
    const base = localMessages ?? caseItem.communications ?? [];
    if (base.length > 0) return base;
    // Synthesize legacy notes / return reasons if no explicit messages yet
    const synth: CaseCommunicationMessage[] = [];
    if (caseItem.initialObservation?.note) {
      synth.push({
        id: `${caseItem.id}-init-note`,
        senderName: caseItem.initialObservation.sourceId || 'Field Inspector',
        senderRole: 'inspector',
        message: caseItem.initialObservation.note,
        timestamp: caseItem.initialObservation.timestamp,
      });
    }
    if (caseItem.returnReason && caseItem.returnedAt) {
      synth.push({
        id: `${caseItem.id}-return-note`,
        senderName: caseItem.returnedBy || 'Operations',
        senderRole: 'ops',
        message: `[RETURNED FOR REVIEW] ${caseItem.returnReason}`,
        timestamp: caseItem.returnedAt,
      });
    }
    if (caseItem.decisionBy && caseItem.decisionAt && caseItem.notes && caseItem.notes !== caseItem.returnReason) {
      synth.push({
        id: `${caseItem.id}-decision-note`,
        senderName: caseItem.decisionBy,
        senderRole: 'ops',
        message: caseItem.notes,
        timestamp: caseItem.decisionAt,
      });
    }
    return synth;
  }, [caseItem, localMessages]);

  const lifecycleEvents = useMemo<CaseLifecycleEvent[]>(() => {
    const recorded = localLog ?? caseItem.lifecycleLog ?? [];
    const merged: CaseLifecycleEvent[] = [...recorded];

    // Ensure complete start-to-end timeline even for legacy/RMS cases created before lifecycleLog
    if (merged.length === 0) {
      if (caseItem.initialObservation?.timestamp) {
        merged.push({
          id: `${caseItem.id}-synth-init`,
          action: pickLang(lang, {
            en: 'Case Opened · Initial Vehicle Capture',
            ar: 'فتح الحالة · الرصد الأولي للمركبة',
          }),
          actor: caseItem.initialObservation.sourceId || 'ANPR / RMS',
          actorRole: caseItem.initialObservation.sourceType === 'Mobile Vehicle' ? 'inspector' : 'system',
          stage: 'initial_capture',
          details: `${caseItem.zoneId}/${caseItem.spaceId} · ${caseItem.violationType} · ${caseItem.paymentCheckSummary}`,
          timestamp: caseItem.initialObservation.timestamp,
        });
      }
      if (caseItem.repeatObservation?.timestamp) {
        merged.push({
          id: `${caseItem.id}-synth-repeat`,
          action: pickLang(lang, {
            en: 'Post-Grace Re-Inspection Evidence Logged',
            ar: 'توثيق أدلة إعادة التفتيش بعد المهلة',
          }),
          actor: caseItem.repeatObservation.sourceId || 'Field Inspector',
          actorRole: caseItem.repeatObservation.sourceType === 'Mobile Vehicle' ? 'inspector' : 'system',
          stage: 'awaiting_review',
          details: caseItem.repeatObservation.note,
          timestamp: caseItem.repeatObservation.timestamp,
        });
      }
      if (caseItem.returnedAt) {
        merged.push({
          id: `${caseItem.id}-synth-ret`,
          action: pickLang(lang, {
            en: 'Returned for Additional Review',
            ar: 'إعادة الحالة لمراجعة إضافية',
          }),
          actor: caseItem.returnedBy || 'Operations',
          actorRole: 'ops',
          stage: 'returned',
          details: caseItem.returnReason || undefined,
          timestamp: caseItem.returnedAt,
        });
      }
      if (caseItem.resubmittedAt) {
        merged.push({
          id: `${caseItem.id}-synth-resub`,
          action: pickLang(lang, {
            en: 'Resubmitted for Control Room Audit',
            ar: 'إعادة الإرسال للتدقيق في غرفة العمليات',
          }),
          actor: 'Field Inspector',
          actorRole: 'inspector',
          stage: 'awaiting_review',
          timestamp: caseItem.resubmittedAt,
        });
      }
      if (caseItem.decisionAt && caseItem.decisionBy) {
        merged.push({
          id: `${caseItem.id}-synth-dec`,
          action:
            caseItem.stage === 'confirmed'
              ? pickLang(lang, {
                  en: `Violation Approved & Issued (AED ${caseItem.fineAed || 0})`,
                  ar: `اعتماد وإصدار المخالفة (${caseItem.fineAed || 0} د.إ)`,
                })
              : caseItem.stage === 'rejected'
                ? pickLang(lang, {
                    en: 'Violation Rejected & Case Closed',
                    ar: 'رفض المخالفة وإغلاق الحالة',
                  })
                : pickLang(lang, {
                    en: `Case Stage Updated (${caseItem.stage})`,
                    ar: `تحديث حالة الملف (${caseItem.stage})`,
                  }),
          actor: caseItem.decisionBy,
          actorRole: 'ops',
          stage: caseItem.stage,
          details: caseItem.notes || undefined,
          timestamp: caseItem.decisionAt,
        });
      }
      if (caseItem.settledAt) {
        merged.push({
          id: `${caseItem.id}-synth-settled`,
          action: pickLang(lang, {
            en: `Fine Settled (${caseItem.settlementStatus?.toUpperCase() || 'PAID'} · AED ${caseItem.settledAmountAed ?? caseItem.fineAed ?? 0})`,
            ar: `تسوية المخالفة (${caseItem.settledAmountAed ?? caseItem.fineAed ?? 0} د.إ)`,
          }),
          actor: 'Customer / Payments',
          actorRole: 'customer',
          stage: 'confirmed',
          timestamp: caseItem.settledAt,
        });
      }
    }

    return merged.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [caseItem, localLog, lang]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await authFetch(`/api/hub/cases/${encodeURIComponent(caseItem.id)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          senderRole: currentRole,
          senderName: currentUserName || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to send comment');
      setDraft('');
      if (Array.isArray(data.communications)) setLocalMessages(data.communications);
      if (Array.isArray(data.lifecycleLog)) setLocalLog(data.lifecycleLog);
      onCaseUpdated?.({
        communications: data.communications || [],
        lifecycleLog: data.lifecycleLog || [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send comment');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs">
      {/* Header Tabs */}
      <div className="px-3.5 py-2.5 bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-[#0054A6] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{pickLang(lang, { en: 'Communication Chat', ar: 'محادثة الحالة' })}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15">
              {messages.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'log'
                ? 'bg-[#0F2942] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{pickLang(lang, { en: 'Case Lifecycle Log', ar: 'سجل دورة الحالة' })}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15">
              {lifecycleEvents.length}
            </span>
          </button>
        </div>
        <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
          REF: {caseItem.id} · {caseItem.plate}
        </span>
      </div>

      {/* Body */}
      {activeTab === 'chat' ? (
        <div className="p-3.5 space-y-3">
          {/* Threaded Messages */}
          <div className="max-h-56 overflow-y-auto space-y-2.5 pe-1">
            {messages.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {pickLang(lang, {
                  en: 'No communication messages yet. Write a comment below to coordinate between Operations/Admin and Field Inspector.',
                  ar: 'لا توجد رسائل بعد. اكتب تعليقاً أدناه للتواصل بين العمليات/الإدارة والمفتش الميداني.',
                })}
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.senderRole === currentRole;
                const badgeStyle =
                  m.senderRole === 'admin'
                    ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : m.senderRole === 'ops'
                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                      : m.senderRole === 'inspector'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                return (
                  <div
                    key={m.id}
                    className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                      isMine
                        ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-200/90 dark:border-sky-800/70'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {m.senderRole === 'inspector' ? (
                          <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        ) : m.senderRole === 'admin' ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        ) : (
                          <UserCog className="w-3.5 h-3.5 text-[#0054A6] shrink-0" />
                        )}
                        <span className="font-extrabold text-slate-900 dark:text-white truncate">
                          {m.senderName}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${badgeStyle}`}>
                          {roleLabel(m.senderRole, lang)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                        <Clock className="w-3 h-3" />
                        {formatDateTimeStamp(m.timestamp, lang)}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {m.message}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Comment Input Box */}
          <form onSubmit={handleSendMessage} className="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={pickLang(lang, {
                  en:
                    currentRole === 'inspector'
                      ? 'Write a reply to Operations / Admin...'
                      : 'Write a comment back to Field Inspector...',
                  ar:
                    currentRole === 'inspector'
                      ? 'اكتب رداً إلى غرفة العمليات / الإدارة...'
                      : 'اكتب تعليقاً أو توجيهاً للمفتش الميداني...',
                })}
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 outline-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{pickLang(lang, { en: 'Send', ar: 'إرسال' })}</span>
              </button>
            </div>
            {error && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          </form>
        </div>
      ) : (
        <div className="p-3.5 max-h-72 overflow-y-auto">
          <ol className="relative border-s-2 border-slate-200 dark:border-slate-700 ms-2 space-y-3">
            {lifecycleEvents.map((ev, idx) => (
              <li key={ev.id} className="ms-4 relative">
                <span
                  className={`absolute -start-[21px] top-1 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                    idx === lifecycleEvents.length - 1
                      ? 'bg-[#0054A6]'
                      : idx === 0
                        ? 'bg-emerald-500'
                        : 'bg-slate-400 dark:bg-slate-500'
                  }`}
                />
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {ev.action}
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                    {formatDateTimeStamp(ev.timestamp, lang)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  <span className="font-semibold">{ev.actor}</span>{' '}
                  <span className="text-slate-400">({roleLabel(ev.actorRole, lang)})</span>
                </div>
                {ev.details && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {ev.details}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
