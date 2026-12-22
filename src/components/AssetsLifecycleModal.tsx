import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Wrench,
  X,
} from 'lucide-react';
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
  locationNote?: string;
  condition: 'operational' | 'issue_reported' | 'under_maintenance' | 'pending_verification';
}

interface AssetReportItem {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  zoneId: string;
  bayCode?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  issueTitle: string;
  issueDescription: string;
  reportedBy: string;
  reportedAt: string;
  beforePhotos: string[];
  stage: 'reported' | 'assigned_to_entity' | 'pending_verification' | 'verified_closed';
  assignedEntity?: string | null;
  assignedEntityAr?: string | null;
  entityNote?: string | null;
  fixSummary?: string | null;
  verifiedBy?: string | null;
  verificationNote?: string | null;
  verificationPhotos: string[];
}

export function AssetsLifecycleModal({
  open,
  onClose,
  lang,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  lang: Language;
  onToast?: (tone: 'ok' | 'err', msg: string) => void;
}) {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<'reports' | 'registry'>('reports');
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [reports, setReports] = useState<AssetReportItem[]>([]);
  const [assetTypes, setAssetTypes] = useState<Array<{ id: string; en: string; ar: string; prefix: string }>>([]);
  const [entities, setEntities] = useState<Array<{ id: string; en: string; ar: string }>>([]);
  const [selectedEntityByRep, setSelectedEntityByRep] = useState<Record<string, string>>({});
  const [entityNoteByRep, setEntityNoteByRep] = useState<Record<string, string>>({});
  const [fixSummaryByRep, setFixSummaryByRep] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  // Create Asset Form
  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('signage');
  const [newZone, setNewZone] = useState('PZ_A1');
  const [newBay, setNewBay] = useState('');

  const loadData = async () => {
    try {
      const res = await authFetch('/api/assets');
      const d = await res.json();
      if (Array.isArray(d.assets)) setAssets(d.assets);
      if (Array.isArray(d.reports)) setReports(d.reports);
      if (Array.isArray(d.assetTypes)) setAssetTypes(d.assetTypes);
      if (Array.isArray(d.entities)) setEntities(d.entities);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadData();
    const t = window.setInterval(() => void loadData(), 6000);
    return () => window.clearInterval(t);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newCode.trim() || undefined,
          name: newName.trim(),
          nameAr: newName.trim(),
          assetType: newType,
          zoneId: newZone.trim() || 'PZ_A1',
          bayCode: newBay.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to define asset');
      onToast?.('ok', pickLang(lang, { en: `Asset ${d.asset.code} registered.`, ar: `تم تعريف وترقيم الأصل ${d.asset.code}.` }));
      setNewCode('');
      setNewName('');
      setNewBay('');
      setShowCreate(false);
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to register asset');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignEntity = async (repId: string) => {
    const entityId = selectedEntityByRep[repId] || entities[0]?.id;
    setBusy(true);
    try {
      const res = await authFetch(`/api/assets/reports/${encodeURIComponent(repId)}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityId, entityNote: entityNoteByRep[repId] || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Assignment failed');
      onToast?.('ok', pickLang(lang, { en: `Assigned ${repId} to responsible entity.`, ar: `تم إسناد البلاغ ${repId} للجهة المعنية.` }));
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to assign');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkFixed = async (repId: string) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/assets/reports/${encodeURIComponent(repId)}/mark-fixed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fixSummary: fixSummaryByRep[repId] || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Update failed');
      onToast?.(
        'ok',
        pickLang(lang, {
          en: `Repair marked done — Inspector notified to verify on-site.`,
          ar: `تم تأكيد تنفيذ الإجراء وإشعار المفتش للتحقق الميداني.`,
        })
      );
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to mark fixed');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1430] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
        className="w-full max-w-3xl max-h-[88dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0E7490] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                {pickLang(lang, { en: 'PARKING ASSETS LIFECYCLE', ar: 'دورة حياة أصول المواقف' })}
              </div>
              <h2 className="text-sm sm:text-base font-extrabold">
                {pickLang(lang, {
                  en: 'Asset Registry, Field Reports & Entity Maintenance',
                  ar: 'تعريف الأصول، بلاغات المفتشين، الإسناد للجهات والتحقق',
                })}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadData()}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab('reports')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                subTab === 'reports' ? 'bg-[#0054A6] text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {pickLang(lang, { en: `Asset Reports (${reports.length})`, ar: `بلاغات الأصول (${reports.length})` })}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('registry')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                subTab === 'registry' ? 'bg-[#0054A6] text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {pickLang(lang, { en: `Asset Registry & Codes (${assets.length})`, ar: `سجل الأصول والترميز (${assets.length})` })}
            </button>
          </div>
          {subTab === 'registry' && (
            <button
              type="button"
              onClick={() => setShowCreate((s) => !s)}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{pickLang(lang, { en: 'Define New Asset', ar: 'تعريف أصل جديد' })}</span>
            </button>
          )}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1 min-h-0">
          {subTab === 'registry' ? (
            <>
              {showCreate && (
                <form
                  onSubmit={handleCreateAsset}
                  className="p-4 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-[#0054A6]/30 space-y-2.5"
                >
                  <div className="text-xs font-extrabold text-[#0054A6] dark:text-sky-300">
                    {pickLang(lang, { en: 'Register & Code Parking Asset', ar: 'تعريف وترقيم أصل موقف جديد' })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value)}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      {assetTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isAr ? t.ar : t.en} ({t.prefix})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value)}
                      placeholder={pickLang(lang, { en: 'Asset Code (auto if empty, e.g. AST-SIGN-006)', ar: 'رمز الأصل (تلقائي إذا تُرك فارغاً)' })}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={pickLang(lang, { en: 'Asset Name / Description', ar: 'اسم / وصف الأصل' })}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newZone}
                        onChange={(e) => setNewZone(e.target.value)}
                        placeholder="Zone (PZ_A1)"
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={newBay}
                        onChange={(e) => setNewBay(e.target.value)}
                        placeholder="Bay (PU_1)"
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 text-xs font-bold text-slate-600 cursor-pointer">
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button type="submit" disabled={busy} className="px-4 py-1.5 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer">
                      {isAr ? 'حفظ الأصل' : 'Save Asset'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {assets.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-extrabold">
                        {a.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          a.condition === 'operational'
                            ? 'bg-emerald-100 text-emerald-800'
                            : a.condition === 'issue_reported'
                              ? 'bg-rose-100 text-rose-800'
                              : a.condition === 'under_maintenance'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {a.condition.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{isAr ? a.nameAr : a.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {a.zoneId} {a.bayCode ? `· ${a.bayCode}` : ''} · {a.assetType.replace(/_/g, ' ')}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : reports.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-slate-500">
              <ClipboardCheck className="w-10 h-10 mx-auto text-slate-300" />
              <div className="text-sm font-bold">
                {pickLang(lang, {
                  en: 'No asset defect reports yet. Field inspectors can report issues directly from the Inspector App.',
                  ar: 'لا توجد بلاغات أصول حالياً. يمكن للمفتشين رصد أي حالة وإرسالها مباشرة من تطبيق المفتش.',
                })}
              </div>
            </div>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-black">{r.id}</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-extrabold">
                      {r.assetCode}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{r.assetName}</span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      r.stage === 'reported'
                        ? 'bg-rose-600 text-white'
                        : r.stage === 'assigned_to_entity'
                          ? 'bg-amber-500 text-white'
                          : r.stage === 'pending_verification'
                            ? 'bg-[#0054A6] text-white'
                            : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {r.stage.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="text-xs">
                  <div className="font-extrabold text-slate-900 dark:text-white">{r.issueTitle}</div>
                  {r.issueDescription && <div className="text-slate-600 dark:text-slate-300 mt-0.5">{r.issueDescription}</div>}
                  <div className="text-[11px] text-slate-500 mt-1">
                    {pickLang(lang, { en: 'Reported by:', ar: 'رصد بواسطة:' })} <b>{r.reportedBy}</b> · {r.zoneId} {r.bayCode ? `/ ${r.bayCode}` : ''}
                  </div>
                </div>

                {r.beforePhotos.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {r.beforePhotos.map((src, i) => (
                      <img key={i} src={src} alt={`Before ${i + 1}`} className="w-20 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0" />
                    ))}
                  </div>
                )}

                {/* Stage 1 -> Assign to Responsible Entity */}
                {r.stage === 'reported' && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, { en: 'Assign to Responsible Entity', ar: 'إسناد للجهة المعنية لاتخاذ الإجراء' })}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={selectedEntityByRep[r.id] || entities[0]?.id || ''}
                        onChange={(e) => setSelectedEntityByRep((p) => ({ ...p, [r.id]: e.target.value }))}
                        className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                      >
                        {entities.map((ent) => (
                          <option key={ent.id} value={ent.id}>
                            {isAr ? ent.ar : ent.en}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={entityNoteByRep[r.id] || ''}
                        onChange={(e) => setEntityNoteByRep((p) => ({ ...p, [r.id]: e.target.value }))}
                        placeholder={pickLang(lang, { en: 'Instructions to entity...', ar: 'توجيهات للجهة المعنية...' })}
                        className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAssignEntity(r.id)}
                      className="px-4 py-2 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {pickLang(lang, { en: 'Assign Entity', ar: 'إسناد للجهة' })}
                    </button>
                  </div>
                )}

                {/* Stage 2 -> Mark Repair Executed & Send to Inspector for Verification */}
                {r.stage === 'assigned_to_entity' && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                    <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      {pickLang(lang, { en: 'Assigned to:', ar: 'مسند إلى:' })}{' '}
                      <b>{isAr ? r.assignedEntityAr || r.assignedEntity : r.assignedEntity}</b>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={fixSummaryByRep[r.id] || ''}
                        onChange={(e) => setFixSummaryByRep((p) => ({ ...p, [r.id]: e.target.value }))}
                        placeholder={pickLang(lang, { en: 'Repair action summary...', ar: 'ملخص الإصلاح المنفذ...' })}
                        className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleMarkFixed(r.id)}
                        className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, { en: 'Mark Fixed → Inspector Verify', ar: 'تم الإصلاح ← تحقق المفتش' })}</span>
                      </button>
                    </div>
                  </div>
                )}

                {r.stage === 'pending_verification' && (
                  <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs font-bold text-[#0054A6] dark:text-sky-300">
                    {pickLang(lang, {
                      en: `Awaiting Field Inspector on-site verification & closure notification.`,
                      ar: `بانتظار تحقق المفتش الميداني وإشعار العمليات بإتمام اللازم.`,
                    })}
                  </div>
                )}

                {r.stage === 'verified_closed' && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 space-y-1.5">
                    <div>
                      ✓ {pickLang(lang, { en: 'Verified by', ar: 'تم التحقق بواسطة' })} {r.verifiedBy}
                      {r.verificationNote ? ` — ${r.verificationNote}` : ''}
                    </div>
                    {r.verificationPhotos.length > 0 && (
                      <div className="flex items-center gap-2 overflow-x-auto">
                        {r.verificationPhotos.map((src, i) => (
                          <img key={i} src={src} alt={`After ${i + 1}`} className="w-20 h-14 object-cover rounded-lg border border-emerald-300 shrink-0" />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
