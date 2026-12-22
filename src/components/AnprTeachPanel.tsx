import React, { useRef, useState } from 'react';
import { CheckCircle2, GraduationCap, Plus, Sparkles, Upload } from 'lucide-react';
import type {
  AnprPlateCategory,
  AnprUaeEmirateCode,
  ParkingHubState,
} from '../types/parkingHub';
import { UaeLicensePlate } from './UaePlateAndDossier';
import { type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

interface AnprTeachPanelProps {
  state: ParkingHubState;
  lang: Language;
  onRefreshState?: () => Promise<void>;
}

const EMIRATES: AnprUaeEmirateCode[] = ['AD', 'DXB', 'SHJ', 'AJM', 'RAK', 'FUJ', 'UAQ'];
const CATEGORIES: AnprPlateCategory[] = ['private', 'taxi', 'commercial', 'export', 'motorcycle'];

export function AnprTeachPanel({ state, lang, onRefreshState }: AnprTeachPanelProps) {
  const isAr = lang === 'ar';
  const learning = state.anprLearning;

  const [emirate, setEmirate] = useState<AnprUaeEmirateCode>(learning?.nextTarget?.emirate || 'AD');
  const [category, setCategory] = useState<AnprPlateCategory>(learning?.nextTarget?.category || 'private');
  const [rawPlate, setRawPlate] = useState('');
  const [finalPlate, setFinalPlate] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreview(reader.result);
        const commaIdx = reader.result.indexOf(',');
        setPhotoBase64(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectCell = (em: AnprUaeEmirateCode, cat: AnprPlateCategory) => {
    setEmirate(em);
    setCategory(cat);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalPlate.trim()) return;
    setSaving(true);
    setSavedToast(null);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/hub/anpr/learn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawPlate: rawPlate.trim() || finalPlate.trim(),
          finalPlate: finalPlate.trim(),
          emirate,
          category,
          source: 'teach_panel',
          imageBase64: photoBase64 || undefined,
        }),
      });
      if (res.ok) {
        setSavedToast(`${finalPlate.trim().toUpperCase()} (${emirate} · ${category})`);
        setRawPlate('');
        setFinalPlate('');
        setPhotoPreview(null);
        setPhotoBase64(null);
        await onRefreshState?.();
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || `Failed to save sample (HTTP ${res.status})`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while saving sample');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}
      {/* Compact Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {isAr ? 'العينات المتعلمة' : 'Learned Samples'}
          </div>
          <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {learning?.totalSamples ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {isAr ? 'دقة القراءة الأولى' : 'Exact Match Rate'}
          </div>
          <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {(learning?.exactMatchPct ?? 100).toFixed(1)}%
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {isAr ? 'اكتمال المنهج' : 'Curriculum Coverage'}
          </div>
          <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-[#0054A6] dark:text-sky-400">
            {(learning?.curriculumPct ?? 0).toFixed(1)}%
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {isAr ? 'ذاكرة التصاميم البصرية' : 'Visual Design Memory'}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {learning?.nativeOnnx?.visualDesignMemoryCount ?? 118}
            </span>
            <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
              {learning?.externalEngine?.reachable
                ? 'YOLOv9 Live'
                : learning?.nativeOnnx?.emirateOnnxLoaded
                ? 'ONNX CNN Ready'
                : '<85% Review'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: Emirate x Category Matrix + Teach Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Curriculum Matrix */}
        <div className="xl:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
              {isAr ? 'مصفوفة الإمارة × الفئة' : 'Emirate × Category Matrix'}
            </span>
            {learning?.nextTarget && (
              <button
                type="button"
                onClick={() => handleSelectCell(learning.nextTarget!.emirate, learning.nextTarget!.category)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6] text-[#0054A6] hover:text-white dark:text-sky-300 text-[11px] font-bold cursor-pointer transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  Next: {learning.nextTarget.emirate} · {learning.nextTarget.category}
                </span>
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <table className="w-full table-fixed text-center border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-2 text-start w-[15%]">Emirate</th>
                  {CATEGORIES.map((cat) => (
                    <th key={cat} className="py-2 px-1 capitalize">
                      {cat}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800 font-mono tabular-nums">
                {(learning?.matrix || []).map((row) => (
                  <tr key={row.emirate}>
                    <td className="py-1.5 px-2 text-start font-extrabold text-slate-800 dark:text-slate-100">
                      {row.emirate}
                    </td>
                    {row.cells.map((cell) => {
                      const pct = Math.min(100, Math.round((cell.count / Math.max(1, cell.target)) * 100));
                      const active = emirate === cell.emirate && category === cell.category;
                      const done = cell.count >= cell.target;
                      return (
                        <td key={cell.category} className="p-1">
                          <button
                            type="button"
                            onClick={() => handleSelectCell(cell.emirate, cell.category)}
                            className={`w-full py-1.5 px-1 rounded-lg border text-[10.5px] font-bold transition-all cursor-pointer ${
                              active
                                ? 'border-[#0054A6] bg-[#0054A6] text-white'
                                : done
                                ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : cell.count > 0
                                ? 'border-sky-300/60 bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300'
                                : 'border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:border-slate-300'
                            }`}
                            title={`${cell.emirate} ${cell.category}: ${cell.count}/${cell.target} (${pct}%)`}
                          >
                            {cell.count}/{cell.target}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Teach ANPR Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-600" />
              {isAr ? 'تأكيد / تصحيح عينة لوحة' : 'Teach Plate Sample'}
            </span>
            <span className="font-mono text-[10px] font-bold text-slate-500">
              {emirate} · {category}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 mb-1">Emirate</label>
              <select
                value={emirate}
                onChange={(e) => setEmirate(e.target.value as AnprUaeEmirateCode)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                {EMIRATES.map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnprPlateCategory)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 capitalize"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                {isAr ? 'قراءة ANPR الأولية' : 'OCR Read (optional)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={rawPlate}
                onChange={(e) => setRawPlate(e.target.value)}
                placeholder={`${emirate} A 1042S`}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold uppercase text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                {isAr ? 'اللوحة المؤكدة' : 'Verified Plate *'}
              </label>
              <input
                type="text"
                dir="ltr"
                required
                value={finalPlate}
                onChange={(e) => setFinalPlate(e.target.value)}
                placeholder={`${emirate} A 10425`}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs font-bold uppercase text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0054A6] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{photoPreview ? 'Photo Attached' : 'Attach Plate Crop'}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoPick}
              className="hidden"
            />
            <button
              type="submit"
              disabled={saving || !finalPlate.trim()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isAr ? 'حفظ في الذاكرة' : 'Save Lesson'}
            </button>
          </div>

          {photoPreview && (
            <img
              src={photoPreview}
              alt="Plate sample"
              className="w-full h-24 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
            />
          )}

          {savedToast && (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Learned: {savedToast}</span>
            </div>
          )}

          {/* Recent Learned Samples */}
          {learning && learning.recentSamples.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5 max-h-40 overflow-y-auto">
              {learning.recentSamples.slice(0, 6).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <UaeLicensePlate plate={s.finalPlate} size="sm" />
                    <span className="font-mono text-[10px] text-slate-500 capitalize truncate">
                      {s.category}
                    </span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      s.wasCorrected
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {s.wasCorrected ? 'Corrected' : 'Confirmed'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
