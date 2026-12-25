import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Code2,
  ExternalLink,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Webhook,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import type { Language } from '../i18n/translations';

export const EnterprisePlatformView: React.FC<{ lang?: Language }> = ({ lang = 'en' }) => {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<'tenants' | 'adapters' | 'api' | 'pdpl'>('tenants');
  const [tenants, setTenants] = useState<any[]>([]);
  const [adapters, setAdapters] = useState<any[]>([]);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [policy, setPolicy] = useState<any>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [editingAdapter, setEditingAdapter] = useState<any | null>(null);
  const [adapterFields, setAdapterFields] = useState<Record<string, string>>({});

  // Forms
  const [tName, setTName] = useState('');
  const [tType, setTType] = useState('municipality');
  const [tEmirate, setTEmirate] = useState('SHJ');
  const [tTariff, setTTariff] = useState(4);
  const [keyLabel, setKeyLabel] = useState('Municipality Open API');
  const [hookUrl, setHookUrl] = useState('https://example.ae/webhooks/saaed');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadAll = async () => {
    const [tenR, adR, keyR, whR, pdR] = await Promise.all([
      authFetch('/api/hub/enterprise/tenants').then((r) => r.json()).catch(() => ({})),
      authFetch('/api/hub/enterprise/adapters').then((r) => r.json()).catch(() => ({})),
      authFetch('/api/hub/enterprise/api-keys').then((r) => r.json()).catch(() => ({})),
      authFetch('/api/hub/enterprise/webhooks').then((r) => r.json()).catch(() => ({})),
      fetch('/api/driver/privacy/policy').then((r) => r.json()).catch(() => ({})),
    ]);
    if (tenR.ok) setTenants(tenR.tenants || []);
    if (adR.ok) setAdapters(adR.adapters || []);
    if (keyR.ok) setApiKeys(keyR.apiKeys || []);
    if (whR.ok) setWebhooks(whR.webhooks || []);
    if (pdR.ok) setPolicy(pdR);
  };

  useEffect(() => {
    loadAll();
  }, []);

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-[#0F2942] dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0054A6]" />
            <span>{isAr ? 'المنصة المؤسسية ومتعدد المستأجرين' : 'Enterprise Platform & Open API'}</span>
          </h1>
          <p className="text-xs text-slate-500">
            {isAr
              ? 'العلامة البيضاء للبلديات، محولات التكامل، مفاتيح API، Webhooks وخصوصية PDPL'
              : 'White-label tenants, 12 integration adapters, OpenAPI 3.1, hashed API keys, webhooks & UAE PDPL'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#0F2942] text-white text-xs font-bold"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>OpenAPI 3.1 JSON</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Sub Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'tenants', label: isAr ? 'الجهات والشركاء' : 'Partner Entities', icon: Building2 },
          { id: 'adapters', label: isAr ? 'محولات التكامل (12)' : 'Integration Adapters (12)', icon: Plug },
          { id: 'api', label: isAr ? 'مفاتيح API و Webhooks' : 'API Keys & Webhooks', icon: KeyRound },
          { id: 'pdpl', label: isAr ? 'حماية البيانات (PDPL)' : 'UAE PDPL Privacy', icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                active
                  ? 'bg-[#0F2942] text-white dark:bg-sky-500 shadow-sm'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TENANTS */}
      {subTab === 'tenants' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!tName.trim()) return;
              const r = await authFetch('/api/hub/enterprise/tenants', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: tName, type: tType, defaultEmirate: tEmirate, defaultPeakTariffAed: tTariff }),
              });
              const j = await r.json();
              if (j.ok) {
                setTName('');
                notify(isAr ? 'تم إنشاء المستأجر الجديد' : 'Tenant created');
                loadAll();
              } else notify(j.error || 'Error');
            }}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input value={tName} onChange={(e) => setTName(e.target.value)} placeholder={isAr ? 'اسم البلدية / المشغل' : 'Municipality / Operator name'} className="sm:col-span-2 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold" />
            <select value={tType} onChange={(e) => setTType(e.target.value)} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
              <option value="municipality">Municipality</option>
              <option value="private_operator">Private Operator</option>
              <option value="mall">Mall</option>
              <option value="hospital">Hospital</option>
              <option value="university">University</option>
            </select>
            <select value={tEmirate} onChange={(e) => setTEmirate(e.target.value)} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
              {['AUH', 'DXB', 'SHJ', 'AJM', 'RAK', 'UAQ', 'FUJ'].map((em) => <option key={em} value={em}>{em}</option>)}
            </select>
            <button type="submit" className="h-9 rounded-xl bg-[#0054A6] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'تسجيل جهة' : 'Register Entity'}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {tenants.map((ten) => (
              <div key={ten.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl text-white font-black text-xs flex items-center justify-center" style={{ background: ten.primaryColor || '#0F2942' }}>
                      {ten.logoText}
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">{isAr ? ten.nameAr : ten.name}</div>
                      <div className="text-[10.5px] font-mono text-slate-500">{ten.defaultEmirate} · {ten.type}</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">{ten.status}</span>
                </div>
                <div className="text-[11px] text-slate-500 flex justify-between">
                  <span>Zones: {ten.zoneIds?.length ? ten.zoneIds.join(', ') : 'Pending assignment'}</span>
                  <span className="font-mono font-bold">AED {ten.defaultPeakTariffAed}/h</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADAPTERS (Clickable cards open Integration Setup Modal) */}
      {subTab === 'adapters' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {adapters.map((a) => (
              <div
                key={a.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setEditingAdapter(a);
                  const init: Record<string, string> = {};
                  (a.envKeyNames || []).forEach((k: string) => {
                    init[k] = '';
                  });
                  setAdapterFields(init);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setEditingAdapter(a);
                    const init: Record<string, string> = {};
                    (a.envKeyNames || []).forEach((k: string) => {
                      init[k] = '';
                    });
                    setAdapterFields(init);
                  }
                }}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0054A6] hover:shadow-md transition-all cursor-pointer space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{a.name}</div>
                    <div className="text-[10px] uppercase font-mono text-slate-400">{a.category}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${a.mode === 'configured' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {a.mode === 'configured' ? 'CONNECTED' : 'CONFIGURE'}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 truncate">Fields: {a.envKeyNames.join(', ')}</div>
                <div className="pt-1 flex items-center justify-between text-[11px] font-bold text-[#0054A6]">
                  <span>{isAr ? 'اضغط لإدخال بيانات الربط →' : 'Click to Configure & Integrate →'}</span>
                </div>
              </div>
            ))}
          </div>

          {editingAdapter && (
            <div
              className="fixed inset-0 z-[1300] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setEditingAdapter(null)}
            >
              <form
                onClick={(e) => e.stopPropagation()}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await authFetch(`/api/hub/enterprise/adapters/${editingAdapter.id}/configure`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ fields: adapterFields }),
                  });
                  const j = await r.json();
                  if (j.ok) {
                    notify(j.message || 'Integration saved');
                    setEditingAdapter(null);
                    loadAll();
                  } else {
                    notify(j.error || 'Please fill required fields');
                  }
                }}
                className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
              >
                <div className="bg-gradient-to-r from-[#0F2942] to-[#0054A6] px-5 py-4 text-white">
                  <div className="text-[10px] uppercase font-mono text-sky-200">{editingAdapter.category}</div>
                  <div className="text-base font-black">{editingAdapter.name}</div>
                </div>
                <div className="p-5 space-y-3">
                  {(editingAdapter.envKeyNames || []).map((keyName: string) => (
                    <label key={keyName} className="block space-y-1">
                      <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">{keyName}</span>
                      <input
                        type={/SECRET|KEY|TOKEN|PASS/i.test(keyName) ? 'password' : 'text'}
                        value={adapterFields[keyName] || ''}
                        onChange={(e) => setAdapterFields((prev) => ({ ...prev, [keyName]: e.target.value }))}
                        placeholder={/URL|ENDPOINT/i.test(keyName) ? 'https://api.partner.ae/v1' : `Enter ${keyName}`}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                      />
                    </label>
                  ))}
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await authFetch(`/api/hub/enterprise/adapters/${editingAdapter.id}/test`, { method: 'POST' });
                        const j = await r.json();
                        notify(j.message || 'Tested');
                      }}
                      className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'اختبار الاتصال' : 'Ping Test'}
                    </button>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setEditingAdapter(null)} className="h-9 px-3 text-xs font-bold text-slate-500 cursor-pointer">
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button type="submit" className="h-9 px-4 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer">
                        {isAr ? 'حفظ وربط' : 'Save & Integrate'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {/* API KEYS & WEBHOOKS */}
      {subTab === 'api' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-sm font-extrabold flex items-center gap-1.5"><KeyRound className="w-4 h-4 text-[#0054A6]" /><span>{isAr ? 'مفاتيح API (مشفّرة SHA-256)' : 'Tenant API Keys (SHA-256 Hashed)'}</span></div>
            <div className="flex gap-2">
              <input value={keyLabel} onChange={(e) => setKeyLabel(e.target.value)} className="flex-1 h-9 px-3 rounded-xl border text-xs font-bold" />
              <button
                type="button"
                onClick={async () => {
                  const r = await authFetch('/api/hub/enterprise/api-keys', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ label: keyLabel }),
                  });
                  const j = await r.json();
                  if (j.ok) {
                    setNewRawKey(j.oneTimeRawKey);
                    notify('Key generated — copy now (shown once)');
                    loadAll();
                  }
                }}
                className="h-9 px-4 rounded-xl bg-[#0054A6] text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? 'توليد' : 'Mint Key'}
              </button>
            </div>
            {newRawKey && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] font-mono break-all text-amber-900">
                <strong>One-time key (copy now):</strong> {newRawKey}
              </div>
            )}
            <div className="space-y-1.5">
              {apiKeys.map((k) => (
                <div key={k.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div>
                    <div className="font-bold">{k.label}</div>
                    <div className="font-mono text-[10px] text-slate-500">{k.prefix} · {k.rateLimitPerMin}/min {k.revokedAt ? '· REVOKED' : ''}</div>
                  </div>
                  {!k.revokedAt && (
                    <button type="button" onClick={async () => { await authFetch(`/api/hub/enterprise/api-keys/${k.id}`, { method: 'DELETE' }); loadAll(); }} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-sm font-extrabold flex items-center gap-1.5"><Webhook className="w-4 h-4 text-emerald-600" /><span>Webhooks</span></div>
            <div className="flex gap-2">
              <input value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} className="flex-1 h-9 px-3 rounded-xl border text-xs font-mono" />
              <button
                type="button"
                onClick={async () => {
                  const r = await authFetch('/api/hub/enterprise/webhooks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: hookUrl }),
                  });
                  const j = await r.json();
                  if (j.ok) { notify('Webhook registered'); loadAll(); } else notify(j.error || 'Error');
                }}
                className="h-9 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? 'إضافة' : 'Register'}
              </button>
            </div>
            <div className="space-y-1.5">
              {webhooks.map((w) => (
                <div key={w.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="min-w-0">
                    <div className="font-mono font-bold truncate">{w.url}</div>
                    <div className="text-[10px] text-slate-500">{w.events.join(', ')}</div>
                  </div>
                  <button type="button" onClick={async () => { await authFetch(`/api/hub/enterprise/webhooks/${w.id}`, { method: 'DELETE' }); loadAll(); }} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* UAE PDPL PRIVACY */}
      {subTab === 'pdpl' && policy && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-sm font-black text-[#0F2942] dark:text-white">{policy.framework}</div>
          <p className="text-xs text-slate-600 dark:text-slate-300">{isAr ? policy.summaryAr : policy.summaryEn}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><strong>Non-violation plate reads:</strong> {policy.retentionDays?.plateReadNoViolation} days</div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><strong>Violation evidence photos:</strong> {policy.retentionDays?.evidencePhotosViolation} days</div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800"><strong>VAT Tax Invoices (FTA):</strong> {policy.retentionDays?.vatFinancialInvoices} days</div>
          </div>
        </div>
      )}
    </div>
  );
};
