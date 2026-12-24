import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Mic,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import type { Language } from '../i18n/translations';

interface SmartOpsIntelligenceViewProps {
  lang?: Language;
}

export const SmartOpsIntelligenceView: React.FC<SmartOpsIntelligenceViewProps> = ({ lang = 'en' }) => {
  const isAr = lang === 'ar';
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Copilot state
  const [question, setQuestion] = useState('');
  const [copilotHistory, setCopilotHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [asking, setAsking] = useState(false);

  // Dynamic Pricing Simulator state
  const [pricePct, setPricePct] = useState(0);
  const [simResult, setSimResult] = useState<any>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const r = await authFetch('/api/hub/ops/intelligence');
      const j = await r.json();
      if (j.ok) setData(j);
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      authFetch('/api/hub/ops/pricing-simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceChangePct: pricePct }),
      })
        .then((r) => r.json())
        .then((j) => j.ok && setSimResult(j))
        .catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [pricePct]);

  const askCopilot = async (customQ?: string) => {
    const q = (customQ ?? question).trim();
    if (!q) return;
    setAsking(true);
    try {
      const r = await authFetch('/api/hub/ops/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, lang: isAr ? 'ar' : 'en' }),
      });
      const j = await r.json();
      if (j.ok) {
        setCopilotHistory((prev) => [{ q, a: j.answer }, ...prev].slice(0, 5));
        if (!customQ) setQuestion('');
      }
    } finally {
      setAsking(false);
    }
  };

  const startVoiceInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      notify(isAr ? 'الإدخال الصوتي غير مدعوم في هذا المتصفح' : 'Voice input not supported in this browser');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = isAr ? 'ar-AE' : 'en-AE';
    rec.onresult = (e: any) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setQuestion(spoken);
        askCopilot(spoken);
      }
    };
    rec.start();
  };

  const resolveAnpr = async (caseId: string, action: 'verify' | 'reject') => {
    const r = await authFetch(`/api/hub/ops/anpr-review/${encodeURIComponent(caseId)}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const j = await r.json();
    if (j.ok) {
      notify(action === 'verify' ? (isAr ? 'تم تأكيد اللوحة' : 'Plate verified') : (isAr ? 'تم رفض القراءة' : 'Read rejected'));
      loadData();
    }
  };

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-sm font-bold text-slate-500">
        {isAr ? 'جارٍ تحميل ذكاء العمليات...' : 'Loading Smart Operations Intelligence...'}
      </div>
    );
  }

  const k = data?.kpis || {};

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-[#0F2942] dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#0054A6]" />
            <span>{isAr ? 'العمليات الذكية والتنبؤية (SaaedAI)' : 'Smart Operations & Predictive Intelligence'}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'توقعات الإشغال، خريطة مخاطر المخالفات، جودة ANPR، تسرب الإيرادات ومساعد العمليات'
              : 'Occupancy forecasting, violation risk heatmap, ANPR quality, revenue leakage & 0-token Ops Copilot'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/hub/ops/revenue-export.csv"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصدير CSV' : 'Export Revenue CSV'}</span>
          </a>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: isAr ? 'دقة ANPR' : 'ANPR Accuracy', val: `${k.anprAccuracyPct ?? 0}%`, tone: 'text-emerald-600' },
          { label: isAr ? 'الالتزام بالدفع' : 'Paid Compliance', val: `${k.paidCompliancePct ?? 0}%`, tone: 'text-[#0054A6]' },
          { label: isAr ? 'تسرب الإيراد' : 'Leakage Risk', val: `AED ${k.leakageLossAed ?? 0}`, tone: 'text-rose-600' },
          { label: isAr ? 'الإيراد اليومي المتوقع' : 'Est. Daily Revenue', val: `AED ${k.estDailyRevenueAed ?? 0}`, tone: 'text-slate-900 dark:text-white' },
          { label: isAr ? 'إيراد / موقف / يوم' : 'Rev / Bay / Day', val: `AED ${k.revenuePerBayDay ?? 0}`, tone: 'text-indigo-600' },
          { label: isAr ? 'نسبة الاعتراضات' : 'Dispute Rate', val: `${k.disputeRatePct ?? 0}%`, tone: 'text-amber-600' },
        ].map((card) => (
          <div key={card.label} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <div className="text-[11px] font-bold text-slate-500">{card.label}</div>
            <div className={`text-lg font-black font-mono mt-1 ${card.tone}`}>{card.val}</div>
          </div>
        ))}
      </div>

      {/* SaaedAI Ops Copilot (0-Token Grounded Q&A + Voice Input) */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0F2942] via-[#0B3B6B] to-[#0054A6] text-white shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Bot className="w-5 h-5 text-sky-300" />
            <span>{isAr ? 'مساعد ساعد للعمليات (SaaedAI Copilot)' : 'SaaedAI Ops Copilot (0-Token Live Data)'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              isAr ? 'لماذا انخفضت الإيرادات؟' : 'Why is revenue down?',
              isAr ? 'ما هي أعلى منطقة خطورة؟' : 'Highest risk zone?',
              isAr ? 'كم عدد الحالات المفتوحة؟' : 'Open cases count?',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => askCopilot(chip)}
                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-bold cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askCopilot();
          }}
          className="flex items-center gap-2"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={isAr ? 'اسأل عن الإيرادات، التسرب، المخاطر، أو الحالات...' : 'Ask: why is revenue down, highest risk zone, open cases...'}
            className="flex-1 h-10 px-3.5 rounded-xl bg-white/15 placeholder:text-sky-200/80 text-white text-xs font-medium border border-white/20 outline-none"
          />
          <button
            type="button"
            onClick={startVoiceInput}
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            title="Voice Input"
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            type="submit"
            disabled={asking}
            className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isAr ? 'اسأل' : 'Ask'}</span>
          </button>
        </form>
        {copilotHistory.length > 0 && (
          <div className="space-y-2 max-h-40 overflow-y-auto pt-1">
            {copilotHistory.map((item, i) => (
              <div key={i} className="p-2.5 rounded-xl bg-white/10 text-xs space-y-1">
                <div className="font-bold text-sky-200">Q: {item.q}</div>
                <div className="text-white/95">{item.a}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Grid: Predictive Heatmap + Occupancy Forecasts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Predictive Enforcement Heatmap */}
        <div className="xl:col-span-7 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
            <Flame className="w-4 h-4 text-rose-500" />
            <span>{isAr ? 'خريطة مخاطر المخالفات وتوقعات الإشغال (30 / 60 / 120 دقيقة)' : 'Violation Risk Heatmap & Occupancy Predictions (30 / 60 / 120m)'}</span>
          </div>
          <div className="space-y-2.5">
            {(data?.zones || []).map((z: any) => (
              <div key={z.zoneId} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {z.code} — {z.name}
                    </div>
                    <div className="text-[11px] text-slate-500">{z.recommendedAction}</div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      z.riskTier === 'high'
                        ? 'bg-rose-100 text-rose-700'
                        : z.riskTier === 'medium'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    Risk {z.violationRisk}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-[10.5px] font-mono">
                  <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-center">
                    <div className="text-slate-400">Now</div>
                    <div className="font-black">{z.occupancyPct}%</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-center">
                    <div className="text-slate-400">+30m</div>
                    <div className="font-black text-[#0054A6]">{z.predictions.in30MinPct}%</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-center">
                    <div className="text-slate-400">+60m</div>
                    <div className="font-black text-[#0054A6]">{z.predictions.in60MinPct}%</div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-center">
                    <div className="text-slate-400">+120m</div>
                    <div className="font-black text-indigo-600">{z.predictions.in120MinPct}%</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                  <span>{isAr ? `أفضل موقف شاغر: ${z.bestBayCode || '—'}` : `Best Free Bay: ${z.bestBayCode || 'Full'}`}</span>
                  <span className="font-mono font-bold text-rose-600">
                    {isAr ? `تسرب: ${z.leakageLossAed} د.إ` : `Leakage: AED ${z.leakageLossAed}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dynamic Pricing Simulator + 7-Day Forecast */}
        <div className="xl:col-span-5 space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
              <Sliders className="w-4 h-4 text-indigo-600" />
              <span>{isAr ? 'محاكي التسعير الديناميكي' : 'Dynamic Pricing Simulator'}</span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span>{isAr ? 'تعديل تعرفة الذروة' : 'Peak Tariff Adjustment'}</span>
                <span className="font-mono text-[#0054A6]">{pricePct > 0 ? `+${pricePct}%` : `${pricePct}%`}</span>
              </div>
              <input
                type="range"
                min={-30}
                max={60}
                step={5}
                value={pricePct}
                onChange={(e) => setPricePct(Number(e.target.value))}
                className="w-full accent-[#0054A6]"
              />
            </div>
            {simResult && (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-[10px] text-slate-500">{isAr ? 'الإيراد المتوقع' : 'Projected Rev / Day'}</div>
                  <div className="text-base font-black font-mono text-emerald-600">AED {simResult.projectedRevenueAed}</div>
                  <div className="text-[10px] font-bold text-slate-500">
                    Δ {simResult.revenueDeltaAed >= 0 ? `+${simResult.revenueDeltaAed}` : simResult.revenueDeltaAed} AED
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-[10px] text-slate-500">{isAr ? 'الإشغال المتوقع' : 'Projected Occupancy'}</div>
                  <div className="text-base font-black font-mono text-[#0054A6]">{simResult.projectedOccupancyPct}%</div>
                  <div className="text-[10px] font-bold text-slate-500">Base: {simResult.baseOccupancyPct}%</div>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>{isAr ? 'توقعات 7 أيام قادمة' : '7-Day Revenue Forecast'}</span>
            </div>
            <div className="space-y-1.5">
              {(data?.forecast7d || []).map((d: any) => (
                <div key={d.day} className="flex items-center justify-between text-xs">
                  <span className="font-bold w-12">{d.day}</span>
                  <div className="flex-1 mx-2 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#0054A6] to-emerald-500" style={{ width: `${d.projectedOccupancyPct}%` }} />
                  </div>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200 w-24 text-end">AED {d.projectedRevenueAed}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: ANPR Review Queue + 7 Emirates Quality + Shift Plan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
            <Camera className="w-4 h-4 text-[#0054A6]" />
            <span>{isAr ? 'مراجعة قراءات ANPR منخفضة الثقة' : 'ANPR Low-Confidence Human Review Queue'}</span>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(data?.anpr?.reviewQueue || []).map((item: any) => (
              <div key={item.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-mono font-black">{item.plate} · {item.bayCode}</div>
                  <div className="text-[10.5px] text-slate-500">{item.zoneId} · Confidence {item.confidencePct}%</div>
                </div>
                {item.status === 'needs_review' ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => resolveAnpr(item.id, 'verify')}
                      className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      title="Verify"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveAnpr(item.id, 'reject')}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                      title="Reject"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">{item.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
            <Clock className="w-4 h-4 text-amber-500" />
            <span>{isAr ? 'خطة الورديات المقترحة وجودة الإمارات السبع' : 'Demand Shift Plan & 7-Emirate ANPR'}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(data?.anpr?.emirates || []).map((em: any) => (
              <div key={em.emirate} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-center text-[10.5px]">
                <div className="font-mono font-black">{em.emirate}</div>
                <div className="text-emerald-600 font-bold">{em.avgConfidencePct}%</div>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 pt-1">
            {(data?.shiftPlan || []).map((sp: any) => (
              <div key={sp.shift} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-800">
                <span className="font-bold">{sp.shift}</span>
                <span className="font-mono text-[#0054A6] font-bold">
                  {sp.recommendedInspectors} insp. → {sp.focusZone}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
