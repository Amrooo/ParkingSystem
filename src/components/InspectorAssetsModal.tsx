import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, CheckCircle2, ClipboardCheck, Upload, Wrench, X } from 'lucide-react';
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

  if (!open || typeof document === 'undefined') return null;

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
          ? pickLang(lang, { en: `Repair verified & Operations notified!`, ar: `تم تأكيد الإصلاح وإشعار العمليات!` })
          : pickLang(lang, { en: `Reopened for rework & Operations notified.`, ar: `تمت إعادة الفتح وإشعار العمليات.` })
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
    <div
      className="fixed inset-0 z-[1380] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-xl max-h-[88dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0E7490] text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5" />
            <div>
              <div className="text-[10px] font-extrabold uppercase text-sky-200">
                {pickLang(lang, { en: 'PARKING ASSETS LIFECYCLE', ar: 'دورة حياة أصول المواقف' })}
              </div>
              <h2 className="text-sm font-extrabold">
                {pickLang(lang, { en: 'Report Asset Condition & Verify Repairs', ar: 'رصد حالة الأصول والتحقق من الإصلاح' })}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50 dark:bg-slate-800/40 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('report')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
              subTab === 'report' ? 'bg-[#0054A6] text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {pickLang(lang, { en: 'Report Asset Issue', ar: 'رصد حالة وإرسالها للعمليات' })}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('verify')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
              subTab === 'verify' ? 'bg-[#0054A6] text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {pickLang(lang, { en: `Verify Repairs (${pendingVerify.length})`, ar: `التحقق من الإصلاح (${pendingVerify.length})` })}
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 flex-1 min-h-0">
          {subTab === 'report' ? (
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">{pickLang(lang, { en: 'Select Coded Asset', ar: 'اختر الأصل المرمّز' })}</label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {isAr ? a.nameAr : a.name} ({a.zoneId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder={pickLang(lang, { en: 'Issue summary (e.g. Bent sign / Offline sensor)', ar: 'ملخص الحالة (مثال: تلف لوحة / عطل مستشعر)' })}
                  className="col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as any)}
                  className="col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="low">{isAr ? 'أولوية منخفضة' : 'Low Priority'}</option>
                  <option value="medium">{isAr ? 'أولوية متوسطة' : 'Medium Priority'}</option>
                  <option value="high">{isAr ? 'أولوية عالية' : 'High Priority'}</option>
                  <option value="critical">{isAr ? 'حرجة / طارئة' : 'Critical / Urgent'}</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={issueDesc}
                onChange={(e) => setIssueDesc(e.target.value)}
                placeholder={pickLang(lang, { en: 'Detailed field observation...', ar: 'تفاصيل الملاحظة الميدانية...' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />

              {/* Multi-Photo Camera + Upload */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{pickLang(lang, { en: 'Attach Evidence Photos (up to 5)', ar: 'إرفاق صور الحالة (حتى 5 صور)' })}</span>
                  <span className="font-mono text-[11px] text-[#0054A6]">{photos.length}/5</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="min-h-[42px] rounded-xl bg-[#0054A6] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Take Photo', ar: 'تصوير بالكاميرا' })}</span>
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
                  <label className="min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#0054A6]" />
                    <span>{pickLang(lang, { en: 'Upload Photos', ar: 'إرفاق صور' })}</span>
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
                  <div className="grid grid-cols-3 gap-2">
                    {photos.map((src, i) => (
                      <div key={i} className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                        <img src={src} alt={`Asset ${i + 1}`} className="w-full h-18 object-cover" />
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

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#0054A6] to-sky-600 text-white text-xs font-extrabold cursor-pointer shadow-sm"
              >
                {pickLang(lang, { en: 'Send Asset Report to Operations', ar: 'إرسال البلاغ لغرفة العمليات' })}
              </button>
            </form>
          ) : pendingVerify.length === 0 ? (
            <div className="py-10 text-center text-slate-500 space-y-2">
              <ClipboardCheck className="w-9 h-9 mx-auto text-slate-300" />
              <div className="text-xs font-bold">
                {pickLang(lang, { en: 'No repairs pending your verification right now.', ar: 'لا توجد إصلاحات بانتظار التحقق حالياً.' })}
              </div>
            </div>
          ) : (
            pendingVerify.map((r) => (
              <div key={r.id} className="p-3.5 rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-extrabold">{r.assetCode}</span>
                  <span className="text-[11px] font-bold text-[#0054A6]">{r.zoneId}</span>
                </div>
                <div className="text-xs font-extrabold">{r.issueTitle}</div>
                {r.fixSummary && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    <b>{pickLang(lang, { en: 'Entity Action:', ar: 'إجراء الجهة:' })}</b> {r.fixSummary}
                  </div>
                )}
                <input
                  type="text"
                  value={verifyNote[r.id] || ''}
                  onChange={(e) => setVerifyNote((p) => ({ ...p, [r.id]: e.target.value }))}
                  placeholder={pickLang(lang, { en: 'Verification note...', ar: 'ملاحظة التحقق الميداني...' })}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="min-h-[38px] rounded-xl bg-[#0054A6] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'Take After Photo', ar: 'تصوير بعد الإصلاح' })}</span>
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
                  <label className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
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
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyRepair(r.id, true)}
                    className="min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'Verified Fixed', ar: 'تم عمل اللازم' })}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyRepair(r.id, false)}
                    className="min-h-[40px] rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 text-xs font-extrabold cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Not Fixed Yet', ar: 'يحتاج إعادة عمل' })}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
