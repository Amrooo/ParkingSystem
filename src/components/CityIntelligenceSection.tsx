import React from 'react';
import { Flame, TrendingDown, TrendingUp } from 'lucide-react';
import type { CityIntelligenceSummary } from '../types/parkingHub';
import { type Language } from '../i18n/translations';

interface CityIntelligenceSectionProps {
  intelligence?: CityIntelligenceSummary;
  lang: Language;
  onFocusZone?: (zoneId: string) => void;
}

function heatCellClass(pct: number): string {
  if (pct >= 90) return 'bg-rose-600 text-white';
  if (pct >= 75) return 'bg-amber-500 text-white';
  if (pct >= 55) return 'bg-sky-500 text-white';
  if (pct >= 30) return 'bg-sky-200 dark:bg-sky-900/70 text-sky-950 dark:text-sky-100';
  return 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400';
}

export function CityIntelligenceSection({
  intelligence,
  lang,
  onFocusZone,
}: CityIntelligenceSectionProps) {
  if (!intelligence) return null;
  const isAr = lang === 'ar';

  // 24-hour forecast SVG coordinates
  const w = 540;
  const h = 150;
  const px = 30;
  const py = 16;
  const iw = w - px * 2;
  const ih = h - py * 2;

  const predPath = intelligence.forecast24h
    .map((pt, i) => {
      const x = px + (i / Math.max(1, intelligence.forecast24h.length - 1)) * iw;
      const y = py + ih - (pt.predictedOccupancyPct / 100) * ih;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const histPath = intelligence.forecast24h
    .map((pt, i) => {
      const x = px + (i / Math.max(1, intelligence.forecast24h.length - 1)) * iw;
      const y = py + ih - (pt.historicalAvgPct / 100) * ih;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-4">
      {/* Row 1: 7x24 Demand Heatmap + 24h Occupancy Forecast */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* 7x24 Weekday x Hour Demand Heatmap */}
        <div className="xl:col-span-7 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
              {isAr ? 'خريطة الطلب (7 أيام × 24 ساعة)' : 'Demand Heatmap · 7d × 24h'}
            </h3>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              <span>&lt;30%</span>
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-sky-500" />
              <span>55%</span>
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-500" />
              <span>75%</span>
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-rose-600" />
              <span>90%+</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="grid grid-cols-[34px_repeat(24,minmax(0,1fr))] gap-0.5 text-[9px] font-mono text-slate-400 text-center">
              <span />
              {Array.from({ length: 24 }, (_, hr) => (
                <span key={hr}>{hr % 3 === 0 ? String(hr).padStart(2, '0') : ''}</span>
              ))}
            </div>
            {intelligence.heatmap.map((row) => (
              <div
                key={row.day}
                className="grid grid-cols-[34px_repeat(24,minmax(0,1fr))] gap-0.5 items-center"
              >
                <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                  {row.day}
                </span>
                {row.hours.map((cell) => (
                  <div
                    key={cell.hour}
                    title={`${row.day} ${String(cell.hour).padStart(2, '0')}:00 — ${cell.occupancyPct}%`}
                    className={`h-4 rounded-[3px] transition-opacity hover:opacity-80 ${heatCellClass(
                      cell.occupancyPct
                    )}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* 24-Hour Blended Occupancy Forecast */}
        <div className="xl:col-span-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
              {isAr ? 'توقعات الإشغال خلال 24 ساعة' : '24h Occupancy Forecast'}
            </h3>
            <div className="flex items-center gap-3 text-[10px] font-mono text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-[#0054A6] inline-block" />
                <span>Predicted</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-slate-400 inline-block" />
                <span>Baseline</span>
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
            {[25, 50, 75, 100].map((pct) => {
              const y = py + ih - (pct / 100) * ih;
              return (
                <g key={pct}>
                  <line
                    x1={px}
                    y1={y}
                    x2={px + iw}
                    y2={y}
                    stroke="rgba(148,163,184,0.18)"
                    strokeWidth="1"
                  />
                  <text
                    x={px - 5}
                    y={y + 3}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}
            <path d={histPath} fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4 3" />
            <path d={predPath} fill="none" stroke="#0054A6" strokeWidth="2.4" />
            {intelligence.forecast24h.map((pt, i) => {
              if (i % 4 !== 0 && i !== intelligence.forecast24h.length - 1) return null;
              const x = px + (i / Math.max(1, intelligence.forecast24h.length - 1)) * iw;
              return (
                <text
                  key={pt.hourLabel}
                  x={x}
                  y={h - 2}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.hourLabel}
                </text>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Row 2: Revenue Leakage + Dynamic Pricing + Enforcement Hotspots */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Revenue Leakage */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                {isAr ? 'تسرب الإيرادات التقديري' : 'Revenue Leakage'}
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                AED {intelligence.totalDailyLeakageAed.toLocaleString()}
                <span className="text-xs font-semibold text-slate-400"> /day</span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 font-mono text-[10.5px] font-bold tabular-nums">
              AED {Math.round(intelligence.monthlyProjectedLeakageAed / 1000)}k /mo
            </span>
          </div>

          <div className="space-y-1.5">
            {intelligence.revenueLeakageByZone.slice(0, 5).map((z) => (
              <button
                key={z.zoneId}
                type="button"
                onClick={() => onFocusZone?.(z.zoneId)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800/80 text-xs transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[10.5px] font-extrabold text-[#0054A6] dark:text-sky-400">
                    {z.zoneCode}
                  </span>
                  <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                    {z.zoneName}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                  AED {z.estimatedDailyLeakageAed}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Pricing Recommendations */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'توصيات التسعير الديناميكي' : 'Dynamic Pricing Signals'}
            </h3>
            <span className="font-mono text-[10.5px] font-bold text-slate-400">
              {intelligence.pricingRecommendations.length} zones
            </span>
          </div>

          {intelligence.pricingRecommendations.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {isAr ? 'جميع المناطق ضمن النطاق المتوازن' : 'All zones balanced (40%–88%)'}
            </div>
          ) : (
            <div className="space-y-2">
              {intelligence.pricingRecommendations.slice(0, 5).map((rec) => {
                const up = rec.direction === 'increase';
                return (
                  <div
                    key={rec.zoneId}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-slate-200/75 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/75 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10.5px] font-extrabold text-slate-900 dark:text-white">
                          {rec.zoneCode}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {rec.occupancyPct}% occ
                        </span>
                      </div>
                      <div className="font-mono text-[10.5px] text-slate-500 tabular-nums mt-0.5">
                        {rec.currentPeakAed} → {rec.suggestedPeakAed} AED/h
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-mono text-[10.5px] font-extrabold shrink-0 ${
                        up
                          ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      <span>{rec.deltaLabel}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Enforcement Hotspots */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span>{isAr ? 'بؤر التفتيش والمخالفات' : 'Enforcement Hotspots'}</span>
            </h3>
            <span className="font-mono text-[10.5px] font-bold text-slate-400">
              {isAr ? 'حسب المنطقة' : 'By Zone'}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <table className="w-full table-fixed text-start border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-[10px] font-bold uppercase text-slate-500">
                  <th className="py-1.5 px-2.5 text-start w-[44%]">Zone</th>
                  <th className="py-1.5 px-2 text-end w-[18%]">Cases</th>
                  <th className="py-1.5 px-2 text-end w-[18%]">Open</th>
                  <th className="py-1.5 px-2.5 text-end w-[20%]">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800 font-mono tabular-nums">
                {intelligence.enforcementHotspots.map((hs) => (
                  <tr
                    key={hs.zoneId}
                    onClick={() => onFocusZone?.(hs.zoneId)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <td className="py-1.5 px-2.5 font-sans font-bold text-slate-800 dark:text-slate-100 truncate">
                      {hs.zoneCode}
                    </td>
                    <td className="py-1.5 px-2 text-end font-bold text-slate-900 dark:text-white">
                      {hs.totalCases}
                    </td>
                    <td className="py-1.5 px-2 text-end text-amber-600 dark:text-amber-400 font-bold">
                      {hs.pendingCases}
                    </td>
                    <td className="py-1.5 px-2.5 text-end text-rose-600 dark:text-rose-400 font-bold">
                      {hs.violationRatePct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
