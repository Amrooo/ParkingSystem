import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ParkingHubState, PlateStatusResult } from '../types/parkingHub';
import { UaeLicensePlate } from './UaePlateAndDossier';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

interface PaidPlatesRegisterTabProps {
  state: ParkingHubState;
  lang: Language;
  operatorName: string;
  onRefreshState?: () => Promise<void>;
}

export function PaidPlatesRegisterTab({
  state,
  lang,
  operatorName,
  onRefreshState,
}: PaidPlatesRegisterTabProps) {
  const isAr = lang === 'ar';
  const paidPlates = state.paidPlates || [];

  // Unified PlateStatus Live Check
  const [checkPlate, setCheckPlate] = useState('');
  const [checkZone, setCheckZone] = useState(state.zones[0]?.id || 'PZ_A1');
  const [checkSpaceType, setCheckSpaceType] = useState<'Standard' | 'POD' | 'EV' | 'Restricted'>('Standard');
  const [checking, setChecking] = useState(false);
  const [verdict, setVerdict] = useState<PlateStatusResult | null>(null);

  // Quick Manual Entry
  const [newPlate, setNewPlate] = useState('');
  const [newZone, setNewZone] = useState(state.zones[0]?.id || 'PZ_A1');
  const [newHours, setNewHours] = useState('2');
  const [newProvider, setNewProvider] = useState('Mawaqif / SMS');
  const [newAmount, setNewAmount] = useState('6');
  const [submitting, setSubmitting] = useState(false);

  // CSV Bulk Import
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('plate,zoneId,durationHours,provider,amountAed\nAD 14 73402,PZ_K11,3,Mawaqif,9\nDXB K 55210,PZ_K11,2,Parkin,8');
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyRef, setBusyRef] = useState<string | null>(null);

  const activeCount = useMemo(
    () => paidPlates.filter((p) => p.status === 'active').length,
    [paidPlates]
  );

  const runPlateCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkPlate.trim()) return;
    setChecking(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        plate: checkPlate.trim(),
        zoneId: checkZone,
        spaceType: checkSpaceType,
      });
      const res = await fetch(`/api/hub/plate-status?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check failed');
      setVerdict(data.result as PlateStatusResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check plate');
    } finally {
      setChecking(false);
    }
  };

  const handleAddPaidPlate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlate.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/hub/paid-plates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: newPlate.trim(),
          zoneId: newZone,
          durationHours: Number(newHours) || 2,
          provider: newProvider.trim() || 'Manual Desk',
          amountAed: Number(newAmount) || 0,
          actor: operatorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add paid plate');
      setNewPlate('');
      await onRefreshState?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvImport = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setCsvStatus(null);
    try {
      const res = await authFetch('/api/hub/paid-plates/csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csv: csvText,
          defaultZoneId: newZone,
          actor: operatorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CSV import failed');
      setCsvStatus(`${data.imported} imported${data.skipped ? ` · ${data.skipped} skipped` : ''}`);
      await onRefreshState?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(file);
  };

  const handleCancel = async (reference: string) => {
    setBusyRef(reference);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/hub/paid-plates/${encodeURIComponent(reference)}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to cancel record (HTTP ${res.status})`);
      }
      await onRefreshState?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to cancel record');
    } finally {
      setBusyRef(null);
    }
  };

  const verdictBadge = (v: PlateStatusResult) => {
    if (v.status === 'paid' || v.status === 'permit' || v.status === 'free') {
      return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    }
    if (v.status === 'grace' || v.elsewhereZoneCode) {
      return 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30';
    }
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30';
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Top Row: Live Plate Status Engine + Quick Register Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Live Unified PlateStatus Checker */}
        <form
          onSubmit={runPlateCheck}
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/70 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
              {pickLang(lang, {
                en: 'Live Plate Status Check',
                ar: 'فحص حالة اللوحة الفوري',
                ur: 'پلیٹ اسٹیٹس چیک',
                ru: 'Проверка статуса номера',
              })}
            </span>
            <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
              GET /api/v1/plates/status
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              dir="ltr"
              value={checkPlate}
              onChange={(e) => setCheckPlate(e.target.value)}
              placeholder="AJM C 61031"
              className="sm:col-span-5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold uppercase text-slate-900 dark:text-white"
            />
            <select
              value={checkZone}
              onChange={(e) => setCheckZone(e.target.value)}
              className="sm:col-span-3 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              {state.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code}
                </option>
              ))}
            </select>
            <select
              value={checkSpaceType}
              onChange={(e) => setCheckSpaceType(e.target.value as any)}
              className="sm:col-span-2 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="Standard">Std</option>
              <option value="POD">POD</option>
              <option value="EV">EV</option>
              <option value="Restricted">Restr.</option>
            </select>
            <button
              type="submit"
              disabled={checking || !checkPlate.trim()}
              className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isAr ? 'فحص' : 'Check'}
            </button>
          </div>

          {verdict && (
            <div className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 ${verdictBadge(verdict)}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-extrabold uppercase">
                    {verdict.status}
                  </span>
                  {verdict.elsewhereZoneCode && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white font-mono text-[10px] font-bold">
                      Paid in {verdict.elsewhereZoneCode}
                    </span>
                  )}
                  {verdict.fineType && !verdict.compliant && (
                    <span className="font-mono text-[10px] font-bold opacity-85">
                      {verdict.fineType}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-medium mt-0.5 truncate">{verdict.summary}</div>
              </div>
              {verdict.compliant ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : verdict.elsewhereZoneCode ? (
                <Clock className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
            </div>
          )}
        </form>

        {/* Register Paid Plate Form */}
        <form
          onSubmit={handleAddPaidPlate}
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/70 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-emerald-600" />
              {pickLang(lang, {
                en: 'Register Paid Plate',
                ar: 'تسجيل لوحة مدفوعة',
                ur: 'ادائیگی شدہ پلیٹ درج کریں',
                ru: 'Добавить оплаченный номер',
              })}
            </span>
            <button
              type="button"
              onClick={() => setShowCsv((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#0054A6] cursor-pointer"
            >
              <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
              <span>{showCsv ? (isAr ? 'إخفاء CSV' : 'Hide CSV') : 'CSV Bulk'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <input
              type="text"
              dir="ltr"
              required
              value={newPlate}
              onChange={(e) => setNewPlate(e.target.value)}
              placeholder="AD 8 44120"
              className="col-span-2 sm:col-span-4 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold uppercase text-slate-900 dark:text-white"
            />
            <select
              value={newZone}
              onChange={(e) => setNewZone(e.target.value)}
              className="sm:col-span-3 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All Zones</option>
              {state.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code}
                </option>
              ))}
            </select>
            <select
              value={newHours}
              onChange={(e) => setNewHours(e.target.value)}
              className="sm:col-span-2 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="1">1h</option>
              <option value="2">2h</option>
              <option value="4">4h</option>
              <option value="24">24h</option>
            </select>
            <input
              type="number"
              min="0"
              step="1"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="AED"
              aria-label="Amount AED"
              className="sm:col-span-1 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={submitting || !newPlate.trim()}
              className="col-span-2 sm:col-span-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isAr ? 'حفظ' : 'Add'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <input
              type="text"
              value={newProvider}
              onChange={(e) => setNewProvider(e.target.value)}
              placeholder="Provider (e.g. Mawaqif, Parkin, SMS)"
              className="w-52 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-200"
            />
            <span className="font-mono tabular-nums">
              {activeCount} active / {paidPlates.length} total
            </span>
          </div>
        </form>
      </div>

      {/* Collapsible CSV Import Panel */}
      {showCsv && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              CSV: <code className="font-mono text-[11px] text-[#0054A6] dark:text-sky-400">plate,zoneId,durationHours,provider,amountAed</code>
            </span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <Upload className="w-3 h-3" />
                <span>Load .csv</span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
              </label>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCsvImport}
                className="px-3 py-1 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                Import Rows
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            dir="ltr"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-100"
          />
          {csvStatus && (
            <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              {csvStatus}
            </div>
          )}
        </div>
      )}

      {/* Paid-Plates Register Table (table-fixed, zero horizontal scroll) */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <table className="w-full table-fixed text-start border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/75 dark:border-slate-800">
              <th className="py-2.5 px-3 text-start w-[24%]">{isAr ? 'اللوحة' : 'Plate'}</th>
              <th className="py-2.5 px-3 text-start w-[14%]">{isAr ? 'المنطقة' : 'Zone'}</th>
              <th className="py-2.5 px-3 text-start w-[20%]">{isAr ? 'المصدر' : 'Provider / Ref'}</th>
              <th className="py-2.5 px-3 text-start w-[20%]">{isAr ? 'صالح حتى' : 'Valid Until'}</th>
              <th className="py-2.5 px-3 text-start w-[12%]">{isAr ? 'الحالة' : 'Status'}</th>
              <th className="py-2.5 px-3 text-end w-[10%]">{isAr ? 'إجراء' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
            {paidPlates.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isAr ? 'لا توجد لوحات مسجلة بعد — أضف لوحة أو استورد ملف CSV.' : 'No external paid plates yet — add manually, import CSV, or push via POST /api/v1/paid-plates.'}
                </td>
              </tr>
            ) : (
              paidPlates.map((p) => (
                <tr key={p.reference} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-3">
                    <UaeLicensePlate plate={p.plate} size="sm" />
                  </td>
                  <td className="py-2 px-3 font-mono font-bold text-[#0054A6] dark:text-sky-300 truncate">
                    {p.zoneId}
                  </td>
                  <td className="py-2 px-3 min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {p.provider || p.source.toUpperCase()}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 truncate">
                      {p.reference}
                    </div>
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums truncate">
                    {p.validUntil.slice(0, 16).replace('T', ' ')}
                  </td>
                  <td className="py-2 px-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        p.status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : p.status === 'cancelled'
                          ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-end">
                    {p.status === 'active' && (
                      <button
                        type="button"
                        disabled={busyRef === p.reference}
                        onClick={() => handleCancel(p.reference)}
                        title="Cancel entry"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
