import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  InspectionCase,
  ParkingSystemConfig,
  ViolationCategory,
  ViolationProcedurePolicy,
  ViolationRuleConfig,
} from '../types/parkingHub';
import {
  ABU_DHABI_VIOLATIONS_2017,
  TOW_POLICY_LABELS,
  VIOLATION_CATEGORIES,
  cloneViolationCatalog,
  getShortProcedureBadge,
  syncSummaryFinesFromCatalog,
} from '../data/abuDhabiViolations2017';
import { pickLang, type Language } from '../i18n/translations';

interface ViolationScheduleEditorProps {
  draft: ParkingSystemConfig;
  lang: Language;
  onChange: (next: ParkingSystemConfig) => void;
}

const LINKED_TYPES: InspectionCase['violationType'][] = [
  'Non-payment',
  'Overstay',
  'POD misuse',
  'EV non-charging',
  'Restricted zone',
  'Double parking',
];

const TOW_POLICIES: ViolationProcedurePolicy[] = [
  'immediate',
  'after_hours',
  'after_3d_plus_24h_notice',
  'abandoned_7d_plus_15d_notice',
  'add_unpaid_fees',
  'unspecified',
];

export function ViolationScheduleEditor({
  draft,
  lang,
  onChange,
}: ViolationScheduleEditorProps) {
  const isAr = lang === 'ar';
  const catalog = useMemo(
    () =>
      Array.isArray(draft.violationCatalog) && draft.violationCatalog.length > 0
        ? draft.violationCatalog
        : cloneViolationCatalog(ABU_DHABI_VIOLATIONS_2017),
    [draft.violationCatalog]
  );

  const [categoryFilter, setCategoryFilter] = useState<ViolationCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newTitleAr, setNewTitleAr] = useState('');
  const [newFine, setNewFine] = useState(300);
  const [newPolicy, setNewPolicy] = useState<ViolationProcedurePolicy>('immediate');
  const [newLinkedType, setNewLinkedType] = useState<InspectionCase['violationType']>('Restricted zone');
  const [newHolderReq, setNewHolderReq] = useState(false);
  const [newZeroGrace, setNewZeroGrace] = useState(true);

  const commitCatalog = (nextCatalog: ViolationRuleConfig[], presetName?: string) => {
    onChange({
      ...draft,
      violationPresetName: presetName ?? draft.violationPresetName,
      violationCatalog: nextCatalog,
      fines: syncSummaryFinesFromCatalog(nextCatalog, draft.fines),
    });
  };

  const updateRule = (code: string, patch: Partial<ViolationRuleConfig>) => {
    const next = catalog.map((r) => (r.code === code ? { ...r, ...patch } : r));
    commitCatalog(next);
  };

  const removeRule = (code: string) => {
    const next = catalog.filter((r) => r.code !== code);
    commitCatalog(next);
  };

  const handleLoadAbuDhabiPreset = () => {
    commitCatalog(
      cloneViolationCatalog(ABU_DHABI_VIOLATIONS_2017),
      'Abu Dhabi 2017 Schedule (31 Rules)'
    );
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode =
      newCode
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 16) || `CUST-${catalog.length + 1}`;
    if (!newTitleEn.trim() && !newTitleAr.trim()) return;
    if (catalog.some((r) => r.code === cleanCode)) return;
    const rule: ViolationRuleConfig = {
      code: cleanCode,
      itemNumber: catalog.length + 1,
      titleEn: newTitleEn.trim() || newTitleAr.trim(),
      titleAr: newTitleAr.trim() || newTitleEn.trim(),
      fineAed: Math.max(0, Math.round(Number(newFine) || 0)),
      category: newHolderReq ? 'reserved_holder' : 'ticket_permit',
      towPolicy: newPolicy,
      towDelayHours: newPolicy === 'after_hours' ? 4 : undefined,
      noticeAfterDays:
        newPolicy === 'after_3d_plus_24h_notice'
          ? 3
          : newPolicy === 'abandoned_7d_plus_15d_notice'
            ? 7
            : undefined,
      towAfterNoticeHours: newPolicy === 'after_3d_plus_24h_notice' ? 24 : undefined,
      towAfterNoticeDays: newPolicy === 'abandoned_7d_plus_15d_notice' ? 15 : undefined,
      addsParkingFees: newPolicy === 'add_unpaid_fees',
      requiresHolderRequest: newHolderReq,
      procedureEn: TOW_POLICY_LABELS[newPolicy].en,
      procedureAr: TOW_POLICY_LABELS[newPolicy].ar,
      zeroGrace: newZeroGrace,
      enabled: true,
      linkedViolationType: newLinkedType,
    };
    commitCatalog([...catalog, rule], 'Custom Parking Policy Schedule');
    setNewCode('');
    setNewTitleEn('');
    setNewTitleAr('');
    setNewFine(300);
    setShowAdd(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((r) => {
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        String(r.itemNumber).includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.titleAr.toLowerCase().includes(q) ||
        r.procedureEn.toLowerCase().includes(q) ||
        r.procedureAr.toLowerCase().includes(q)
      );
    });
  }, [catalog, categoryFilter, search]);

  const enabledCount = catalog.filter((r) => r.enabled).length;
  const immediateTowCount = catalog.filter((r) => r.enabled && r.towPolicy === 'immediate').length;
  const holderReqCount = catalog.filter((r) => r.enabled && r.requiresHolderRequest).length;

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl overflow-hidden shadow-2xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#0054A6] dark:text-sky-400 shrink-0" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {pickLang(lang, {
                en: 'Configurable Violation Schedule (Abu Dhabi 2017 / Custom PMS)',
                ar: 'جدول بنود المخالفات القابل للضبط (أبوظبي 2017 / أي نظام مواقف)',
                ur: 'قابل ترتیب خلاف ورزی فہرست',
                ru: 'Настраиваемый каталог нарушений (Абу-Даби 2017 / свой PMS)',
              })}
            </h3>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300">
              {enabledCount}/{catalog.length} {isAr ? 'مفعل' : 'active'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr
              ? `قطر فوري: ${immediateTowCount} · بطلب صاحب تصريح الحجز: ${holderReqCount} · يتزامن تلقائياً مع تطبيق المفتش، العمليات، الفوترة، والجمهور عند التطبيق.`
              : `${immediateTowCount} immediate tow · ${holderReqCount} holder-request required · Syncs to Field Inspector, Ops, Billing & Customer portals on Apply.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLoadAbuDhabiPreset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحميل قائمة أبوظبي 2017 (31 بند)' : 'Load Abu Dhabi 2017 Preset (31)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة بند مخصص' : 'Add Custom Rule'}</span>
          </button>
        </div>
      </div>

      {/* Reference Disclaimer Banner */}
      <div className="px-4 py-2 bg-amber-50/90 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-800/60 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
        <span>
          {isAr
            ? 'نقل مرجعي من جدول «بنود المخالفات الجديدة 2017»؛ يُنصح بالتحقق من سريانه الحالي قبل التطبيق الفعلي. البند #16 ظهر إجراؤه الإضافي على شكل رموز (#) في الصورة المصدرية وهو قابل للضبط أدناه.'
            : 'Reference preset transcribed from the attached 2017 Abu Dhabi schedule; verify current legal applicability before live municipal enforcement. Item #16’s additional procedure appeared as "#" symbols in the source scan and is configurable below.'}
        </span>
      </div>

      {/* Add Custom Violation Form */}
      {showAdd && (
        <form
          onSubmit={handleAddCustom}
          className="px-4 py-3 bg-sky-50/60 dark:bg-sky-950/25 border-b border-sky-200/60 dark:border-sky-800/50 grid grid-cols-1 md:grid-cols-6 gap-2.5 text-xs"
        >
          <input
            type="text"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Code (e.g. MY-01)"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
          />
          <input
            type="text"
            value={newTitleEn}
            onChange={(e) => setNewTitleEn(e.target.value)}
            placeholder="English title"
            className="md:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
          />
          <input
            type="text"
            dir="rtl"
            value={newTitleAr}
            onChange={(e) => setNewTitleAr(e.target.value)}
            placeholder="العنوان بالعربية"
            className="md:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
          />
          <input
            type="number"
            min={0}
            max={50000}
            value={newFine}
            onChange={(e) => setNewFine(Number(e.target.value))}
            placeholder="AED"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
          />
          <select
            value={newPolicy}
            onChange={(e) => setNewPolicy(e.target.value as ViolationProcedurePolicy)}
            className="md:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
          >
            {TOW_POLICIES.map((p) => (
              <option key={p} value={p}>
                {isAr ? TOW_POLICY_LABELS[p].ar : TOW_POLICY_LABELS[p].en}
              </option>
            ))}
          </select>
          <select
            value={newLinkedType}
            onChange={(e) => setNewLinkedType(e.target.value as InspectionCase['violationType'])}
            className="md:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
          >
            {LINKED_TYPES.map((lt) => (
              <option key={lt} value={lt}>
                {lt}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={newZeroGrace}
              onChange={(e) => setNewZeroGrace(e.target.checked)}
              className="accent-[#0054A6]"
            />
            <span>{isAr ? 'بدون مهلة' : 'Zero Grace'}</span>
          </label>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={newHolderReq}
              onChange={(e) => setNewHolderReq(e.target.checked)}
              className="accent-[#0054A6]"
            />
            <span>{isAr ? 'طلب تصريح' : 'Holder Req.'}</span>
          </label>
          <div className="md:col-span-6 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold cursor-pointer"
            >
              {isAr ? 'حفظ البند في المسودة' : 'Add to Draft Schedule'}
            </button>
          </div>
        </form>
      )}

      {/* Filters & Search */}
      <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {VIOLATION_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors ${
                categoryFilter === cat.id
                  ? 'bg-[#0054A6] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {isAr ? cat.ar : cat.en}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث بالرقم أو الوصف...' : 'Search code, #item, title...'}
            className="w-full ps-8 pe-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-[11px] focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
        <table className="w-full text-start border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-700">
            <tr>
              <th className="py-2 px-3 text-center w-12">{isAr ? 'مفعل' : 'On'}</th>
              <th className="py-2 px-2.5 text-start w-20">{isAr ? 'البند' : 'Code'}</th>
              <th className="py-2 px-3 text-start">{isAr ? 'نوع المخالفة والإجراء' : 'Violation & Procedure'}</th>
              <th className="py-2 px-2.5 text-start w-28">{isAr ? 'الغرامة (د.إ)' : 'Fine (AED)'}</th>
              <th className="py-2 px-2.5 text-start w-48">{isAr ? 'سياسة القطر / الإجراء' : 'Tow / Fee Policy'}</th>
              <th className="py-2 px-2.5 text-center w-28">{isAr ? 'قواعد' : 'Flags'}</th>
              <th className="py-2 px-2.5 text-end w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
            {filtered.map((rule) => {
              const isCustom = !rule.code.startsWith('AD-');
              const policyMeta = TOW_POLICY_LABELS[rule.towPolicy];
              return (
                <tr
                  key={rule.code}
                  className={`transition-colors ${
                    rule.enabled
                      ? 'hover:bg-sky-50/35 dark:hover:bg-slate-800/40'
                      : 'opacity-50 bg-slate-50/60 dark:bg-slate-900/50'
                  }`}
                >
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => updateRule(rule.code, { enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#0054A6] cursor-pointer"
                      aria-label={`Toggle ${rule.code}`}
                    />
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-mono font-extrabold text-[11px] text-[#0054A6] dark:text-sky-300">
                      {rule.code}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">#{rule.itemNumber}</div>
                  </td>
                  <td className="py-2.5 px-3 space-y-1 max-w-[420px]">
                    <div className="font-bold text-slate-900 dark:text-white leading-snug">
                      {isAr ? rule.titleAr : rule.titleEn}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                      {isAr ? rule.titleEn : rule.titleAr}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${policyMeta.badgeClass}`}
                      >
                        {getShortProcedureBadge(rule, isAr)}
                      </span>
                      {rule.sourceNote && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[9.5px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>{isAr ? 'تحقق من المصدر' : 'Verify source'}</span>
                        </span>
                      )}
                      <span className="text-[9.5px] font-mono text-slate-400">
                        → {rule.linkedViolationType}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5">
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      step={25}
                      value={rule.fineAed}
                      onChange={(e) =>
                        updateRule(rule.code, {
                          fineAed: Math.max(0, Math.min(50000, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums"
                    />
                  </td>
                  <td className="py-2.5 px-2.5">
                    <select
                      value={rule.towPolicy}
                      onChange={(e) => {
                        const nextPolicy = e.target.value as ViolationProcedurePolicy;
                        updateRule(rule.code, {
                          towPolicy: nextPolicy,
                          addsParkingFees: nextPolicy === 'add_unpaid_fees' ? true : rule.addsParkingFees,
                          towDelayHours: nextPolicy === 'after_hours' ? rule.towDelayHours ?? 4 : undefined,
                          procedureEn: TOW_POLICY_LABELS[nextPolicy].en,
                          procedureAr: TOW_POLICY_LABELS[nextPolicy].ar,
                        });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10.5px] font-semibold"
                    >
                      {TOW_POLICIES.map((p) => (
                        <option key={p} value={p}>
                          {isAr ? TOW_POLICY_LABELS[p].ar : TOW_POLICY_LABELS[p].en}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="flex flex-col items-center gap-1 text-[10px]">
                      <label className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.zeroGrace}
                          onChange={(e) => updateRule(rule.code, { zeroGrace: e.target.checked })}
                          className="accent-rose-600"
                        />
                        <span>{isAr ? '0م مهلة' : '0m grace'}</span>
                      </label>
                      <label className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(rule.requiresHolderRequest)}
                          onChange={(e) =>
                            updateRule(rule.code, { requiresHolderRequest: e.target.checked })
                          }
                          className="accent-amber-600"
                        />
                        <span>{isAr ? 'بطلب تصريح' : 'Holder req.'}</span>
                      </label>
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 text-end">
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => removeRule(rule.code)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={`Remove ${rule.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
