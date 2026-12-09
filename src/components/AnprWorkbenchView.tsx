import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  Layers,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  AnprPlateCategory,
  AnprTestResult,
  AnprUaeEmirateCode,
  ParkingHubState,
} from '../types/parkingHub';
import { authFetch } from '../utils/authClient';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';

interface AnprWorkbenchViewProps {
  state: ParkingHubState;
  lang: Language;
  onRefreshState: () => Promise<void> | void;
}

interface StagedBatchItem {
  index: number;
  fileName: string;
  predictedPlate: string;
  predictedEmirate: string;
  correctedPlate: string;
  wrongEmirateWarning: string | null;
  confidence: number;
}

const EMIRATES: AnprUaeEmirateCode[] = ['AD', 'DXB', 'SHJ', 'AJM', 'RAK', 'FUJ', 'UAQ'];
const CATEGORIES: AnprPlateCategory[] = ['private', 'taxi', 'commercial', 'export', 'motorcycle'];

export function AnprWorkbenchView({ state, lang, onRefreshState }: AnprWorkbenchViewProps) {
  const isRtl = isRtlLanguage(lang);
  const [subTab, setSubTab] = useState<'test' | 'teach'>('test');

  // Single-image ANPR test state (UC-33..UC-37)
  const [testFileData, setTestFileData] = useState<string>('');
  const [testFileName, setTestFileName] = useState<string>('');
  const [testMimeType, setTestMimeType] = useState<string>('');
  const [expectedPlate, setExpectedPlate] = useState<string>('');
  const [testBusy, setTestBusy] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<AnprTestResult | null>(null);
  const [lessonSavedMsg, setLessonSavedMsg] = useState<string | null>(null);

  // Batch teaching state (UC-38..UC-42)
  const learning = state.anprLearning;
  const nightly = state.anprNightlyStatus;
  const [batchEmirate, setBatchEmirate] = useState<AnprUaeEmirateCode>(
    learning?.nextTarget?.emirate || 'RAK'
  );
  const [batchCategory, setBatchCategory] = useState<AnprPlateCategory>(
    learning?.nextTarget?.category || 'private'
  );
  const [batchId, setBatchId] = useState<string | null>(null);
  const [stagedItems, setStagedItems] = useState<StagedBatchItem[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchBanner, setBatchBanner] = useState<string | null>(null);

  const handleSingleFileSelect = (file: File | undefined) => {
    if (!file) return;
    setTestError(null);
    setTestResult(null);
    setLessonSavedMsg(null);
    setTestFileName(file.name);
    setTestMimeType(file.type || '');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTestFileData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const runSingleTest = async (saveLesson = false) => {
    if (!testFileData) {
      setTestError(pickLang(lang, { en: 'Upload a plate or vehicle image first.', ar: 'يرجى رفع صورة لوحة أو مركبة أولاً.' }));
      return;
    }
    setTestBusy(true);
    setTestError(null);
    setLessonSavedMsg(null);
    try {
      const res = await authFetch('/api/hub/anpr/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: testFileData,
          fileName: testFileName,
          mimeType: testMimeType,
          expectedPlate: expectedPlate.trim() || undefined,
          saveLesson,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestError(data.error || `HTTP ${res.status}`);
        return;
      }
      setTestResult(data.result);
      if (data.lessonSaved) {
        setLessonSavedMsg(
          pickLang(lang, {
            en: 'Verified lesson saved to SAAED visual memory & nightly retrain queue.',
            ar: 'تم حفظ الدرس في ذاكرة محرك ساعد وجدول التدريب الليلي.',
          })
        );
        await onRefreshState();
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Test request failed');
    } finally {
      setTestBusy(false);
    }
  };

  const handleBatchUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBatchBusy(true);
    setBatchBanner(null);
    try {
      const selected = Array.from(files).slice(0, 20);
      const items = await Promise.all(
        selected.map(
          (f) =>
            new Promise<{ fileName: string; imageBase64: string }>((resolve) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve({ fileName: f.name, imageBase64: typeof reader.result === 'string' ? reader.result : '' });
              reader.readAsDataURL(f);
            })
        )
      );
      const res = await authFetch('/api/hub/anpr/teach/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetEmirate: batchEmirate,
          targetCategory: batchCategory,
          commit: false,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Batch staging failed');
      setBatchId(data.batchId);
      setStagedItems(data.items || []);
    } catch (err) {
      setBatchBanner(err instanceof Error ? err.message : 'Unable to stage batch');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleCommitBatch = async () => {
    if (!batchId || stagedItems.length === 0) return;
    setBatchBusy(true);
    setBatchBanner(null);
    try {
      const res = await authFetch('/api/hub/anpr/teach/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId,
          targetEmirate: batchEmirate,
          targetCategory: batchCategory,
          commit: true,
          items: stagedItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Commit failed');
      setBatchId(null);
      setStagedItems([]);
      setBatchBanner(
        pickLang(lang, {
          en: `Batch trained: ${data.totalImages} images processed (${data.correctedCount} corrections learned). Curriculum updated.`,
          ar: `تم تعليم المحرك: ${data.totalImages} صورة (${data.correctedCount} تصحيحات متعلّمة) وتحديث خطة التعليم.`,
        })
      );
      await onRefreshState();
    } catch (err) {
      setBatchBanner(err instanceof Error ? err.message : 'Commit failed');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleDiscardBatch = async () => {
    if (!batchId) return;
    setBatchBusy(true);
    try {
      await authFetch(`/api/hub/anpr/teach/batch/${encodeURIComponent(batchId)}`, {
        method: 'DELETE',
      });
      setBatchId(null);
      setStagedItems([]);
      setBatchBanner(
        pickLang(lang, {
          en: 'Batch cancelled — staged images discarded and zero lessons saved.',
          ar: 'تم إلغاء الدفعة وحذف الصور بدون حفظ أي دروس.',
        })
      );
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      {/* Nightly 02:30 Auto-Retrain Status Strip (UC-42) */}
      {nightly && (
        <div className="bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center shrink-0">
              <Brain className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-200 flex items-center gap-2">
                <span>{pickLang(lang, { en: 'On-Premise SAAED ANPR Engine · Nightly 02:30 Retrain', ar: 'محرك ساعد المحلي ANPR · التدريب الليلي 02:30' })}</span>
              </div>
              <div className="text-sm font-extrabold mt-0.5">
                {isRtl ? nightly.summaryAr : nightly.summary}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-white/15">
              <div className="text-[10px] text-sky-200">{pickLang(lang, { en: 'Lessons', ar: 'الدروس' })}</div>
              <div className="text-sm font-extrabold">{nightly.lessonsQueued} / 1,000</div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white/15">
              <div className="text-[10px] text-sky-200">{pickLang(lang, { en: 'Target Full-Plate', ar: 'الدقة المستهدفة' })}</div>
              <div className="text-sm font-extrabold">
                {nightly.currentAccuracyPct}% → {nightly.targetAccuracyPct}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('test')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            subTab === 'test'
              ? 'bg-[#0054A6] text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <ScanLine className="w-4 h-4" />
          <span>{pickLang(lang, { en: 'Test Single Image', ar: 'اختبار قراءة صورة' })}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('teach')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            subTab === 'teach'
              ? 'bg-[#0054A6] text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>{pickLang(lang, { en: 'Batch Teaching & Curriculum Plan', ar: 'تعليم المحرك وخطة التعليم' })}</span>
        </button>
      </div>

      {/* TAB A: Single Image Test (UC-33..UC-37) */}
      {subTab === 'test' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white">
              {pickLang(lang, { en: 'Upload Plate or Full Vehicle Image', ar: 'رفع صورة لوحة أو سيارة كاملة' })}
            </h3>

            <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0054A6] cursor-pointer text-center">
              <Upload className="w-6 h-6 text-[#0054A6]" />
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {testFileName || pickLang(lang, { en: 'Choose JPEG / PNG / WEBP image', ar: 'اختر صورة JPEG / PNG / WEBP' })}
              </div>
              <div className="text-[11px] text-slate-500">
                {pickLang(lang, { en: 'PDFs and non-image files are rejected automatically.', ar: 'يتم رفض ملفات PDF والملفات غير الصالحة تلقائياً.' })}
              </div>
              <input
                type="file"
                className="hidden"
                onChange={(e) => handleSingleFileSelect(e.target.files?.[0])}
              />
            </label>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {pickLang(lang, { en: 'Expected / Ground-Truth Plate (optional)', ar: 'اللوحة الصحيحة للمقارنة (اختياري)' })}
              </label>
              <input
                type="text"
                dir="ltr"
                value={expectedPlate}
                onChange={(e) => setExpectedPlate(e.target.value)}
                placeholder="AD 7 48213"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm font-bold"
              />
            </div>

            {testError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{testError}</span>
              </div>
            )}

            {lessonSavedMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lessonSavedMsg}</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={testBusy}
                onClick={() => runSingleTest(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {testBusy
                  ? pickLang(lang, { en: 'Reading Plate...', ar: 'جاري قراءة اللوحة...' })
                  : pickLang(lang, { en: 'Read Plate', ar: 'قراءة اللوحة' })}
              </button>
              {testResult && (
                <button
                  type="button"
                  disabled={testBusy}
                  onClick={() => runSingleTest(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {pickLang(lang, { en: 'Save as Lesson', ar: 'حفظ كدرس' })}
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white">
              {pickLang(lang, { en: 'Detection Bounding Box & Structured Read', ar: 'إطار الكشف ونتيجة القراءة المهيكلة' })}
            </h3>

            {testFileData && testFileData.startsWith('data:image/') && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 max-h-64 flex items-center justify-center">
                <img src={testFileData} alt="Uploaded vehicle" className="max-h-64 w-auto object-contain" />
                {testResult?.bbox && (
                  <div
                    className="absolute border-2 border-emerald-400 bg-emerald-400/15 rounded-md pointer-events-none"
                    style={{
                      left: `${testResult.bbox.x * 100}%`,
                      top: `${testResult.bbox.y * 100}%`,
                      width: `${testResult.bbox.w * 100}%`,
                      height: `${testResult.bbox.h * 100}%`,
                    }}
                  >
                    <span className="absolute -top-5 start-0 px-1.5 py-0.5 rounded bg-emerald-500 text-white font-mono text-[10px] font-bold">
                      {testResult.fullPlate} ({Math.round(testResult.confidence * 100)}%)
                    </span>
                  </div>
                )}
              </div>
            )}

            {testResult ? (
              <div className="space-y-3">
                {/* Match / Mismatch Banner (UC-33, UC-35) */}
                {testResult.matchStatus === 'match' && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-extrabold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Exact Match with Ground Truth', ar: 'مطابقة تامة مع اللوحة الصحيحة' })}</span>
                  </div>
                )}
                {testResult.matchStatus === 'mismatch' && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-extrabold flex items-center gap-2">
                    <XCircle className="w-4 h-4" />
                    <span>
                      {pickLang(lang, {
                        en: `Mismatch — Engine read "${testResult.fullPlate}" vs expected "${testResult.expectedPlate}"`,
                        ar: `لا تطابق — قرأ المحرك "${testResult.fullPlate}" مقابل المتوقع "${testResult.expectedPlate}"`,
                      })}
                    </span>
                  </div>
                )}
                {testResult.reviewNotice && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{testResult.reviewNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="text-[10px] text-slate-500">{pickLang(lang, { en: 'Country', ar: 'الدولة' })}</div>
                    <div className="font-bold mt-0.5">{testResult.country}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="text-[10px] text-slate-500">{pickLang(lang, { en: 'Emirate', ar: 'الإمارة' })}</div>
                    <div className={`font-bold mt-0.5 ${testResult.emirateConfirmed ? '' : 'text-amber-600'}`}>
                      {testResult.emirate}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="text-[10px] text-slate-500">{pickLang(lang, { en: 'Code', ar: 'الرمز' })}</div>
                    <div className="font-mono font-bold mt-0.5">{testResult.code || '—'}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="text-[10px] text-slate-500">{pickLang(lang, { en: 'Number', ar: 'الرقم' })}</div>
                    <div className="font-mono font-bold mt-0.5">{testResult.number || '—'}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="text-[10px] text-slate-500">{pickLang(lang, { en: 'Category', ar: 'الفئة' })}</div>
                    <div className="font-bold capitalize mt-0.5">{testResult.category}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="text-[10px] text-slate-500">{pickLang(lang, { en: 'Confidence', ar: 'الثقة' })}</div>
                    <div className="font-mono font-extrabold text-[#0054A6] mt-0.5">
                      {Math.round(testResult.confidence * 100)}% ({testResult.elapsedMs}ms)
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                {pickLang(lang, {
                  en: 'Upload an image and click "Read Plate" to inspect the local ONNX ANPR output.',
                  ar: 'ارفع صورة واضغط "قراءة اللوحة" لعرض تفاصيل قراءة محرك ساعد المحلي.',
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB B: Curriculum Matrix + Batch Teaching (UC-38..UC-41) */}
      {subTab === 'teach' && (
        <div className="space-y-4">
          {/* Emirate x Category Curriculum Matrix */}
          {learning && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0054A6]" />
                    <span>{pickLang(lang, { en: 'Emirate × Category Curriculum Plan', ar: 'خطة التعليم (الإمارات × فئات اللوحات)' })}</span>
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {learning.nextTarget
                      ? pickLang(lang, {
                          en: `Next priority cell: ${learning.nextTarget.emirate} · ${learning.nextTarget.category} (${learning.nextTarget.count}/${learning.nextTarget.target})`,
                          ar: `الخانة التالية المقترحة: ${learning.nextTarget.emirate} · ${learning.nextTarget.category} (${learning.nextTarget.count}/${learning.nextTarget.target})`,
                        })
                      : ''}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-[#0054A6] dark:text-sky-300 font-mono text-xs font-extrabold">
                  {learning.curriculumPct}% {pickLang(lang, { en: 'Plan Coverage', ar: 'إنجاز الخطة' })}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-2 text-start font-bold">{pickLang(lang, { en: 'Emirate', ar: 'الإمارة' })}</th>
                      {CATEGORIES.map((cat) => (
                        <th key={cat} className="py-2 px-2 text-center font-bold capitalize">
                          {cat}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {learning.matrix.map((row) => (
                      <tr key={row.emirate} className="border-b border-slate-100 dark:border-slate-800/70">
                        <td className="py-2 px-2 font-mono font-extrabold text-[#0F2942] dark:text-white">
                          {row.emirate}
                        </td>
                        {row.cells.map((cell) => {
                          const isNext =
                            learning.nextTarget?.emirate === cell.emirate &&
                            learning.nextTarget?.category === cell.category;
                          const complete = cell.count >= cell.target;
                          return (
                            <td key={cell.category} className="py-1.5 px-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setBatchEmirate(cell.emirate);
                                  setBatchCategory(cell.category);
                                }}
                                className={`w-full py-1.5 px-2 rounded-lg font-mono text-[11px] font-bold border transition-all cursor-pointer ${
                                  isNext
                                    ? 'bg-amber-100 dark:bg-amber-900/40 border-amber-400 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/50'
                                    : complete
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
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
          )}

          {/* Batch Upload & Diff Correction (UC-39, UC-40, UC-41) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-white">
                {pickLang(lang, { en: 'Batch Upload (10–20 Photos)', ar: 'رفع دفعة تعليم (10–20 صورة)' })}
              </h3>
              <div className="flex items-center gap-2">
                <select
                  value={batchEmirate}
                  onChange={(e) => setBatchEmirate(e.target.value as AnprUaeEmirateCode)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {EMIRATES.map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
                <select
                  value={batchCategory}
                  onChange={(e) => setBatchCategory(e.target.value as AnprPlateCategory)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold capitalize"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {batchBanner && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-900">
                {batchBanner}
              </div>
            )}

            <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0054A6] cursor-pointer text-xs font-bold text-slate-600 dark:text-slate-300">
              <Upload className="w-4 h-4 text-[#0054A6]" />
              <span>
                {pickLang(lang, {
                  en: `Select 1–20 images for ${batchEmirate} (${batchCategory})`,
                  ar: `اختر 1–20 صورة لإمارة ${batchEmirate} (${batchCategory})`,
                })}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => handleBatchUpload(e.target.files)}
              />
            </label>

            {stagedItems.length > 0 && (
              <div className="space-y-2.5">
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {stagedItems.map((it, idx) => (
                    <div
                      key={`${it.fileName}-${idx}`}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{it.fileName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {pickLang(lang, { en: 'Engine guess:', ar: 'توقع المحرك:' })} {it.predictedPlate}
                        </div>
                        {it.wrongEmirateWarning && (
                          <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                            ⚠ {it.wrongEmirateWarning}
                          </div>
                        )}
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={it.correctedPlate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStagedItems((prev) =>
                            prev.map((row, rIdx) => (rIdx === idx ? { ...row, correctedPlate: val } : row))
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-xs w-36"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={handleDiscardBatch}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'Cancel This Batch', ar: 'إلغاء هذه الدفعة' })}</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={handleCommitBatch}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: `Teach Engine (${stagedItems.length})`, ar: `تعليم المحرك (${stagedItems.length})` })}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
