import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckCircle2,
  Clock,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  FieldFollowUp,
  InspectionCase,
  ParkingHubState,
  PlateStatusResult,
} from '../types/parkingHub';
import { UaeLicensePlate, parseUaePlate } from './UaePlateAndDossier';
import { isRtlLanguage, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';
import {
  PlatePhotoScanner,
  UAE_EMIRATE_OPTIONS,
  formatStructuredUaePlate,
  normalizeEmirateShortCode,
  type EmirateShortCode,
  type PlateScanResult,
} from './PlatePhotoScanner';

interface FieldInspectorModalProps {
  open: boolean;
  onClose: () => void;
  state: ParkingHubState;
  lang: Language;
  inspectorName: string;
  onRefreshState?: () => Promise<void>;
}

export function FieldInspectorModal({
  open,
  onClose,
  state,
  lang,
  inspectorName,
  onRefreshState,
}: FieldInspectorModalProps) {
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);
  const initialZoneId = state.zones[0]?.id || '';
  const initialSpace = state.spaces.find((s) => s.zoneId === initialZoneId);
  const [zoneId, setZoneId] = useState(initialZoneId);
  const [spaceId, setSpaceId] = useState(initialSpace?.code || '');
  const toCheckSpaceType = (t?: string): 'Standard' | 'POD' | 'EV' | 'Restricted' =>
    t === 'POD' || t === 'EV' || t === 'Restricted' ? t : 'Standard';
  const [spaceType, setSpaceType] = useState<'Standard' | 'POD' | 'EV' | 'Restricted'>(
    toCheckSpaceType(initialSpace?.type)
  );
  const [plateEmirate, setPlateEmirate] = useState<EmirateShortCode>('AD');
  const [plateCode, setPlateCode] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [plate, setPlate] = useState('');
  const [scanVehicleSummary, setScanVehicleSummary] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<PlateStatusResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [localFollowUp, setLocalFollowUp] = useState<FieldFollowUp | null>(null);

  const spacesInZone = state.spaces.filter((s) => !zoneId || s.zoneId === zoneId);

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!zoneId && state.zones[0]?.id) {
      setZoneId(state.zones[0].id);
    }
  }, [zoneId, state.zones]);

  useEffect(() => {
    if (!spacesInZone.length) return;
    if (!spacesInZone.some((s) => s.code === spaceId)) {
      const nextBay = spacesInZone.find((s) => s.status !== 'free') || spacesInZone[0];
      if (nextBay) {
        setSpaceId(nextBay.code);
        setSpaceType(toCheckSpaceType(nextBay.type));
      }
    }
  }, [zoneId, spacesInZone, spaceId]);

  if (!open || typeof document === 'undefined') return null;

  const serverOpenFollowUps = (state.fieldFollowUps || []).filter((f) => f.status === 'open');
  const openFollowUps =
    localFollowUp && !serverOpenFollowUps.some((f) => f.id === localFollowUp.id)
      ? [localFollowUp, ...serverOpenFollowUps]
      : serverOpenFollowUps;

  const formatCountdown = (dueAtIso: string) => {
    const remSec = Math.max(0, Math.ceil((new Date(dueAtIso).getTime() - nowMs) / 1000));
    const mm = Math.floor(remSec / 60);
    const ss = remSec % 60;
    return { remSec, label: `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` };
  };

  const activeFollowUpForVerdict = verdict
    ? openFollowUps.find(
        (f) =>
          f.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
            verdict.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() && f.zoneId === zoneId
      ) || null
    : null;

  const syncStructuredPlate = (em: EmirateShortCode, code: string, num: string) => {
    setPlateEmirate(em);
    setPlateCode(code);
    setPlateNumber(num);
    setPlate(formatStructuredUaePlate(em, code, num));
  };

  const handleCheck = async (openFollowUp = false, overridePlate?: string) => {
    const targetPlate = (overridePlate ?? plate).trim();
    if (!targetPlate) return;
    setBusy(true);
    setToast(null);
    try {
      const res = await authFetch('/api/hub/field/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: targetPlate,
          zoneId,
          spaceId: spaceId.trim() || spacesInZone[0]?.code || '',
          spaceType,
          inspector: inspectorName,
          openFollowUp,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check failed');
      setVerdict(data.status as PlateStatusResult);
      if (openFollowUp && data.followUp) {
        setToast(isAr ? 'تم فتح متابعة لمدة 10 دقائق' : `10m follow-up opened (${data.followUp.id})`);
        await onRefreshState?.();
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Check failed');
    } finally {
      setBusy(false);
    }
  };

  const handleScanComplete = (result: PlateScanResult) => {
    if (result.photoDataUrl) {
      setPhotoDataUrl(result.photoDataUrl);
    }
    if (result.detected) {
      syncStructuredPlate(result.emirateCode, result.plateCode, result.plateNumber);
      setScanVehicleSummary(
        result.vehicleMakeModel && result.vehicleMakeModel !== 'Unknown'
          ? `${result.vehicleMakeModel} · ${result.vehicleBodyType} · ${result.vehicleColor}`
          : `${result.emirateName} · ${result.plateCategory}`
      );
      setToast(
        isAr
          ? `تمت قراءة اللوحة تلقائياً: ${result.formattedPlate}`
          : `Plate auto-filled: ${result.formattedPlate} (${Math.round(result.confidence * 100)}%)`
      );
      void handleCheck(false, result.formattedPlate);
    }
  };

  const handleSubmitFine = async (override?: {
    plate: string;
    zoneId: string;
    spaceId: string;
    followUpId?: string;
    violationType?: InspectionCase['violationType'];
  }) => {
    const targetPlate = override?.plate || plate.trim();
    if (!targetPlate) return;
    setBusy(true);
    setToast(null);
    try {
      const res = await authFetch('/api/hub/field/fine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: targetPlate,
          zoneId: override?.zoneId || zoneId,
          spaceId: override?.spaceId || spaceId || spacesInZone[0]?.code || '',
          violationType: override?.violationType || verdict?.fineType || 'Non-payment',
          inspector: inspectorName,
          note: note.trim() || undefined,
          followUpId: override?.followUpId,
          imageUrl: photoDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      setToast(isAr ? `تم إرسال الحالة ${data.caseItem.id} للتدقيق` : `Submitted ${data.caseItem.id} to Audit`);
      setPlate('');
      setPlateCode('');
      setPlateNumber('');
      setNote('');
      setPhotoDataUrl(null);
      setVerdict(null);
      await onRefreshState?.();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setBusy(false);
    }
  };

  const handleClearFollowUp = async (id: string) => {
    setBusy(true);
    try {
      await authFetch(`/api/hub/field/followups/${encodeURIComponent(id)}/clear`, { method: 'POST' });
      await onRefreshState?.();
    } finally {
      setBusy(false);
    }
  };

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return createPortal(
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'وضع المفتش الميداني' : 'Field Inspector'}
            </span>
            <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {inspectorName}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-slate-200/70 hover:bg-slate-300 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Photo ANPR Auto-Fill Scanner */}
          <PlatePhotoScanner
            lang={lang}
            zoneId={zoneId}
            spaceId={spaceId}
            sourceId={inspectorName}
            variant="inspector"
            compact
            onScanComplete={handleScanComplete}
            onPhotoOnly={(url) => setPhotoDataUrl(url)}
          />

          {/* Real Zone / Bay / Type */}
          <div className="grid grid-cols-3 gap-2">
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              {state.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code}
                </option>
              ))}
            </select>
            <select
              value={spaceId}
              onChange={(e) => {
                const code = e.target.value;
                setSpaceId(code);
                const sp = spacesInZone.find((s) => s.code === code);
                if (sp) {
                  setSpaceType(toCheckSpaceType(sp.type));
                  if (sp.plate) {
                    const parsed = parseUaePlate(sp.plate);
                    syncStructuredPlate(
                      normalizeEmirateShortCode(parsed.shortCode),
                      parsed.categoryOrCode || '',
                      parsed.number !== '—' ? parsed.number : ''
                    );
                  }
                }
              }}
              className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold text-slate-900 dark:text-white"
            >
              {spacesInZone.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.code}{s.plate ? ` · ${s.plate}` : ''}
                </option>
              ))}
            </select>
            <select
              value={spaceType}
              onChange={(e) => setSpaceType(e.target.value as any)}
              className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="Standard">Standard</option>
              <option value="POD">POD</option>
              <option value="EV">EV</option>
              <option value="Restricted">Restricted</option>
            </select>
          </div>

          {/* Structured Emirate / Code / Number Inputs */}
          <div className="grid grid-cols-[1fr_76px_1fr] gap-2">
            <select
              value={plateEmirate}
              onChange={(e) => syncStructuredPlate(e.target.value as EmirateShortCode, plateCode, plateNumber)}
              className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
            >
              {UAE_EMIRATE_OPTIONS.map((em) => (
                <option key={em.code} value={em.code}>
                  {em.code} · {isAr ? em.nameAr : em.nameEn}
                </option>
              ))}
            </select>
            <input
              type="text"
              dir="ltr"
              value={plateCode}
              onChange={(e) => syncStructuredPlate(plateEmirate, e.target.value.toUpperCase(), plateNumber)}
              placeholder="Code"
              maxLength={3}
              className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-extrabold uppercase text-center text-slate-900 dark:text-white"
            />
            <input
              type="text"
              dir="ltr"
              value={plateNumber}
              onChange={(e) => syncStructuredPlate(plateEmirate, plateCode, e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCheck(false);
                }
              }}
              placeholder="73402"
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-extrabold uppercase text-slate-900 dark:text-white"
            />
          </div>

          {scanVehicleSummary && (
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {scanVehicleSummary}
            </div>
          )}

          {/* Plate Check Input */}
          <div className="flex gap-2">
            <input
              type="text"
              dir="ltr"
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCheck(false);
                }
              }}
              placeholder="AD 14 73402"
              className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-sm font-extrabold uppercase text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={busy || !plate.trim()}
              onClick={() => handleCheck(false)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{isAr ? 'فحص' : 'Check'}</span>
            </button>
          </div>

          {/* Verdict Card */}
          {verdict && (
            <div
              className={`rounded-2xl border p-3 space-y-2.5 ${
                verdict.compliant
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : verdict.elsewhereZoneCode
                  ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <UaeLicensePlate plate={verdict.plate} size="sm" />
                <span className="font-mono text-xs font-extrabold uppercase">
                  {verdict.status}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {verdict.summary}
              </div>

              {!verdict.compliant && (
                <div className="space-y-2 pt-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={isAr ? 'ملاحظة ميدانية (اختياري)' : 'Field note (optional)'}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      <span>{photoDataUrl ? '1' : 'Photo'}</span>
                      <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {!verdict.zeroGrace &&
                      (activeFollowUpForVerdict ? (
                        (() => {
                          const cd = formatCountdown(activeFollowUpForVerdict.dueAt);
                          return (
                            <div
                              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-mono text-xs font-extrabold tabular-nums border ${
                                cd.remSec <= 0
                                  ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>{cd.remSec <= 0 ? (isAr ? 'انتهت المهلة' : '00:00 Due') : cd.label}</span>
                            </div>
                          );
                        })()
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCheck(true)}
                          className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{isAr ? 'متابعة 10 د' : '10m Follow-Up'}</span>
                        </button>
                      ))}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSubmitFine()}
                      className={`inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${
                        verdict.zeroGrace ? 'col-span-2' : ''
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{isAr ? 'إصدار مخالفة للتدقيق' : 'Submit to Audit'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {toast && (
            <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs font-bold text-[#0054A6] dark:text-sky-300">
              {toast}
            </div>
          )}

          {/* Open 10-Minute Follow-Ups Queue */}
          <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200">
              <span>{isAr ? 'قائمة المتابعة (10 دقائق)' : '10m Follow-Up Queue'}</span>
              <span className="font-mono text-[11px] text-slate-500">{openFollowUps.length}</span>
            </div>

            {openFollowUps.length === 0 ? (
              <div className="py-4 text-center text-[11px] text-slate-400">
                {isAr ? 'لا توجد مركبات قيد المتابعة حالياً' : 'No active follow-ups'}
              </div>
            ) : (
              <div className="space-y-2">
                {openFollowUps.map((fu) => {
                  const cd = formatCountdown(fu.dueAt);
                  return (
                    <div
                      key={fu.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                            {fu.plate}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {fu.zoneId} · {fu.spaceId}
                          </span>
                        </div>
                        <div
                          className={`font-mono text-[11px] font-extrabold tabular-nums ${
                            cd.remSec <= 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {cd.remSec > 0 ? `${cd.label} left` : '00:00 · Due now'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleClearFollowUp(fu.id)}
                          className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          title="Clear (Paid / Departed)"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleSubmitFine({
                              plate: fu.plate,
                              zoneId: fu.zoneId,
                              spaceId: fu.spaceId,
                              followUpId: fu.id,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          Cite
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
