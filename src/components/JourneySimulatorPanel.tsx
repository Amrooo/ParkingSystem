import React, { useState } from 'react';
import { CheckCircle2, CreditCard, FileText, Play, Sparkles } from 'lucide-react';
import type { JourneyRunResult, ParkingZone } from '../types/parkingHub';
import { authFetch } from '../utils/authClient';

interface JourneySimulatorPanelProps {
  zones: ParkingZone[];
  onRefreshState: () => void;
  onOpenCase?: (caseId: string) => void;
}

const SCENARIO_OPTIONS: Array<{
  id: JourneyRunResult['scenario'];
  label: string;
  desc: string;
}> = [
  { id: 'unpaid', label: 'Unpaid (2-Shot)', desc: '0m capture → 10m recheck → confirmed AED 200 fine' },
  { id: 'paid', label: 'Paid in Grace', desc: '0m capture → driver pays → auto-closed' },
  { id: 'left', label: 'Departed Early', desc: '0m capture → bay vacant at 10m → closed' },
  { id: 'pod_misuse', label: 'POD Misuse', desc: '0m direct citation (AED 1,000 · no grace)' },
  { id: 'multi_slot', label: 'Multi-Slot (2 Bays)', desc: '0m direct citation (AED 500 · 2 bays)' },
  { id: 'restricted_zone', label: 'Restricted Zone', desc: '0m direct citation (no grace)' },
];

const EMIRATE_OPTIONS = ['AD', 'DXB', 'SHJ', 'AJM', 'RAK', 'FUJ', 'UAQ'] as const;

export const JourneySimulatorPanel: React.FC<JourneySimulatorPanelProps> = ({
  zones,
  onRefreshState,
  onOpenCase,
}) => {
  const [scenario, setScenario] = useState<JourneyRunResult['scenario']>('unpaid');
  const [zoneId, setZoneId] = useState(zones[0]?.id || 'PZ_K11');
  const [emirate, setEmirate] = useState<(typeof EMIRATE_OPTIONS)[number]>('AD');
  const [plateCode, setPlateCode] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [running, setRunning] = useState(false);
  const [paying, setPaying] = useState(false);
  const [journey, setJourney] = useState<JourneyRunResult | null>(null);
  const [showFullLog, setShowFullLog] = useState(false);
  const [paidMessage, setPaidMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const composedPlate = plateNumber.trim()
    ? `${emirate} ${plateCode.trim() || '5'} ${plateNumber.trim()}`.replace(/\s+/g, ' ').toUpperCase()
    : undefined;

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    setPaidMessage(null);
    try {
      const res = await authFetch('/api/hub/journey/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario,
          zoneId,
          plate: composedPlate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Journey run failed');
      setJourney(data.journey);
      setShowFullLog(false);
      onRefreshState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute journey');
    } finally {
      setRunning(false);
    }
  };

  const handleCloseWithDriverPayment = async () => {
    if (!journey?.caseId) return;
    setPaying(true);
    setError(null);
    try {
      const res = await fetch('/api/driver/pay-fine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId: journey.caseId, paymentMethod: 'Apple Pay' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment failed');
      setPaidMessage(
        `Driver settled ${journey.caseId} · Ref ${data.receipt?.referenceCode} (AED ${data.receipt?.totalAed})`
      );
      setJourney((prev) => (prev ? { ...prev, canPayFine: false } : prev));
      onRefreshState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle fine');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              End-to-End Live Journey Evaluator
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Run one real vehicle through Capture → ANPR → Re-Check Request → Payment Check → Citation → Driver Settlement
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRun}
          disabled={running}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          {running ? 'Executing...' : 'Run Live Scenario'}
        </button>
      </div>

      {/* Controls */}
      <div className="mt-4 grid gap-3 md:grid-cols-12">
        <div className="md:col-span-4">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Scenario
          </label>
          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value as JourneyRunResult['scenario'])}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            {SCENARIO_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Target Zone
          </label>
          <select
            value={zoneId}
            onChange={(e) => setZoneId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} · {z.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-5">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            UAE Plate (Emirate · Code · Number — Optional)
          </label>
          <div className="grid grid-cols-12 gap-1.5" dir="ltr">
            <select
              aria-label="Emirate"
              value={emirate}
              onChange={(e) => setEmirate(e.target.value as (typeof EMIRATE_OPTIONS)[number])}
              className="col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 font-mono text-xs font-bold text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {EMIRATE_OPTIONS.map((em) => (
                <option key={em} value={em}>
                  {em}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={3}
              value={plateCode}
              onChange={(e) => setPlateCode(e.target.value.toUpperCase())}
              placeholder="Code (7)"
              className="col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs uppercase text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="text"
              maxLength={7}
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase())}
              placeholder="Auto / e.g. 48213"
              className="col-span-6 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs uppercase text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </div>
      )}

      {journey && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-white dark:bg-slate-100 dark:text-slate-900">
                {journey.plate}
              </span>
              <span>{journey.zoneCode}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {journey.secondarySpaceId
                  ? `Bays ${journey.spaceId} + ${journey.secondarySpaceId}`
                  : `Bay ${journey.spaceId}`}
              </span>
              <span className="text-slate-400">·</span>
              <span className="uppercase text-indigo-600 dark:text-indigo-400">
                {journey.scenario.replace('_', ' ')}
              </span>
              {typeof journey.fineAed === 'number' && journey.fineAed > 0 && (
                <span className="rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  AED {journey.fineAed}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFullLog((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                {showFullLog ? 'Hide Verification Log' : 'Full Verification Log'}
              </button>
              {journey.caseId && onOpenCase && (
                <button
                  type="button"
                  onClick={() => onOpenCase(journey.caseId!)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  Inspect {journey.caseId}
                </button>
              )}
              {journey.canPayFine && journey.caseId && (
                <button
                  type="button"
                  onClick={handleCloseWithDriverPayment}
                  disabled={paying}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  {paying ? 'Settling...' : 'Driver Pays Fine'}
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            {journey.steps.map((st) => (
              <div
                key={st.step}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {st.step}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{st.title}</div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{st.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {showFullLog && (
            <div className="mt-3 rounded-xl border border-indigo-200/80 bg-white p-3.5 text-xs dark:border-indigo-900/50 dark:bg-slate-900 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                <span className="font-bold text-slate-900 dark:text-white">
                  Full Verification Audit Trail ({journey.steps.length} events)
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {journey.caseId ? `Case: ${journey.caseId}` : 'No Citation Issued'} ·{' '}
                  {journey.secondarySpaceId
                    ? `Bays: ${journey.spaceId}, ${journey.secondarySpaceId}`
                    : `Bay: ${journey.spaceId}`}
                </span>
              </div>
              <ol className="space-y-1.5 font-mono text-[11px]">
                {journey.steps.map((st) => (
                  <li key={`log-${st.step}`} className="flex items-start justify-between gap-3">
                    <span className="text-slate-700 dark:text-slate-200">
                      [{String(st.step).padStart(2, '0')}] {st.title} — {st.detail}
                    </span>
                    <span className="shrink-0 text-slate-400">
                      {new Date(st.timestamp).toLocaleTimeString()}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {paidMessage && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {paidMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
