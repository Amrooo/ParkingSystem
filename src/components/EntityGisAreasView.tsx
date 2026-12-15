import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Code2,
  Layers,
  MapPin,
  Play,
  Plus,
  Radio,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { CameraUnit, IncomingGisArea, ParkingHubState } from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

interface EntityGisAreasViewProps {
  state: ParkingHubState;
  lang: Language;
  onRefreshState: () => Promise<void> | void;
  onLocateZone?: (zoneId: string) => void;
}

export function EntityGisAreasView({
  state,
  lang,
  onRefreshState,
  onLocateZone,
}: EntityGisAreasViewProps) {
  const isAr = lang === 'ar';
  const [activeSubTab, setActiveSubTab] = useState<'incoming' | 'cameras'>('incoming');
  const [showApiSpec, setShowApiSpec] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Per-incoming-area selected Fines & Rules Template + Entity
  const [selectedConfigByArea, setSelectedConfigByArea] = useState<Record<string, string>>({});
  const [selectedEntityByArea, setSelectedEntityByArea] = useState<Record<string, string>>({});

  // Per-parking-area Site Camera integration state
  const [selectedZoneForCameras, setSelectedZoneForCameras] = useState<string>(
    state.zones[0]?.id || ''
  );
  const [addCamOpen, setAddCamOpen] = useState(false);
  const [camName, setCamName] = useState('');
  const [camKind, setCamKind] = useState<CameraUnit['kind']>('Fixed ANPR');
  const [camProtocol, setCamProtocol] = useState<NonNullable<CameraUnit['streamProtocol']>>('RTSP');
  const [camStreamUrl, setCamStreamUrl] = useState('');
  const [camVendor, setCamVendor] = useState('Hikvision / ONVIF Smart VMS');
  const [camAnprEnabled, setCamAnprEnabled] = useState(true);
  const [liveStreamCam, setLiveStreamCam] = useState<CameraUnit | null>(null);

  const incomingAreas = state.incomingGisAreas || [];
  const pendingAreas = useMemo(
    () => incomingAreas.filter((a) => a.status === 'pending_activation'),
    [incomingAreas]
  );

  const effectiveZoneId =
    state.zones.some((z) => z.id === selectedZoneForCameras)
      ? selectedZoneForCameras
      : state.zones[0]?.id || '';

  const camerasInZone = useMemo(
    () => state.cameras.filter((c) => c.zoneId === effectiveZoneId),
    [state.cameras, effectiveZoneId]
  );

  const handleSimulateEntityPush = async (preset: 'ajman_corniche' | 'al_jurf') => {
    setBusyId(`sim-${preset}`);
    setBanner(null);
    try {
      const res = await authFetch('/api/hub/incoming-gis-areas/simulate-entity-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulation failed');
      setBanner({
        tone: 'ok',
        text: pickLang(lang, {
          en: `Received GIS scan "${data.incomingArea?.areaName}" from ${data.incomingArea?.sourceEntityName}. Select a Fines & Rules Template below to activate.`,
          ar: `تم استلام مسح GIS للمنطقة "${data.incomingArea?.areaNameAr || data.incomingArea?.areaName}". اختر قالب الغرامات والقواعد أدناه للتفعيل.`,
        }),
      });
      await onRefreshState();
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to simulate entity GIS push' });
    } finally {
      setBusyId(null);
    }
  };

  const handleActivateGisArea = async (area: IncomingGisArea) => {
    setBusyId(area.id);
    setBanner(null);
    const configId = selectedConfigByArea[area.id] || state.activeConfigId;
    const entityId = selectedEntityByArea[area.id] || state.entities?.[0]?.id;
    try {
      const res = await authFetch(`/api/hub/incoming-gis-areas/${encodeURIComponent(area.id)}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ configId, entityId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Activation failed');
      setBanner({
        tone: 'ok',
        text: pickLang(lang, {
          en: `Activated "${area.areaName}" (${data.zone?.code}) with rules template & site camera — now live across Digital Twin, Field Inspector & Customer App.`,
          ar: `تم تفعيل "${area.areaNameAr || area.areaName}" (${data.zone?.code}) مع قالب الغرامات وكاميرا الموقع بنجاح.`,
        }),
      });
      if (data.zone?.id) setSelectedZoneForCameras(data.zone.id);
      await onRefreshState();
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to activate GIS area' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectGisArea = async (areaId: string) => {
    setBusyId(areaId);
    setBanner(null);
    try {
      const res = await authFetch(`/api/hub/incoming-gis-areas/${encodeURIComponent(areaId)}/reject`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Reject failed');
      await onRefreshState();
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Reject failed' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSiteCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveZoneId || !camName.trim()) return;
    setBusyId('add-cam');
    setBanner(null);
    try {
      const res = await authFetch(`/api/hub/zones/${encodeURIComponent(effectiveZoneId)}/cameras`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: camName.trim(),
          kind: camKind,
          streamProtocol: camProtocol,
          streamUrl: camStreamUrl.trim() || undefined,
          vendor: camVendor.trim(),
          anprEnabled: camAnprEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add camera');
      setCamName('');
      setCamStreamUrl('');
      setAddCamOpen(false);
      setBanner({
        tone: 'ok',
        text: pickLang(lang, {
          en: `Integrated site camera "${data.camera?.name}" (${data.camera?.streamProtocol}) into ${effectiveZoneId}.`,
          ar: `تم ربط الكاميرا "${data.camera?.name}" بنجاح في المنطقة ${effectiveZoneId}.`,
        }),
      });
      await onRefreshState();
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to integrate camera' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCamera = async (camId: string) => {
    setBusyId(camId);
    try {
      const res = await authFetch(`/api/hub/cameras/${encodeURIComponent(camId)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      await onRefreshState();
    } catch (err) {
      setBanner({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to delete camera' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Sub-Navigation */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0054A6]/12 border border-[#0054A6]/25 text-[#0054A6] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {pickLang(lang, {
                en: 'Entity GIS Areas & Per-Site Cameras (VMS)',
                ar: 'تكامل خرائط GIS للجهات وكاميرات المواقع',
              })}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {pickLang(lang, {
                en: 'Receive scanned GIS parking layers from any partner entity, assign Fines & Rules Templates, activate areas, and integrate per-site live cameras.',
                ar: 'استقبال طبقات GIS الممسوحة من الجهات الشريكة، اختيار قالب الغرامات والقواعد وتفعيلها، وربط كاميرات البث المباشر لكل موقف.',
              })}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('incoming')}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'incoming'
                ? 'bg-[#0054A6] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isAr ? 'مناطق GIS الواردة' : 'Incoming Entity GIS Areas'}</span>
            {pendingAreas.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-black">
                {pendingAreas.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('cameras')}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'cameras'
                ? 'bg-[#0F2942] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>{isAr ? 'كاميرات المواقع والبث المباشر' : 'Site Cameras & Live Streams'}</span>
            <span className="px-1.5 py-0.2 rounded-full bg-black/15 font-mono text-[10px]">
              {state.cameras.length}
            </span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            banner.tone === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: INCOMING ENTITY GIS AREAS & TEMPLATE ACTIVATION */}
      {activeSubTab === 'incoming' ? (
        <div className="space-y-4">
          {/* Entity GIS Webhook Spec & Live Test Push Bar */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-2xs">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-sky-500/12 text-[#0054A6] dark:text-sky-400 flex items-center justify-center">
                  <Code2 className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {isAr
                      ? 'واجهة استقبال طبقات GIS من أي جهة (Webhook API)'
                      : 'Partner Entity GIS Ingestion Webhook'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    POST /api/v1/integrations/gis-areas · GeoJSON / LiDAR Layers
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleSimulateEntityPush('ajman_corniche')}
                  className="px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>
                    {busyId === 'sim-ajman_corniche'
                      ? '...'
                      : isAr
                        ? 'محاكاة إرسال Guide Digital (كورنيش عجمان)'
                        : 'Test Entity Push · Guide Digital (Corniche)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleSimulateEntityPush('al_jurf')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>
                    {busyId === 'sim-al_jurf'
                      ? '...'
                      : isAr
                        ? 'محاكاة إرسال بلدية عجمان (الجرف)'
                        : 'Test Entity Push · Ajman Mun. (Al Jurf)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowApiSpec((v) => !v)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isAr ? 'مواصفة JSON' : 'API Schema'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showApiSpec ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            {showApiSpec && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <pre
                  dir="ltr"
                  className="p-3 rounded-xl bg-slate-950 text-sky-300 text-[11px] font-mono overflow-x-auto leading-relaxed"
                >
{`POST /api/v1/integrations/gis-areas
Content-Type: application/json

{
  "sourceEntityId": "ENT-GUIDE-DIGITAL",
  "sourceEntityName": "Guide Digital · Ajman Smart Mobility",
  "sourceVendor": "Guide Digital LiDAR Scanner v2.4",
  "areaName": "Ajman Corniche Sector B",
  "areaCode": "AJ-CORN-B",
  "zoneCode": "PZ_AC2",
  "emirate": "Ajman",
  "mapRevision": 3,
  "centerLat": 25.4142,
  "centerLng": 55.4316,
  "slots": [
    { "code": "AC_1", "type": "POD", "lat": 25.4142, "lng": 55.4316, "polygon": [...] },
    { "code": "AC_2", "type": "Standard", "lat": 25.4142, "lng": 55.4317 },
    { "code": "RES_1", "type": "Restricted", "lat": 25.4145, "lng": 55.4316, "rulesNote": "Fire Hydrant" }
  ]
}`}
                </pre>
              </div>
            )}
          </div>

          {/* Incoming GIS Areas Grid */}
          {incomingAreas.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
              <Layers className="w-9 h-9 text-slate-400 mx-auto" />
              <div className="text-sm font-extrabold text-slate-800 dark:text-white">
                {isAr
                  ? 'لا توجد مناطق GIS واردة قيد التفعيل حالياً'
                  : 'No Incoming Entity GIS Areas Pending Activation'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {isAr
                  ? 'عندما ترسل أي جهة (مثل Guide Digital أو البلدية) خريطة GIS جديدة عبر التكامل، ستظهر هنا لتحديد قالب الغرامات وتفعيلها.'
                  : 'Whenever a partner entity (e.g. Guide Digital or Municipality) pushes scanned GIS layers via the integration webhook, it appears here for Fines & Rules Template assignment and activation.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {incomingAreas.map((area) => {
                const chosenCfgId = selectedConfigByArea[area.id] || area.selectedConfigId || state.activeConfigId;
                const chosenCfg = state.configs.find((c) => c.id === chosenCfgId) || state.configs[0];
                const chosenEntityId = selectedEntityByArea[area.id] || area.selectedEntityId || state.entities?.[0]?.id || '';
                const parkableTotal =
                  area.bayMix.standard + area.bayMix.pod + area.bayMix.ev + area.bayMix.premium;
                const isActivated = area.status === 'activated';
                const isRejected = area.status === 'rejected';

                return (
                  <div
                    key={area.id}
                    className={`rounded-2xl bg-white dark:bg-[#111827] border p-4 space-y-3.5 shadow-2xs ${
                      isActivated
                        ? 'border-emerald-300/80 dark:border-emerald-800'
                        : isRejected
                          ? 'border-slate-200 dark:border-slate-800 opacity-65'
                          : 'border-sky-300/90 dark:border-sky-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-[#0054A6]/12 text-[#0054A6] dark:text-sky-300 font-mono text-[10.5px] font-extrabold">
                            {area.zoneCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              isActivated
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isRejected
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {isActivated
                              ? isAr
                                ? 'مفعّلة ونشطة'
                                : 'Activated & Live'
                              : isRejected
                                ? isAr
                                  ? 'مرفوضة'
                                  : 'Rejected'
                                : isAr
                                  ? 'بانتظار التفعيل'
                                  : 'Pending Activation'}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                          {isAr ? area.areaNameAr || area.areaName : area.areaName}
                        </h3>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {area.sourceEntityName} · {area.sourceVendor} · Rev {area.mapRevision}
                        </div>
                      </div>
                      <span className="font-mono text-[10.5px] text-slate-400 shrink-0">
                        {new Date(area.receivedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* GIS Layers & Bay Mix Breakdown (like Parking Pilot) */}
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                        <span>
                          {isAr ? `طبقات GIS (${area.layers.length})` : `GIS Layers & Scanned Slots (${area.layers.length})`}
                        </span>
                        <span className="font-mono text-[#0054A6] dark:text-sky-400">
                          {parkableTotal} {isAr ? 'موقف' : 'Parkable'} + {area.bayMix.restricted}{' '}
                          {isAr ? 'محظور' : 'Restricted'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {area.layers.map((ly) => (
                          <div
                            key={ly.name}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-[10.5px] flex items-center justify-between gap-1.5"
                          >
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-200 truncate">
                              {ly.name}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-900 font-mono font-extrabold text-slate-600 dark:text-slate-300 shrink-0">
                              {ly.featureCount}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Fines & Rules Template Selector + Activation Controls */}
                    {!isActivated && !isRejected ? (
                      <div className="space-y-2.5 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              {isAr ? 'قالب الغرامات والقواعد' : 'Fines & Rules Template'}
                            </label>
                            <select
                              value={chosenCfgId}
                              onChange={(e) =>
                                setSelectedConfigByArea((prev) => ({ ...prev, [area.id]: e.target.value }))
                              }
                              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100"
                            >
                              {state.configs.map((cfg) => (
                                <option key={cfg.id} value={cfg.id}>
                                  {cfg.name} (NP: {cfg.fines.nonPaymentAed} · POD: {cfg.fines.podMisuseAed} AED)
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              {isAr ? 'الجهة المالكة' : 'Owning Entity'}
                            </label>
                            <select
                              value={chosenEntityId}
                              onChange={(e) =>
                                setSelectedEntityByArea((prev) => ({ ...prev, [area.id]: e.target.value }))
                              }
                              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100"
                            >
                              {(state.entities || []).map((ent) => (
                                <option key={ent.id} value={ent.id}>
                                  {isAr ? ent.nameAr : ent.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {chosenCfg && (
                          <div className="px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/60 text-[11px] font-mono text-slate-700 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                            <span>Grace: {chosenCfg.enforcement.initialGraceMin}m</span>
                            <span>Non-Pay: AED {chosenCfg.fines.nonPaymentAed}</span>
                            <span>POD: AED {chosenCfg.fines.podMisuseAed}</span>
                            <span>Restricted: AED {chosenCfg.fines.restrictedZoneAed}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={busyId === area.id}
                            onClick={() => void handleActivateGisArea(area)}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {busyId === area.id
                                ? '...'
                                : isAr
                                  ? 'تفعيل منطقة المواقف'
                                  : 'Activate Parking Area'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === area.id}
                            onClick={() => void handleRejectGisArea(area.id)}
                            className="py-2.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            {isAr ? 'رفض' : 'Reject'}
                          </button>
                        </div>
                      </div>
                    ) : isActivated ? (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {isAr ? 'مفعّلة بقالب:' : 'Live Template:'} {chosenCfg?.name}
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          {area.activatedZoneId && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedZoneForCameras(area.activatedZoneId!);
                                setActiveSubTab('cameras');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Video className="w-3.5 h-3.5 text-[#0054A6]" />
                              <span>{isAr ? 'الكاميرات' : 'Site Cameras'}</span>
                            </button>
                          )}
                          {area.activatedZoneId && onLocateZone && (
                            <button
                              type="button"
                              onClick={() => onLocateZone(area.activatedZoneId!)}
                              className="px-2.5 py-1 rounded-lg bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>{isAr ? 'الخريطة' : 'Open Map'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: PER-PARKING-AREA SITE CAMERAS MANAGEMENT (VMS) & LIVE STREAMING */
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                {isAr ? 'اختر منطقة المواقف:' : 'Parking Area / Zone:'}
              </label>
              <select
                value={effectiveZoneId}
                onChange={(e) => setSelectedZoneForCameras(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
              >
                {state.zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.areaName || z.name} ({z.code}) — {state.cameras.filter((c) => c.zoneId === z.id).length} cams
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setAddCamOpen((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'ربط كاميرا موقع جديدة' : 'Integrate Site Camera'}</span>
            </button>
          </div>

          {addCamOpen && (
            <form
              onSubmit={handleAddSiteCamera}
              className="rounded-2xl bg-white dark:bg-[#111827] border-2 border-[#0054A6]/40 p-4 space-y-3 shadow-sm"
            >
              <div className="text-xs font-extrabold text-[#0054A6] dark:text-sky-400">
                {isAr ? 'إضافة كاميرا جديدة وربط البث المباشر' : 'Connect New Site Camera & Live Stream'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'اسم الكاميرا' : 'Camera Name'}
                  </label>
                  <input
                    required
                    type="text"
                    value={camName}
                    onChange={(e) => setCamName(e.target.value)}
                    placeholder="e.g. Gate B · Entry ANPR Pole"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'نوع الكاميرا' : 'Camera Type'}
                  </label>
                  <select
                    value={camKind}
                    onChange={(e) => setCamKind(e.target.value as CameraUnit['kind'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="Fixed ANPR">Fixed ANPR</option>
                    <option value="PTZ Dome">PTZ Dome</option>
                    <option value="Facility Entry">Facility Entry</option>
                    <option value="Vehicle-Mounted">Vehicle-Mounted</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'بروتوكول البث المباشر' : 'Live Stream Protocol'}
                  </label>
                  <select
                    value={camProtocol}
                    onChange={(e) => setCamProtocol(e.target.value as NonNullable<CameraUnit['streamProtocol']>)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="RTSP">RTSP (H.264 / H.265)</option>
                    <option value="HLS">HLS (.m3u8)</option>
                    <option value="WebRTC">WebRTC (Ultra Low-Latency)</option>
                    <option value="HTTP-MJPEG">HTTP-MJPEG</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'رابط البث المباشر (RTSP / HLS / WebRTC)' : 'Live Stream Endpoint URL'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={camStreamUrl}
                    onChange={(e) => setCamStreamUrl(e.target.value)}
                    placeholder="rtsp://vms.site.local:554/stream1 or https://.../live.m3u8"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isAr ? 'الشركة المصنعة / VMS' : 'Camera Vendor / VMS'}
                  </label>
                  <input
                    type="text"
                    value={camVendor}
                    onChange={(e) => setCamVendor(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={camAnprEnabled}
                    onChange={(e) => setCamAnprEnabled(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>{isAr ? 'تفعيل قراءة اللوحات (ANPR)' : 'Enable Real-Time ANPR Recognition'}</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAddCamOpen(false)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={busyId === 'add-cam'}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {isAr ? 'حفظ وربط الكاميرا' : 'Save & Connect Stream'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Cameras Grid for Selected Parking Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {camerasInZone.map((cam) => (
              <div
                key={cam.id}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-2xs flex flex-col"
              >
                <div className="relative h-36 bg-slate-950 overflow-hidden">
                  <img
                    src={cam.feedImage}
                    alt={cam.name}
                    className="w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute top-2.5 start-2.5 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-extrabold inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      {cam.status.toUpperCase()}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-900/80 text-sky-300 font-mono text-[10px] font-bold">
                      {cam.streamProtocol || 'RTSP'} · {cam.fps} FPS
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiveStreamCam(cam)}
                    className="absolute bottom-2.5 end-2.5 px-2.5 py-1 rounded-xl bg-[#0054A6] hover:bg-[#0284C7] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-md cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isAr ? 'بث مباشر' : 'Live Stream'}</span>
                  </button>
                </div>
                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {cam.name}
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">
                        {cam.id}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {cam.kind} · {cam.resolution || '1080p'} · {cam.anprEnabled ? 'ANPR Active' : 'VMS Only'}
                    </div>
                    {cam.streamUrl && (
                      <div className="mt-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 font-mono text-[10px] text-slate-600 dark:text-slate-300 truncate">
                        {cam.streamUrl}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[10.5px] font-semibold text-slate-500">
                      {cam.vendor || 'ONVIF VMS'}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === cam.id}
                      onClick={() => void handleDeleteCamera(cam.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title={isAr ? 'حذف الكاميرا' : 'Remove camera'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Camera Stream Modal */}
      {liveStreamCam && (
        <div
          className="fixed inset-0 z-[1300] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLiveStreamCam(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-3xl bg-slate-950 border border-slate-700 shadow-2xl overflow-hidden text-white"
          >
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                <div>
                  <div className="text-sm font-extrabold">{liveStreamCam.name}</div>
                  <div className="text-[11px] font-mono text-sky-300">
                    {liveStreamCam.streamProtocol || 'RTSP'} · {liveStreamCam.streamUrl || 'rtsp://vms.saaed.ae/live'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveStreamCam(null)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative aspect-video bg-black flex items-center justify-center">
              {liveStreamCam.streamUrl && /\.(mp4|webm|m3u8)(\?|$)/i.test(liveStreamCam.streamUrl) ? (
                <video
                  src={liveStreamCam.streamUrl}
                  autoPlay
                  muted
                  controls
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={liveStreamCam.feedImage}
                  alt={liveStreamCam.name}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute top-3 start-3 px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 font-mono text-[11px] text-emerald-300">
                LIVE · {liveStreamCam.fps} FPS · {liveStreamCam.resolution || '4K'} ·{' '}
                {liveStreamCam.anprEnabled ? 'ANPR PIPELINE ON' : 'MONITOR ONLY'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
