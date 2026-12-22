import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import { pickLang, type Language } from '../i18n/translations';
import { Icon3DAssetsGear } from './Rich3DIcons';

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

export function AssetsManagementDashboardView({
  lang,
  onToast,
}: {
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

  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('signage');
  const [newZone, setNewZone] = useState('PZ_A1');
  const [newBay, setNewBay] = useState('');

  const loadData = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    void loadData();
    const t = window.setInterval(() => void loadData(), 6000);
    return () => window.clearInterval(t);
  }, [loadData]);

  const stats = useMemo(() => {
    const operational = assets.filter((a) => a.condition === 'operational').length;
    const openReports = reports.filter((r) => r.stage !== 'verified_closed').length;
    const pendingVerify = reports.filter((r) => r.stage === 'pending_verification').length;
    return { total: assets.length, operational, openReports, pendingVerify };
  }, [assets, reports]);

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
      setSubTab('registry');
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
      if (!res.ok) throw new Error('Assignment failed');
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
      if (!res.ok) throw new Error('Update failed');
      onToast?.('ok', pickLang(lang, { en: 'Marked fixed — Field Inspector notified for on-site verification.', ar: 'تم تأكيد الإصلاح وإشعار المفتش للتحقق الميداني.' }));
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to mark fixed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Icon3DAssetsGear className="w-11 h-11 shrink-0 drop-shadow-sm" />
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              {pickLang(lang, { en: 'PARKING ASSETS LIFECYCLE MANAGEMENT', ar: 'إدارة دورة حياة أصول المواقف' })}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2942] dark:text-white">
              {pickLang(lang, { en: 'Asset Coding, Field Reports & Entity Maintenance', ar: 'ترميز الأصول، بلاغات المفتشين والإسناد للجهات' })}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('registry');
              setShowCreate((s) => !s);
            }}
            className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{pickLang(lang, { en: 'Define Coded Asset', ar: 'تعريف أصل جديد' })}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: isAr ? 'إجمالي الأصول المرمّزة' : 'Total Coded Assets', value: stats.total, icon: Wrench, cls: 'text-teal-600' },
          { label: isAr ? 'أصول تعمل بكفاءة' : 'Operational Assets', value: stats.operational, icon: ShieldCheck, cls: 'text-emerald-600' },
          { label: isAr ? 'بلاغات الصيانة المفتوحة' : 'Open Defect Reports', value: stats.openReports, icon: AlertTriangle, cls: 'text-amber-600' },
          { label: isAr ? 'بانتظار تحقق المفتش' : 'Pending Inspector Verify', value: stats.pendingVerify, icon: ClipboardCheck, cls: 'text-[#0054A6] dark:text-sky-400' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>{k.label}</span>
                <Icon className={`w-4 h-4 ${k.cls}`} />
              </div>
              <div className="mt-1.5 text-2xl font-black text-[#0F2942] dark:text-white">{k.value}</div>
            </div>
          );
        })}
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('reports')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            subTab === 'reports' ? 'bg-[#0054A6] text-white shadow-xs' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {pickLang(lang, { en: `Field Reports & Maintenance (${reports.length})`, ar: `بلاغات الأصول والصيانة (${reports.length})` })}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('registry')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            subTab === 'registry' ? 'bg-teal-600 text-white shadow-xs' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {pickLang(lang, { en: `Coded Assets Registry (${assets.length})`, ar: `سجل الأصول المرمّزة (${assets.length})` })}
        </button>
      </div>

      {/* Define New Coded Asset Form */}
      {showCreate && (
        <form onSubmit={handleCreateAsset} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border-2 border-teal-500/35 shadow-sm space-y-3">
          <div className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
            {pickLang(lang, { en: 'Register & Code New Parking Asset', ar: 'تعريف وترقيم أصل موقف جديد' })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <select value={newType} onChange={(e) => setNewType(e.target.value)} className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold">
              {assetTypes.map((t) => (
                <option key={t.id} value={t.id}>{isAr ? t.ar : t.en} ({t.prefix})</option>
              ))}
            </select>
            <input type="text" value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder={isAr ? 'الرمز (تلقائي إذا فارغ)' : 'Asset Code (auto if empty)'} className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono" />
            <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={isAr ? 'اسم الأصل' : 'Asset Name / Description'} className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={newZone} onChange={(e) => setNewZone(e.target.value)} placeholder="Zone" className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono" />
              <input type="text" value={newBay} onChange={(e) => setNewBay(e.target.value)} placeholder="Bay" className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 text-xs font-bold text-slate-500 cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-extrabold cursor-pointer">{isAr ? 'حفظ الأصل' : 'Save Coded Asset'}</button>
          </div>
        </form>
      )}

      {/* Content Grid */}
      {subTab === 'registry' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {assets.map((a) => (
            <motion.div
              key={a.id}
              whileHover={{ y: -2 }}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-extrabold">{a.code}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  a.condition === 'operational' ? 'bg-emerald-100 text-emerald-800'
                  : a.condition === 'issue_reported' ? 'bg-rose-100 text-rose-800'
                  : a.condition === 'under_maintenance' ? 'bg-amber-100 text-amber-800'
                  : 'bg-sky-100 text-sky-800'
                }`}>
                  {a.condition.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">{isAr ? a.nameAr : a.name}</div>
              <div className="text-xs text-slate-500">{a.zoneId} {a.bayCode ? `· ${a.bayCode}` : ''} · {a.assetType.replace(/_/g, ' ')}</div>
              {a.locationNote && <div className="text-[11px] text-slate-400">{a.locationNote}</div>}
            </motion.div>
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200/80 dark:border-slate-800 text-center space-y-2 text-slate-500">
          <Icon3DAssetsGear className="w-14 h-14 mx-auto opacity-65" />
          <div className="text-sm font-extrabold text-slate-700 dark:text-slate-300">
            {pickLang(lang, { en: 'No asset defect reports yet.', ar: 'لا توجد بلاغات أعطال أصول حالياً.' })}
          </div>
          <p className="text-xs max-w-md mx-auto">
            {pickLang(lang, {
              en: 'Inspectors can report damaged signs, sensors, cameras, or meters directly from the Field Inspector App for Operations assignment & verification.',
              ar: 'يمكن للمفتشين رصد أعطال اللوحات أو المستشعرات أو الكاميرات وإرسالها مباشرة هنا لإسنادها للجهة المعنية والتحقق منها.',
            })}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {reports.map((r) => (
            <div key={r.id} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-black">{r.id}</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-extrabold">{r.assetCode}</span>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                  r.stage === 'reported' ? 'bg-rose-600 text-white'
                  : r.stage === 'assigned_to_entity' ? 'bg-amber-500 text-white'
                  : r.stage === 'pending_verification' ? 'bg-[#0054A6] text-white'
                  : 'bg-emerald-600 text-white'
                }`}>
                  {r.stage.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="text-xs">
                <div className="font-extrabold text-slate-900 dark:text-white">{r.issueTitle}</div>
                <div className="text-slate-500 mt-0.5">{r.assetName} · {r.zoneId} · {isAr ? 'رصد بواسطة:' : 'By:'} {r.reportedBy}</div>
              </div>

              {r.beforePhotos.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {r.beforePhotos.map((src, i) => (
                    <img key={i} src={src} alt={`Before ${i + 1}`} className="w-20 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0" />
                  ))}
                </div>
              )}

              {r.stage === 'reported' && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, { en: 'Assign to Responsible Entity', ar: 'إسناد للجهة المعنية' })}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select value={selectedEntityByRep[r.id] || entities[0]?.id || ''} onChange={(e) => setSelectedEntityByRep((p) => ({ ...p, [r.id]: e.target.value }))} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold">
                      {entities.map((ent) => (
                        <option key={ent.id} value={ent.id}>{isAr ? ent.ar : ent.en}</option>
                      ))}
                    </select>
                    <input type="text" value={entityNoteByRep[r.id] || ''} onChange={(e) => setEntityNoteByRep((p) => ({ ...p, [r.id]: e.target.value }))} placeholder={isAr ? 'ملاحظة للجهة...' : 'Entity note...'} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
                  </div>
                  <button type="button" disabled={busy} onClick={() => void handleAssignEntity(r.id)} className="px-4 py-1.5 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer">
                    {isAr ? 'إسناد للجهة' : 'Assign Entity'}
                  </button>
                </div>
              )}

              {r.stage === 'assigned_to_entity' && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    {isAr ? 'مسند إلى:' : 'Assigned:'} <b>{isAr ? r.assignedEntityAr || r.assignedEntity : r.assignedEntity}</b>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input type="text" value={fixSummaryByRep[r.id] || ''} onChange={(e) => setFixSummaryByRep((p) => ({ ...p, [r.id]: e.target.value }))} placeholder={isAr ? 'ملخص الإصلاح...' : 'Fix summary...'} className="flex-1 min-w-[160px] h-9 px-3 rounded-xl border border-amber-300 bg-white dark:bg-slate-900 text-xs" />
                    <button type="button" disabled={busy} onClick={() => void handleMarkFixed(r.id)} className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {isAr ? 'تم الإصلاح ← تحقق المفتش' : 'Mark Fixed → Verify'}
                    </button>
                  </div>
                </div>
              )}

              {r.stage === 'pending_verification' && (
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 text-xs font-bold text-[#0054A6] dark:text-sky-300">
                  {isAr ? 'بانتظار تحقق المفتش الميداني وإشعار العمليات.' : 'Awaiting Field Inspector on-site verification & closure.'}
                </div>
              )}

              {r.stage === 'verified_closed' && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  ✓ {isAr ? 'تم التحقق والإغلاق بواسطة' : 'Verified & Closed by'} {r.verifiedBy}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
