import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Layers,
  Navigation,
  RefreshCw,
  Route,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  Users,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import type { Language } from '../i18n/translations';

type SubTab = 'assurance' | 'scheduler' | 'routes' | 'hierarchy' | 'ai' | 'config';

const STATE_META: Record<string, { labelEn: string; labelAr: string; bg: string; bar: string }> = {
  completed: { labelEn: 'Completed', labelAr: 'مكتمل وموثق', bg: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-500' },
  partial: { labelEn: 'Partial', labelAr: 'جزئي', bg: 'bg-sky-100 text-sky-700', bar: 'bg-sky-500' },
  pending: { labelEn: 'Pending', labelAr: 'معلق', bg: 'bg-amber-100 text-amber-700', bar: 'bg-amber-400' },
  overdue: { labelEn: 'Overdue', labelAr: 'متأخر', bg: 'bg-rose-100 text-rose-700', bar: 'bg-rose-500' },
  unverified: { labelEn: 'Unverified', labelAr: 'غير موثق', bg: 'bg-slate-200 text-slate-700', bar: 'bg-slate-400' },
};

export const CoverageControlCenterView: React.FC<{ lang?: Language }> = ({ lang = 'en' }) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<SubTab>('assurance');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [horizon, setHorizon] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [envFilter, setEnvFilter] = useState<string>('ALL');
  const [daysOffPerWeek, setDaysOffPerWeek] = useState(2);
  const [sweepIntervalMin, setSweepIntervalMin] = useState(15);
  const [surveyMinPerBay, setSurveyMinPerBay] = useState(1.5);
  const [selectedRosterDate, setSelectedRosterDate] = useState<string>('');
  const [selectedShiftCell, setSelectedShiftCell] = useState<any | null>(null);

  // Editable config state
  const [cfgCycle, setCfgCycle] = useState(60);
  const [cfgTarget, setCfgTarget] = useState(100);
  const [cfgShiftH, setCfgShiftH] = useState(8);
  const [cfgMaxInsp, setCfgMaxInsp] = useState(28);
  const [cfgMaxPat, setCfgMaxPat] = useState(120);
  const [enabledAssets, setEnabledAssets] = useState<Array<'inspector' | 'patrol' | 'robot'>>(['inspector', 'patrol', 'robot']);
  const [coverageScope, setCoverageScope] = useState<'all' | 'specific'>('all');
  const [selectedAreaFilter, setSelectedAreaFilter] = useState<string>('ALL');
  const [targetZoneIds, setTargetZoneIds] = useState<string[]>([]);
  const [editInspector, setEditInspector] = useState<string>('');
  const [editPatrol, setEditPatrol] = useState<string>('');
  const [editRobot, setEditRobot] = useState<string>('');
  const [approvePopup, setApprovePopup] = useState<{ title: string; message: string; count: number } | null>(null);
  const [topAreaId, setTopAreaId] = useState<string>("");

  const toggleAssetType = (asset: 'inspector' | 'patrol' | 'robot') => {
    setEnabledAssets((prev) => {
      if (prev.includes(asset)) {
        return prev.length > 1 ? prev.filter((a) => a !== asset) : prev;
      }
      return [...prev, asset];
    });
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadOverview = async () => {
    setLoading(true);
    try {
      const r = await authFetch('/api/hub/coverage/overview');
      const j = await r.json();
      if (j.ok) {
        setData(j);
        if (j.config) {
          setCfgCycle(j.config.cycleMinutes);
          setCfgTarget(j.config.targetCoveragePct);
          setCfgShiftH(j.config.shiftHours);
          setCfgMaxInsp(j.config.maxBaysPerInspectorPerCycle);
          setCfgMaxPat(j.config.maxBaysPerPatrolPerCycle);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading && !data) {
    return (
      <div className="p-10 text-center text-sm font-bold text-slate-500">
        {isAr ? 'جارٍ تحميل مركز التغطية 100%...' : 'Loading 100% Coverage Control Center...'}
      </div>
    );
  }

  const k = data?.kpis || {};
  const states = k.states || {};
  const totalBays = Math.max(1, k.totalBays || 1);
  const covPct = k.verifiedCoveragePct ?? 0;
  const ringCircumference = 2 * Math.PI * 34;
  const ringOffset = ringCircumference * (1 - Math.min(100, covPct) / 100);

  const filteredZones = (data?.perZone || []).filter((z: any) => envFilter === 'ALL' || z.environment === envFilter);

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4 pb-10">
      {/* Executive Animated Hero Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-[24px] p-5 bg-gradient-to-br from-[#0F2942] via-[#0B3B6B] to-[#0054A6] text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          {/* Animated 100% Coverage Gauge Ring */}
          <div className="relative w-20 h-20 shrink-0">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="34" stroke="rgba(255,255,255,0.18)" strokeWidth="7" fill="none" />
              <motion.circle
                cx="40"
                cy="40"
                r="34"
                stroke={covPct >= 100 ? '#34D399' : covPct >= 70 ? '#38BDF8' : '#FB7185'}
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={ringCircumference}
                initial={{ strokeDashoffset: ringCircumference }}
                animate={{ strokeDashoffset: ringOffset }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-black font-mono leading-none">{covPct}%</span>
              <span className="text-[8.5px] uppercase text-sky-200 font-bold mt-0.5">{isAr ? 'موثقة' : 'Verified'}</span>
            </div>
          </div>

          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-wide mb-1">
              <Target className="w-3 h-3 text-emerald-300" />
              <span>{isAr ? 'الهدف: تغطية موثقة 100%' : 'Target: 100% Verified Coverage'}</span>
            </div>
            <h1 className="text-xl font-black">
              {isAr ? 'مركز التحكم بالتغطية والجدولة الذكية' : '100% Coverage & Workforce Control Center'}
            </h1>
            <p className="text-xs text-sky-100/90 mt-0.5">
              {isAr
                ? 'التغطية الموثقة منفصلة عن الالتزام بالدفع — لا يُحتسب 100% عند وجود أي فجوة أو كاميرا معطلة'
                : 'Coverage & Compliance are strictly separated — never reports 100% while gaps or blind spots remain'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadOverview}
            className="h-9 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const r = await authFetch('/api/hub/coverage/routes/optimize', { method: 'POST' });
              const j = await r.json();
              if (j.ok) {
                notify(isAr ? 'تم إعادة تحسين جميع مسارات التفتيش!' : 'All inspection routes re-optimized!');
                loadOverview();
              }
            }}
            className="h-9 px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Route className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحسين المسارات الآن' : 'Optimize Routes'}</span>
          </button>
        </div>
      </motion.div>

      {toast && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </motion.div>
      )}

      {/* Separated KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: isAr ? 'التغطية الموثقة' : 'Verified Coverage', val: `${covPct}%`, sub: `${states.completed || 0}/${k.totalBays || 0} ${isAr ? 'موقف' : 'bays'}`, tone: covPct >= 100 ? 'text-emerald-600' : 'text-rose-600' },
          { label: isAr ? 'نسبة الالتزام بالدفع' : 'Compliance Rate', val: `${k.compliancePct ?? 0}%`, sub: isAr ? 'مؤشر مستقل' : 'Separate KPI', tone: 'text-[#0054A6]' },
          { label: isAr ? 'فجوات التغطية' : 'Coverage Gaps', val: String(k.gapsCount ?? 0), sub: k.willMeetCycleTarget ? (isAr ? 'يمكن الإنجاز قبل انتهاء الدورة' : 'On track for cycle') : (isAr ? 'تنبيه: نقص موارد' : 'Risk: Shortage!'), tone: k.willMeetCycleTarget ? 'text-emerald-600' : 'text-rose-600' },
          { label: isAr ? 'المفتشون النشطون' : 'Active Inspectors', val: `${k.activeInspectors ?? 0}/${k.totalInspectors ?? 0}`, sub: `${k.workforceUtilizationPct ?? 0}% ${isAr ? 'استخدام' : 'util.'}`, tone: 'text-slate-900 dark:text-white' },
          { label: isAr ? 'الدوريات الذكية' : 'Smart Patrols', val: `${k.activePatrols ?? 0}/${k.totalPatrols ?? 0}`, sub: `${k.capacityPerCycle ?? 0} ${isAr ? 'موقف/دورة' : 'bays/cycle'}`, tone: 'text-indigo-600' },
          { label: isAr ? 'صحة الكاميرات' : 'Camera Health', val: `${k.camerasOnline ?? 0}/${k.camerasTotal ?? 0}`, sub: `${k.gracePendingReinspections ?? 0} ${isAr ? 'إعادة فحص' : 'reinspections'}`, tone: 'text-teal-600' },
        ].map((card) => (
          <div key={card.label} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500">{card.label}</div>
            <div className={`text-xl font-black font-mono mt-0.5 ${card.tone}`}>{card.val}</div>
            <div className="text-[10px] text-slate-400 font-semibold mt-0.5">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {([
          { id: 'assurance', label: isAr ? 'ضمان التغطية 100%' : 'Coverage Assurance', icon: ShieldCheck },
          { id: 'scheduler', label: isAr ? 'جدولة القوى العاملة' : 'Workforce Scheduler', icon: Calendar },
          { id: 'hierarchy', label: isAr ? 'متعدد الطوابق والكاميرات' : 'Multi-Storey & Cameras', icon: Layers },
          { id: 'ai', label: isAr ? 'توصيات الذكاء الاصطناعي' : 'AI Recommendations', icon: Sparkles },
          { id: 'config', label: isAr ? 'السياسات والإعدادات' : 'Policy & Config', icon: Sliders },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-[#0F2942] text-white dark:bg-sky-500 shadow-sm'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {/* ============== TAB 1: COVERAGE ASSURANCE ============== */}
        {tab === 'assurance' && (
          <motion.div key="assurance" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            {/* Animated 5-State Segmented Coverage Bar */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#0F2942] dark:text-white">
                  {isAr ? 'حالة التحقق عبر جميع المواقف' : '5-State Verified Coverage Distribution'}
                </span>
                <select
                  value={envFilter}
                  onChange={(e) => setEnvFilter(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border text-xs font-bold bg-slate-50 dark:bg-slate-800"
                >
                  <option value="ALL">{isAr ? 'جميع البيئات' : 'All Environments'}</option>
                  <option value="on_street_open">{isAr ? 'شوارع ومفتوحة' : 'On-Street & Open'}</option>
                  <option value="off_street_controlled">{isAr ? 'مواقف مغلقة' : 'Off-Street Controlled'}</option>
                  <option value="multi_storey">{isAr ? 'متعددة الطوابق' : 'Multi-Storey'}</option>
                </select>
              </div>
              <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                {(['completed', 'partial', 'pending', 'overdue', 'unverified'] as const).map((st) => {
                  const pct = ((states[st] || 0) / totalBays) * 100;
                  if (pct <= 0) return null;
                  return (
                    <motion.div
                      key={st}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7 }}
                      className={`h-full ${STATE_META[st].bar}`}
                      title={`${STATE_META[st].labelEn}: ${states[st] || 0}`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                {(['completed', 'partial', 'pending', 'overdue', 'unverified'] as const).map((st) => (
                  <span key={st} className={`px-2.5 py-0.5 rounded-full ${STATE_META[st].bg}`}>
                    {isAr ? STATE_META[st].labelAr : STATE_META[st].labelEn}: {states[st] || 0}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* ============== TAB 2: SMART WORKFORCE SCHEDULER (3 SHIFTS · 2 DAYS OFF · AUTO-ALERT) ============== */}
        {tab === 'scheduler' && (
          <motion.div key="scheduler" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-sky-800/60 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-black text-[#0F2942] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0054A6]" />
                    <span>{isAr ? 'المخطط الذكي للقوى العاملة والدوريات' : 'Smart Auto-Roster & Patrol Configurator'}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {isAr
                      ? '3 ورديات يومياً (صباحية 06–14 · ذروة 14–22 · ليلية 22–06) · إجازتان أسبوعياً لكل مفتش ودورية · توزيع حسب أقرب مسافة'
                      : '3 Shifts/Day (06–14 · 14–22 · 22–06) · 2 Days Off/Week per Inspector & Patrol · Distance-aware auto-assignment'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['daily', 'weekly', 'monthly'] as const).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHorizon(h)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${horizon === h ? 'bg-[#0054A6] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                <label className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 space-y-1 font-bold sm:col-span-2">
                  <span className="text-[10.5px] text-[#0054A6] dark:text-sky-300">
                    {isAr ? "منطقة المواقف المستهدفة (اختر منطقة واحدة)" : "Target Parking Area (Select One)"}
                  </span>
                  <select
                    value={topAreaId || ((data?.areas || [])[0]?.id ?? "ALL")}
                    onChange={(e) => {
                      const aid = e.target.value;
                      setTopAreaId(aid);
                      if (aid === "ALL") {
                        setCoverageScope("all");
                        setSelectedAreaFilter("ALL");
                      } else {
                        setCoverageScope("specific");
                        setSelectedAreaFilter(aid);
                        const matching = (data?.zones || []).filter((z: any) => (z.areaId || "PA-01") === aid);
                        if (matching.length > 0) setTargetZoneIds(matching.map((z: any) => z.zoneId || z.id));
                      }
                    }}
                    className="w-full h-8 px-2.5 rounded-lg border border-sky-300/70 bg-white dark:bg-slate-900 font-bold text-xs text-slate-900 dark:text-white"
                  >
                    {(data?.areas || []).map((a: any) => (
                      <option key={a.id} value={a.id}>{a.id} — {a.name}</option>
                    ))}
                    <option value="ALL">{isAr ? "جميع المناطق (اختياري)" : "All Parking Areas (Optional)"}</option>
                  </select>
                </label>
                <label className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1 font-bold">
                  <span className="text-[10.5px] text-slate-500">{isAr ? "أيام الإجازة / أسبوع" : "Days Off / Week"}</span>
                  <input type="number" min={0} max={3} value={daysOffPerWeek} onChange={(e) => setDaysOffPerWeek(Number(e.target.value))} className="w-full h-8 px-2.5 rounded-lg border bg-white dark:bg-slate-900 font-mono font-black" />
                </label>
                <label className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1 font-bold">
                  <span className="text-[10.5px] text-slate-500">{isAr ? "دورة المسح (دقائق)" : "Sweep Every (min)"}</span>
                  <input type="number" min={10} max={60} step={5} value={sweepIntervalMin} onChange={(e) => setSweepIntervalMin(Number(e.target.value))} className="w-full h-8 px-2.5 rounded-lg border bg-white dark:bg-slate-900 font-mono font-black" />
                </label>
                <label className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1 font-bold">
                  <span className="text-[10.5px] text-slate-500">{isAr ? "زمن فحص الموقف (د)" : "Survey Time/Bay (m)"}</span>
                  <input type="number" min={0.5} max={5} step={0.5} value={surveyMinPerBay} onChange={(e) => setSurveyMinPerBay(Number(e.target.value))} className="w-full h-8 px-2.5 rounded-lg border bg-white dark:bg-slate-900 font-mono font-black" />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-bold text-slate-500 me-1">
                    {isAr ? 'الأصول المشاركة بالدورية:' : 'Active Patrol Assets:'}
                  </span>
                  {([
                    { id: 'inspector', icon: '👤', en: 'Inspector', ar: 'مفتش' },
                    { id: 'patrol', icon: '🚓', en: 'Patrol Vehicle', ar: 'دورية' },
                    { id: 'robot', icon: '🤖', en: 'Robot', ar: 'روبوت' },
                  ] as const).map((a) => {
                    const active = enabledAssets.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleAssetType(a.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#0054A6] text-white border-[#0054A6]'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {a.icon} {isAr ? a.ar : a.en}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-bold text-slate-500 me-1">
                    {isAr ? 'نطاق التغطية:' : 'Coverage Scope:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCoverageScope('all')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                      coverageScope === 'all' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isAr ? 'كل مناطق المواقف' : 'All Parking Areas'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverageScope('specific');
                      if (targetZoneIds.length === 0 && (data?.zones || []).length > 0) {
                        setTargetZoneIds([data.zones[0].zoneId || data.zones[0].id]);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                      coverageScope === 'specific' ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isAr ? 'مناطق محددة' : 'Specific Zones'}
                  </button>
                </div>
              </div>

              {coverageScope === 'specific' && (data?.zones || []).length > 0 && (() => {
                const areasList: Array<{ id: string; name: string }> = data?.areas || [];
                const allZ: any[] = data?.zones || [];
                const filteredZ =
                  selectedAreaFilter === 'ALL'
                    ? allZ
                    : allZ.filter((z) => (z.areaId || 'PA-01') === selectedAreaFilter);
                return (
                  <div className="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="flex flex-col gap-0.5 font-bold text-[10.5px] text-amber-900 dark:text-amber-200">
                        <span>{isAr ? 'اختر منطقة المواقف (Parking Area)' : 'Select Parking Area'}</span>
                        <select
                          value={selectedAreaFilter}
                          onChange={(e) => {
                            const nextArea = e.target.value;
                            setSelectedAreaFilter(nextArea);
                            const nextZones = nextArea === 'ALL' ? allZ : allZ.filter((z) => (z.areaId || 'PA-01') === nextArea);
                            if (nextZones.length > 0) setTargetZoneIds([nextZones[0].zoneId || nextZones[0].id]);
                          }}
                          className="h-8 px-2.5 rounded-lg border border-amber-300/80 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                        >
                          <option value="ALL">{isAr ? 'كل المناطق' : 'All Parking Areas'}</option>
                          {areasList.map((a) => (
                            <option key={a.id} value={a.id}>{a.id} — {a.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-0.5 font-bold text-[10.5px] text-amber-900 dark:text-amber-200">
                        <span>{isAr ? 'اختر الزون داخل المنطقة' : 'Quick Pick Zone Inside Area'}</span>
                        <select
                          value={targetZoneIds[0] || ''}
                          onChange={(e) => {
                            if (e.target.value) setTargetZoneIds([e.target.value]);
                          }}
                          className="h-8 px-2.5 rounded-lg border border-amber-300/80 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                        >
                          {filteredZ.map((z) => {
                            const zid = z.zoneId || z.id;
                            return <option key={zid} value={zid}>{z.zoneCode || zid} — {z.zoneName || z.name}</option>;
                          })}
                        </select>
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {filteredZ.map((z) => {
                        const zid = z.zoneId || z.id;
                        const selected = targetZoneIds.includes(zid);
                        return (
                          <button
                            key={zid}
                            type="button"
                            onClick={() =>
                              setTargetZoneIds((prev) =>
                                prev.includes(zid) ? (prev.length > 1 ? prev.filter((id) => id !== zid) : prev) : [...prev, zid]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                              selected ? 'bg-amber-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-amber-200/80'
                            }`}
                          >
                            {z.zoneCode || zid} · {z.zoneName || z.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    const effectiveArea = topAreaId || ((data?.areas || [])[0]?.id ?? 'ALL');
                    const effectiveScope = effectiveArea === 'ALL' ? 'all' : 'specific';
                    const effectiveZones =
                      effectiveScope === 'specific'
                        ? (data?.zones || [])
                            .filter((z: any) => (z.areaId || 'PA-01') === effectiveArea)
                            .map((z: any) => z.zoneId || z.id)
                        : undefined;
                    const r = await authFetch('/api/hub/coverage/schedules/generate', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        horizon,
                        daysOffPerWeek,
                        sweepIntervalMinutes: sweepIntervalMin,
                        surveyMinutesPerBay: surveyMinPerBay,
                        autoAlertTasks: false,
                        assetTypes: enabledAssets,
                        coverageScope: effectiveScope,
                        targetZoneIds: effectiveScope === 'specific' && targetZoneIds.length > 0 ? targetZoneIds : effectiveZones,
                      }),
                    });
                    const j = await r.json();
                    if (j.ok) {
                      notify(
                        isAr
                          ? `تم إنشاء خطة مبدئية (${j.count} وردية) — راجعها ثم اضغط اعتماد لإرسال المهام للمفتشين!`
                          : `Draft plan ready (${j.count} shifts). Review & click Approve to send tasks to inspectors!`
                      );
                      loadOverview();
                    }
                  }}
                  className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white text-xs font-black shadow-md shadow-[#0054A6]/25 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إنشاء الخطة التلقائية (مراجعة قبل الإرسال)' : 'Generate Auto-Plan (Draft)'}</span>
                </button>
                {(data?.schedules || []).some((s: any) => s.status !== 'approved') && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await authFetch('/api/hub/coverage/schedules/approve-all', { method: 'POST' });
                      const j = await r.json().catch(() => ({ ok: true }));
                      loadOverview();
                      setApprovePopup({
                        title: isAr ? 'تم اعتماد الخطة وإرسال المهام للمفتشين' : 'Plan Approved & Tasks Sent to Inspectors',
                        message: isAr
                          ? `تم اعتماد جميع الورديات وإسناد المهام إلى جميع الأصول النشطة وإرسال ${j.dispatchedCount ?? 0} مهمة مباشرة إلى بوابة المفتشين.`
                          : `All shifts approved, assigned to active assets (Inspectors, Patrols & Robots), and ${j.dispatchedCount ?? 0} live patrol task(s) dispatched to inspectors.`,
                        count: j.count || (data?.schedules || []).length,
                      });
                    }}
                    className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'اعتماد الخطة وإرسال للمفتشين' : 'Approve Plan & Send to Inspectors'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Smart Visual Zone × 3-Shift Roster Matrix */}
            {(() => {
              const allSchedules: any[] = data?.schedules || [];
              const uniqueDates = Array.from(new Set(allSchedules.map((s) => s.date))).sort();
              const activeDate = selectedRosterDate && uniqueDates.includes(selectedRosterDate) ? selectedRosterDate : (uniqueDates[0] || '');
              const dayRows = allSchedules.filter((s) => s.date === activeDate);
              const activeTopArea = topAreaId || ((data?.areas || [])[0]?.id ?? 'ALL');
              const allowedZoneIds =
                activeTopArea === 'ALL'
                  ? null
                  : new Set(
                      (data?.zones || [])
                        .filter((z: any) => (z.areaId || 'PA-01') === activeTopArea)
                        .map((z: any) => z.zoneId || z.id)
                    );
              const sectorIds = Array.from(new Set(dayRows.map((s) => s.sectorZoneId))).filter(
                (sid) => !allowedZoneIds || allowedZoneIds.has(sid)
              );
              const shiftCols: Array<{ key: string; label: string; time: string; icon: string; tone: string }> = [
                { key: 'Morning (06–14)', label: isAr ? 'الصباحية' : 'Morning', time: '06:00–14:00', icon: '☀️', tone: 'bg-sky-50/70 dark:bg-sky-950/20 text-sky-900 dark:text-sky-200' },
                { key: 'Peak (14–22)', label: isAr ? 'الذروة' : 'Peak', time: '14:00–22:00', icon: '🔥', tone: 'bg-amber-50/80 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200' },
                { key: 'Night (22–06)', label: isAr ? 'الليلية' : 'Night', time: '22:00–06:00', icon: '🌙', tone: 'bg-indigo-50/70 dark:bg-indigo-950/25 text-indigo-900 dark:text-indigo-200' },
              ];
              const okCount = dayRows.filter((s) => s.riskLevel === 'ok').length;
              const shortCount = dayRows.length - okCount;
              const approvedCount = dayRows.filter((s) => s.status === 'approved').length;

              return (
                <div className="space-y-3">
                  {/* Date Picker Pill Bar + Instant Day Summary */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {uniqueDates.map((d) => {
                        const dt = new Date(d + 'T00:00:00');
                        const label = dt.toLocaleDateString(isAr ? 'ar-AE' : 'en-AE', { weekday: 'short', day: 'numeric', month: 'short' });
                        const isAct = d === activeDate;
                        const hasShort = allSchedules.some((s) => s.date === d && s.riskLevel !== 'ok');
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => { setSelectedRosterDate(d); setSelectedShiftCell(null); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer border transition-all ${
                              isAct
                                ? 'bg-[#0F2942] text-white border-[#0F2942] shadow-sm'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#0054A6]/50'
                            }`}
                          >
                            <span>{label}</span>
                            <span className={`w-2 h-2 rounded-full ${hasShort ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">✓ {okCount} {isAr ? 'مغطاة' : 'Covered'}</span>
                      {shortCount > 0 && <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700">⚠ {shortCount} {isAr ? 'نقص' : 'Shortage'}</span>}
                      <span className="px-2.5 py-1 rounded-full bg-sky-100 text-[#0054A6]">{approvedCount}/{dayRows.length} {isAr ? 'معتمد' : 'Approved'}</span>
                    </div>
                  </div>

                  {/* Interactive Matrix Table: Parking Area Rows × 3 Shift Columns */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                    <table className="w-full min-w-[740px] border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800">
                          <th className="text-start p-3.5 text-xs font-black text-[#0F2942] dark:text-white w-[230px]">
                            {isAr ? 'منطقة المواقف' : 'Parking Area'}
                          </th>
                          {shiftCols.map((col) => (
                            <th key={col.key} className={`p-3 text-center text-xs font-extrabold ${col.tone}`}>
                              <div>{col.icon} {col.label}</div>
                              <div className="text-[10px] font-mono opacity-75">{col.time}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {sectorIds.map((secId) => {
                          const first = dayRows.find((s) => s.sectorZoneId === secId);
                          const [zoneCode, ...restName] = String(first?.sectorName || secId).split(' — ');
                          return (
                            <tr key={secId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                              <td className="p-3.5 align-middle">
                                <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0F2942] text-white font-mono text-[10px] font-black">
                                  {zoneCode}
                                </div>
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-1 leading-snug">
                                  {restName.join(' — ') || secId}
                                </div>
                              </td>
                              {shiftCols.map((col) => {
                                const cell = dayRows.find((s) => s.sectorZoneId === secId && s.shift === col.key);
                                if (!cell) return <td key={col.key} className="p-2.5 text-center text-xs text-slate-300">—</td>;
                                const isShort = cell.shortageInspectors > 0 || cell.shortagePatrols > 0;
                                const isSel = selectedShiftCell?.id === cell.id;
                                const loadPct = Math.min(100, Math.round((cell.demandScore / 80) * 100));
                                return (
                                  <td key={col.key} className="p-2 align-top">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedShiftCell(cell);
                                        setEditInspector(cell.assignedInspectorNames?.[0] || '');
                                        setEditPatrol(cell.assignedPatrolNames?.[0] || '');
                                        setEditRobot(cell.assignedRobotNames?.[0] || '');
                                      }}
                                      className={`w-full text-start p-2.5 rounded-xl border-s-4 transition-all cursor-pointer space-y-2 ${
                                        isShort
                                          ? 'border-s-rose-500 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80'
                                          : 'border-s-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/15 border border-slate-200/70 dark:border-slate-700/70 hover:border-[#0054A6]/50'
                                      } ${isSel ? 'ring-2 ring-[#0054A6]' : ''}`}
                                    >
                                      {/* Top row: Insp & Patrol ratio badges + Approved dot */}
                                      <div className="flex items-center justify-between gap-1.5">
                                        <div className="flex items-center gap-1 flex-wrap">
                                          {(cell.requiredInspectors > 0 || cell.assignedInspectors > 0) && (
                                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black font-mono ${cell.shortageInspectors > 0 ? 'bg-rose-600 text-white' : 'bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300'}`}>
                                              👤 {cell.assignedInspectors}/{cell.requiredInspectors}
                                            </span>
                                          )}
                                          {(cell.requiredPatrols > 0 || cell.assignedPatrols > 0) && (
                                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black font-mono ${cell.shortagePatrols > 0 ? 'bg-rose-600 text-white' : 'bg-slate-900/10 text-slate-800 dark:bg-slate-700 dark:text-slate-100'}`}>
                                              🚓 {cell.assignedPatrols}/{cell.requiredPatrols}
                                            </span>
                                          )}
                                          {((cell.requiredRobots || 0) > 0 || (cell.assignedRobots || 0) > 0) && (
                                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-black font-mono bg-emerald-600/12 text-emerald-700 dark:text-emerald-300">
                                              🤖 {cell.assignedRobots || 0}/{cell.requiredRobots || 0}
                                            </span>
                                          )}
                                        </div>
                                        <span className={`text-[9.5px] font-extrabold uppercase px-1.5 py-0.5 rounded ${cell.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                          {cell.status === 'approved' ? '✓ OK' : 'Draft'}
                                        </span>
                                      </div>

                                      {/* Assigned Inspector Names */}
                                      <div className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                        {cell.assignedInspectorNames?.length
                                          ? cell.assignedInspectorNames.join(', ')
                                          : (isAr ? 'بانتظار تعيين مفتش' : 'Unassigned')}
                                      </div>

                                      {/* Mini Demand Load Bar */}
                                      <div className="space-y-0.5">
                                        <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                                          <div
                                            className={`h-full rounded-full ${isShort ? 'bg-rose-500' : col.key.startsWith('Peak') ? 'bg-amber-500' : 'bg-[#0054A6]'}`}
                                            style={{ width: `${Math.max(15, loadPct)}%` }}
                                          />
                                        </div>
                                        <div className="flex justify-between text-[9.5px] font-mono text-slate-400">
                                          <span>{isAr ? `الجهد: ${cell.demandScore} د` : `Load: ${cell.demandScore}m`}</span>
                                          {isShort && <span className="text-rose-600 font-bold">⚠ Gap</span>}
                                        </div>
                                      </div>
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Selected Shift Cell Centered Modal Popup (Always Visible, Never Below Fold) */}
                  {selectedShiftCell && (
                    <div
                      className="fixed inset-0 z-[1300] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
                      onClick={() => setSelectedShiftCell(null)}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700"
                      >
                        <div className="bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] px-5 py-4 text-white flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[10.5px] font-bold uppercase tracking-wider text-sky-200">
                              {isAr ? 'تعديل تعيين الوردية' : 'Modify Shift Assignment'}
                            </div>
                            <div className="text-sm font-black mt-0.5">
                              {selectedShiftCell.date} · {selectedShiftCell.shift}
                            </div>
                            <div className="text-xs text-sky-100 mt-0.5">
                              {selectedShiftCell.sectorName} · Load {selectedShiftCell.demandScore}m
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedShiftCell(null)}
                            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 font-bold"
                          >
                            ✕
                          </button>
                        </div>

                        <div className="p-5 space-y-4 text-xs">
                          <div className="grid grid-cols-1 gap-3">
                            <label className="flex flex-col gap-1 font-bold text-slate-600 dark:text-slate-300">
                              <span>👤 {isAr ? 'المفتش المكلف' : 'Assigned Inspector'}</span>
                              <select
                                value={editInspector}
                                onChange={(e) => setEditInspector(e.target.value)}
                                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                              >
                                <option value="">{isAr ? '— غير معين —' : '— Unassigned —'}</option>
                                {(data?.resources?.inspectors || []).map((ins: any) => (
                                  <option key={ins.id} value={ins.name}>
                                    {ins.name} ({ins.zoneId || 'Any'})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1 font-bold text-slate-600 dark:text-slate-300">
                              <span>🚓 {isAr ? 'الدورية الذكية' : 'Assigned Patrol Vehicle'}</span>
                              <select
                                value={editPatrol}
                                onChange={(e) => setEditPatrol(e.target.value)}
                                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                              >
                                <option value="">{isAr ? '— بدون دورية —' : '— None —'}</option>
                                {(data?.resources?.patrols || []).map((pat: any) => (
                                  <option key={pat.id} value={pat.name || pat.id}>
                                    {pat.name || pat.id} ({pat.zoneId || 'Any'})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1 font-bold text-slate-600 dark:text-slate-300">
                              <span>🤖 {isAr ? 'الروبوت الميداني' : 'Assigned Robot'}</span>
                              <select
                                value={editRobot}
                                onChange={(e) => setEditRobot(e.target.value)}
                                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                              >
                                <option value="">{isAr ? '— بدون روبوت —' : '— None —'}</option>
                                {(data?.resources?.robots || []).map((rob: any) => (
                                  <option key={rob.id} value={rob.name || rob.id}>
                                    {rob.name || rob.id} ({rob.zoneId || 'Any'})
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await authFetch(`/api/hub/coverage/schedules/${encodeURIComponent(selectedShiftCell.id)}`, { method: "DELETE" });
                                const j = await r.json().catch(() => ({ ok: false }));
                                if (j.ok) {
                                  setSelectedShiftCell(null);
                                  notify(isAr ? "تم إلغاء الوردية وحذف التكليف" : "Shift cancelled & removed");
                                  loadOverview();
                                }
                              }}
                              className="h-10 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold cursor-pointer"
                            >
                              {isAr ? "إلغاء الوردية" : "Cancel Shift"}
                            </button>
                            <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedShiftCell(null)}
                              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold cursor-pointer"
                            >
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await authFetch('/api/hub/coverage/assign-optimal', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ zoneId: selectedShiftCell.sectorZoneId, reason: 'overdue_cycle' }),
                                });
                                const j = await r.json();
                                if (j.ok) {
                                  setSelectedShiftCell(null);
                                  setApprovePopup({
                                    title: isAr ? 'تم إرسال تنبيه المهمة' : 'Live Task Alert Dispatched',
                                    message: isAr
                                      ? `تم إرسال تنبيه مباشر إلى ${j.task.assignedResourceName} لبدء مسح المواقف.`
                                      : `Alerted task dispatched live to ${j.task.assignedResourceName} to begin slot scanning.`,
                                    count: 1,
                                  });
                                  loadOverview();
                                }
                              }}
                              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{isAr ? 'إرسال تنبيه فوري' : 'Send Live Alert'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await authFetch(`/api/hub/coverage/schedules/${encodeURIComponent(selectedShiftCell.id)}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    assignedInspectorNames: editInspector ? [editInspector] : [],
                                    assignedPatrolNames: editPatrol ? [editPatrol] : [],
                                    assignedRobotNames: editRobot ? [editRobot] : [],
                                    status: 'approved',
                                  }),
                                });
                                const j = await r.json();
                                if (j.ok) {
                                  setSelectedShiftCell(null);
                                  setApprovePopup({
                                    title: isAr ? 'تم تحديث واعتماد الوردية' : 'Shift Assignment Saved & Scheduled',
                                    message: isAr
                                      ? `تم تحديث وتكليف (${[editInspector, editPatrol, editRobot].filter(Boolean).join(' · ') || 'الأصول'}) وإرسال إشعار المهمة بنجاح.`
                                      : `Updated assignment for (${[editInspector, editPatrol, editRobot].filter(Boolean).join(' · ') || 'selected assets'}) and pushed the scheduled task live.`,
                                    count: 1,
                                  });
                                  loadOverview();
                                }
                              }}
                              className="h-10 px-5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isAr ? 'حفظ واعتماد' : 'Save & Approve'}</span>
                            </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Confirmation Popup Modal after Approving / Scheduling All Assets */}
                  {approvePopup && (
                    <div
                      className="fixed inset-0 z-[1350] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
                      onClick={() => setApprovePopup(null)}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 shadow-2xl p-6 text-center space-y-4 border border-emerald-200/80 dark:border-emerald-800/60"
                      >
                        <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                          <CheckCircle2 className="w-8 h-8" />
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-base font-black text-[#0F2942] dark:text-white">
                            {approvePopup.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {approvePopup.message}
                          </p>
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-extrabold mt-1">
                            ✓ {approvePopup.count} {isAr ? 'وردية / مهمة مجدولة' : 'shift(s) / task(s) scheduled'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setApprovePopup(null)}
                          className="w-full h-10 rounded-xl bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white text-xs font-extrabold cursor-pointer"
                        >
                          {isAr ? 'حسناً' : 'Done'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </motion.div>
        )}

        {/* ============== TAB 3: ROUTE OPTIMIZER ============== */}
        {tab === 'routes' && (
          <motion.div key="routes" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3.5">
            {(data?.routes || []).map((rt: any) => (
              <div key={rt.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-[#0F2942] dark:text-white flex items-center gap-2">
                      <Navigation className="w-4 h-4 text-[#0054A6]" />
                      <span>{rt.resourceName}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 uppercase">{rt.resourceKind}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {rt.totalDistanceKm} km · ~{rt.estimatedMinutes} min · Planned vs Actual: {rt.plannedCompletionPct}% / {rt.actualCompletionPct}%
                    </div>
                  </div>
                  {rt.status !== 'approved' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/hub/coverage/routes/${rt.id}/approve`, { method: 'POST' });
                        notify(isAr ? 'تم اعتماد المسار' : 'Route approved');
                        loadOverview();
                      }}
                      className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'اعتماد المسار' : 'Approve Route'}
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10.5px] font-bold uppercase">Approved</span>
                  )}
                </div>

                {/* Animated Ordered Stop Stepper */}
                <div className="flex flex-wrap items-center gap-2">
                  {(rt.stops || []).map((st: any) => (
                    <div key={`${rt.id}-${st.order}`} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs flex items-center gap-2">
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] font-black text-white ${st.completed ? 'bg-emerald-500' : 'bg-[#0054A6]'}`}>
                        {st.order}
                      </span>
                      <div>
                        <div className="font-bold">{st.zoneCode} ({st.bayCount} bays)</div>
                        <div className="text-[10px] text-slate-500">{st.distanceKm} km · {st.etaMin}m · {st.reason}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        )}

        {/* ============== TAB 4: MULTI-STOREY HIERARCHY & CAMERAS ============== */}
        {tab === 'hierarchy' && (
          <motion.div key="hierarchy" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3.5">
            {(data?.hierarchy || []).map((fac: any) => (
              <div key={fac.facilityId} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-black text-[#0F2942] dark:text-white">
                    <Building2 className="w-4 h-4 text-[#0054A6]" />
                    <span>{fac.code} — {fac.facilityName}</span>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 uppercase">
                    {fac.environment.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {fac.floors.map((fl: any) => (
                    <div key={fl.floorId} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span>Floor {fl.name}</span>
                        <span className="font-mono text-[#0054A6]">{fl.coveragePct}%</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {fl.completed}/{fl.totalBays} bays verified · {fl.gaps} gaps
                      </div>
                      {fl.gateOnlyWarning && !fl.internalVerified && (
                        <div className="text-[10px] font-bold text-amber-700">
                          {isAr ? 'مراقبة البوابة ≠ تغطية داخلية كاملة' : 'Gate camera ≠ internal coverage'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        )}

        {/* ============== TAB 5: EXPLAINABLE AI RECOMMENDATIONS ============== */}
        {tab === 'ai' && (
          <motion.div key="ai" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
            {(data?.recommendations || []).map((rec: any) => (
              <div key={rec.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${rec.severity === 'critical' ? 'bg-rose-100 text-rose-700' : rec.severity === 'high' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-[#0054A6]'}`}>
                      {rec.severity}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">Confidence {rec.confidencePct}% · {rec.expectedImpact}</span>
                  </div>
                  <div className="text-sm font-black text-slate-900 dark:text-white">{isAr ? rec.titleAr : rec.titleEn}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{isAr ? rec.rationaleAr : rec.rationaleEn}</p>
                </div>
                {rec.status === 'pending' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/hub/coverage/recommendations/${rec.id}/action`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'apply' }),
                        });
                        notify(isAr ? 'تم تطبيق التوصية' : 'Recommendation applied');
                        loadOverview();
                      }}
                      className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'تطبيق' : 'Apply'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/hub/coverage/recommendations/${rec.id}/action`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'dismiss' }),
                        });
                        loadOverview();
                      }}
                      className="h-8 px-3 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'تجاهل' : 'Dismiss'}
                    </button>
                  </div>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">{rec.status}</span>
                )}
              </div>
            ))}
          </motion.div>
        )}

        {/* ============== TAB 6: POLICY & CONFIG ============== */}
        {tab === 'config' && (
          <motion.div key="config" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="text-sm font-black text-[#0F2942] dark:text-white">
              {isAr ? 'إعدادات دورات التغطية والموارد (بدون تعديل الكود)' : 'Live Configurable Coverage Policies (No Code Changes)'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1 font-bold">
                <span>{isAr ? 'دورة المسح (دقائق)' : 'Cycle (minutes)'}</span>
                <input type="number" value={cfgCycle} onChange={(e) => setCfgCycle(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border font-mono" />
              </label>
              <label className="space-y-1 font-bold">
                <span>{isAr ? 'مستهدف التغطية %' : 'Target Coverage %'}</span>
                <input type="number" value={cfgTarget} onChange={(e) => setCfgTarget(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border font-mono" />
              </label>
              <label className="space-y-1 font-bold">
                <span>{isAr ? 'مدة الوردية (ساعات)' : 'Shift Hours'}</span>
                <input type="number" value={cfgShiftH} onChange={(e) => setCfgShiftH(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border font-mono" />
              </label>
              <label className="space-y-1 font-bold">
                <span>{isAr ? 'أقصى مواقف / مفتش' : 'Max Bays / Inspector'}</span>
                <input type="number" value={cfgMaxInsp} onChange={(e) => setCfgMaxInsp(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border font-mono" />
              </label>
              <label className="space-y-1 font-bold">
                <span>{isAr ? 'أقصى مواقف / دورية' : 'Max Bays / Patrol'}</span>
                <input type="number" value={cfgMaxPat} onChange={(e) => setCfgMaxPat(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border font-mono" />
              </label>
            </div>
            <button
              type="button"
              onClick={async () => {
                const r = await authFetch('/api/hub/coverage/config', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    cycleMinutes: cfgCycle,
                    targetCoveragePct: cfgTarget,
                    shiftHours: cfgShiftH,
                    maxBaysPerInspectorPerCycle: cfgMaxInsp,
                    maxBaysPerPatrolPerCycle: cfgMaxPat,
                  }),
                });
                const j = await r.json();
                if (j.ok) { notify(isAr ? 'تم حفظ الإعدادات وتحديث المحرك' : 'Coverage policy saved & recalculated'); loadOverview(); }
              }}
              className="h-9 px-5 rounded-xl bg-[#0F2942] text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? 'حفظ السياسة' : 'Save Policy'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
