import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, CheckCircle2, ClipboardCheck, Send, Upload, Wrench, X } from 'lucide-react';
import { authFetch } from '../utils/authClient';
import { pickLang, type Language } from '../i18n/translations';

interface AssetItem {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  assetType: string;
  zoneId: string;
  bayCode?: string;
  condition: string;
}

interface AssetReportItem {
  id: string;
  assetCode: string;
  assetName: string;
  zoneId: string;
  issueTitle: string;
  stage: 'reported' | 'assigned_to_entity' | 'pending_verification' | 'verified_closed';
  assignedEntity?: string | null;
  fixSummary?: string | null;
}

export function InspectorAssetsModal({
  open,
  onClose,
  lang,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  lang: Language;
  onToast: (tone: 'ok' | 'err', msg: string) => void;
}) {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<'report' | 'verify'>('report');
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [reports, setReports] = useState<AssetReportItem[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [verifyPhotos, setVerifyPhotos] = useState<Record<string, string[]>>({});
  const [verifyNote, setVerifyNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const loadAssets = async () => {
    try {
      const res = await authFetch('/api/assets');
      const d = await res.json();
      if (Array.isArray(d.assets)) {
        setAssets(d.assets);
        setSelectedAssetId((prev) => prev || d.assets[0]?.id || '');
      }
      if (Array.isArray(d.reports)) setReports(d.reports);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadAssets();
  }, [open]);

  if (typeof document === 'undefined') return null;

  const readFilesToBase64 = (files: FileList | null, cb: (urls: string[]) => void) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files).slice(0, 5);
    const out: string[] = [];
    let done = 0;
    list.forEach((f) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') out.push(reader.result);
        done += 1;
        if (done === list.length) cb(out);
      };
      reader.readAsDataURL(f);
    });
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssetId || !issueTitle.trim()) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/assets/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: selectedAssetId,
          severity,
          issueTitle: issueTitle.trim(),
          issueDescription: issueDesc.trim(),
          photos,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to report issue');
      onToast(
        'ok',
        pickLang(lang, {
          en: `Asset report ${d.report?.id} sent to Operations.`,
          ar: `تم إرسال بلاغ الأصل ${d.report?.id} إلى غرفة العمليات.`,
        })
      );
      setIssueTitle('');
      setIssueDesc('');
      setPhotos([]);
      await loadAssets();
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Unable to submit asset report');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRepair = async (repId: string, passed: boolean) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/assets/reports/${encodeURIComponent(repId)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passed,
          verificationNote: verifyNote[repId] || (passed ? 'Verified fixed on-site' : 'Issue still unresolved'),
          photos: verifyPhotos[repId] || [],
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Verification failed');
      onToast(
        'ok',
        passed
          ? pickLang(lang, { en: 'Repair verified & Operations notified.', ar: 'تم تأكيد الإصلاح وإشعار العمليات.' })
          : pickLang(lang, { en: 'Reopened for rework.', ar: 'تمت إعادة الفتح للصيانة.' })
      );
      await loadAssets();
    } catch (err) {
      onToast('err', err instanceof Error ? err.message : 'Verification error');
    } finally {
      setBusy(false);
    }
  };

  const pendingVerify = reports.filter((r) => r.stage === 'pending_verification');

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[1380] bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.6 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            dir={isAr ? 'rtl' : 'ltr'}
            className="w-full max-w-lg max-h-[86dvh] rounded-[26px] bg-white dark:bg-slate-900 border-0 shadow-[0_24px_64px_-12px_rgba(7,22,42,0.52)] overflow-hidden flex flex-col"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center bg-[#0B2239]">
              <span className="w-10 h-1 rounded-full bg-white/25" />
            </div>

            {/* Sleek Calm Navy Header */}
            <div className="px-5 py-3.5 bg-[#0B2239] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center">
                  <Wrench className="w-4 h-4 text-sky-300" />
                </div>
                <h2 className="text-sm font-extrabold tracking-tight">
                  {pickLang(lang, { en: 'Parking Assets', ar: 'أصول المواقف' })}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/12 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Clean Pill Segmented Switcher */}
            <div className="px-4 pt-3 pb-2 bg-slate-50/80 dark:bg-slate-900/90 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setSubTab('report')}
                  className={`py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    subTab === 'report'
                      ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {pickLang(lang, { en: 'Report Issue', ar: 'رصد حالة أصل' })}
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('verify')}
                  className={`py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    subTab === 'verify'
                      ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span>{pickLang(lang, { en: 'Verify Repairs', ar: 'التحقق من الإصلاح' })}</span>
                  {pendingVerify.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#0054A6] text-white text-[10px] font-mono">
                      {pendingVerify.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1 min-h-0">
              {subTab === 'report' ? (
                <form onSubmit={handleSubmitReport} className="space-y-3.5">
                  <select
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#0054A6]"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} · {isAr ? a.nameAr : a.name} ({a.zoneId})
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    required
                    value={issueTitle}
                    onChange={(e) => setIssueTitle(e.target.value)}
                    placeholder={pickLang(lang, {
                      en: 'What is the issue? (e.g., Damaged sign, Offline sensor)',
                      ar: 'وصف مختصر للحالة (مثال: تلف لوحة، عطل مستشعر)',
                    })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold outline-none focus:border-[#0054A6]"
                  />

                  {/* Tactile Priority Pills */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'low' as const, en: 'Low', ar: 'عادي', cls: 'bg-slate-800 text-white' },
                        { id: 'medium' as const, en: 'Medium', ar: 'متوسط', cls: 'bg-[#0054A6] text-white' },
                        { id: 'high' as const, en: 'High', ar: 'عالي', cls: 'bg-amber-500 text-white' },
                        { id: 'critical' as const, en: 'Urgent', ar: 'طارئ', cls: 'bg-rose-600 text-white' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSeverity(p.id)}
                        className={`h-9 rounded-xl text-[11px] font-extrabold cursor-pointer transition-all ${
                          severity === p.id
                            ? p.cls
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {isAr ? p.ar : p.en}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={2}
                    value={issueDesc}
                    onChange={(e) => setIssueDesc(e.target.value)}
                    placeholder={pickLang(lang, { en: 'Additional notes (optional)...', ar: 'ملاحظات إضافية (اختياري)...' })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs outline-none focus:border-[#0054A6]"
                  />

                  {/* Multi-Photo Camera + Gallery */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="h-11 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-[#0054A6] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                        <Camera className="w-4 h-4" />
                        <span>{pickLang(lang, { en: 'Take Photo', ar: 'تصوير' })}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            readFilesToBase64(e.target.files, (urls) => setPhotos((p) => [...p, ...urls].slice(0, 5)));
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-[#0054A6] text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                        <Upload className="w-4 h-4 text-[#0054A6]" />
                        <span>
                          {pickLang(lang, { en: 'Upload', ar: 'إرفاق' })} ({photos.length}/5)
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            readFilesToBase64(e.target.files, (urls) => setPhotos((p) => [...p, ...urls].slice(0, 5)));
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    {photos.length > 0 && (
                      <div className="grid grid-cols-4 gap-2 pt-1">
                        {photos.map((src, i) => (
                          <div key={i} className="relative rounded-xl overflow-hidden bg-slate-950 aspect-square">
                            <img src={src} alt={`Asset ${i + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                              className="absolute top-1 end-1 w-5 h-5 rounded-full bg-slate-950/80 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.98 }}
                    disabled={busy}
                    className="w-full h-11 rounded-full bg-gradient-to-r from-[#0B2239] via-[#0054A6] to-[#0284C7] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[#0054A6]/25 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'Submit to Operations', ar: 'إرسال للعمليات' })}</span>
                  </motion.button>
                </form>
              ) : pendingVerify.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <ClipboardCheck className="w-9 h-9 mx-auto opacity-50" />
                  <div className="text-xs font-bold text-slate-500">
                    {pickLang(lang, { en: 'No repairs pending verification.', ar: 'لا توجد إصلاحات بانتظار التحقق.' })}
                  </div>
                </div>
              ) : (
                pendingVerify.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10.5px] font-extrabold">{r.assetCode}</span>
                      <span className="text-[11px] font-mono font-bold text-slate-500">{r.zoneId}</span>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{r.issueTitle}</div>
                    {r.fixSummary && <div className="text-[11px] text-slate-500">{r.fixSummary}</div>}
                    <input
                      type="text"
                      value={verifyNote[r.id] || ''}
                      onChange={(e) => setVerifyNote((p) => ({ ...p, [r.id]: e.target.value }))}
                      placeholder={pickLang(lang, { en: 'Verification note...', ar: 'ملاحظة التحقق...' })}
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="h-9 rounded-xl bg-slate-900 text-white text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'After Photo', ar: 'تصوير بعد الإصلاح' })}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            readFilesToBase64(e.target.files, (urls) =>
                              setVerifyPhotos((p) => ({ ...p, [r.id]: [...(p[r.id] || []), ...urls].slice(0, 5) }))
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0054A6]" />
                        <span>
                          {pickLang(lang, { en: 'Upload', ar: 'إرفاق' })} ({(verifyPhotos[r.id] || []).length})
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            readFilesToBase64(e.target.files, (urls) =>
                              setVerifyPhotos((p) => ({ ...p, [r.id]: [...(p[r.id] || []), ...urls].slice(0, 5) }))
                            );
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyRepair(r.id, true)}
                        className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Verified Fixed', ar: 'تم عمل اللازم' })}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyRepair(r.id, false)}
                        className="h-10 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 text-xs font-extrabold cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Needs Rework', ar: 'يحتاج إعادة عمل' })}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
