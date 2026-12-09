import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Check,
  Copy,
  CreditCard,
  FileDown,
  KeyRound,
  Play,
  RefreshCw,
  ScanLine,
  Send,
  Server,
} from 'lucide-react';
import type { HubEvent, ParkingHubState, UserRole } from '../types/parkingHub';
import { ConnectionStatusLabel } from './StatusText';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { PatrolRobotSvgIcon } from './UaePlateAndDossier';
import { JourneySimulatorPanel } from './JourneySimulatorPanel';
import { authFetch } from '../utils/authClient';

interface IntegrationHubViewProps {
  state: ParkingHubState;
  lang?: Language;
  sseConnected: boolean;
  userRole?: UserRole;
  onRefreshState: () => Promise<void>;
}

const PRESETS = [
  {
    id: 'anpr_inbound',
    labelEn: 'Inbound: ANPR Plate Read (Abu Dhabi)',
    labelAr: 'وارد: قراءة لوحة أبوظبي ANPR',
    endpoint: '/api/hub/ingest/anpr',
    payload: {
      plate: 'AD 5 77102',
      confidence: 0.985,
      sourceType: 'Camera',
      sourceId: 'CAM-A02',
      zoneId: 'PZ_A1',
      spaceId: 'A05',
      vehicleType: 'Nissan Patrol (White)',
    },
  },
  {
    id: 'rms_inbound',
    labelEn: 'Inbound: RMS Robot Telemetry',
    labelAr: 'وارد: قياسات روبوت الدورية RMS',
    endpoint: '/api/hub/ingest/rms',
    payload: {
      robotId: 'rover-03',
      status: 'patrolling',
      battery1: 89,
      battery2: 87,
      zoneId: 'PZ_D4',
      x: 706,
      y: 260,
      speedMps: 1.3,
      currentTask: 'Patrolling EV & POD Hub via external RMS webhook',
    },
  },
  {
    id: 'camera_inbound',
    labelEn: 'Inbound: VMS Camera Health',
    labelAr: 'وارد: حالة كاميرا المراقبة VMS',
    endpoint: '/api/hub/ingest/camera',
    payload: {
      cameraId: 'CAM-C01',
      status: 'online',
      fps: 30,
      bitrateKbps: 4320,
      anprEnabled: true,
    },
  },
  {
    id: 'lidar_sitemap',
    labelEn: 'Inbound: LiDAR 3D Site Map & Slots',
    labelAr: 'وارد: مسح LiDAR وتخطيط المواقف',
    endpoint: '/api/hub/ingest/lidar-map',
    payload: {
      scannerId: 'HESAI-XT32-SLAM-04',
      area: {
        name: 'Corniche West Auto-Mapped Lot',
        code: 'PA-CORN-W',
        district: 'Corniche West Sector',
      },
      entityId: 'ENT-ADM',
      zone: {
        code: 'PZ_CORN_W',
        name: 'Corniche West LiDAR Sector',
        category: 'EV & POD',
        lat: 24.4981,
        lng: 54.3519,
        polygon: [
          { lat: 24.4984, lng: 54.3514 },
          { lat: 24.4984, lng: 54.3524 },
          { lat: 24.4978, lng: 54.3524 },
          { lat: 24.4978, lng: 54.3514 },
        ],
        tariffPeakAed: 6,
        tariffOffPeakAed: 3,
      },
      slots: [
        { code: 'CW01', type: 'Standard', lat: 24.49818, lng: 54.35182, confidence: 0.994, cameraId: 'CAM-CW01' },
        { code: 'CW02', type: 'Standard', lat: 24.49813, lng: 54.35182, confidence: 0.991, cameraId: 'CAM-CW01' },
        { code: 'CW03', type: 'EV', lat: 24.49808, lng: 54.35182, confidence: 0.996, cameraId: 'CAM-CW01' },
        { code: 'CW04', type: 'POD', lat: 24.49803, lng: 54.35182, confidence: 0.995, cameraId: 'CAM-CW01' },
      ],
      cameras: [
        { id: 'CAM-CW01', name: 'Corniche West Dual ANPR Mast', kind: 'Fixed ANPR', fps: 30 },
      ],
    },
  },
  {
    id: 'rms_contract_arrival',
    labelEn: 'RMS 1.0: Arrival RAK M 88041 (PU_16)',
    labelAr: 'RMS: وصول مركبة RAK M 88041 (PU_16)',
    endpoint: '/api/hub/ingest/rms-message',
    payload: {
      data: {
        payload: {
          original: {
            photos: [
              {
                url: 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg',
                sha256: '63c7565e0b80ee24c3f7495990715e69e39ec0414d5b87c7d6c23a0d29ff3380',
                viewType: 'plate',
                sizeBytes: 490466,
                capturedAt: '2026-11-20T09:32:08.832531032Z',
                contentType: 'image/jpeg',
                facesMasked: true,
              },
            ],
            eventId: '19e3c8b2-4f0e-4bf9-9c29-78049cabea7e',
            vehicle: {
              region: 'RAK',
              country: 'AE',
              vehicleId: '19e3c8b2-4f0e-4bf9-9c29-78049cabea7e',
              numberText: 'M88041',
              plateFormat: null,
              vehicle_bbox: {
                corners: [
                  { lat: 55.7803265, lon: 37.7109617 },
                  { lat: 55.7803601, lon: 37.7109946 },
                  { lat: 55.780368, lon: 37.710969 },
                  { lat: 55.7803344, lon: 37.7109361 },
                ],
              },
              identityStatus: 'reliable',
            },
            eventType: 'observation',
            observedAt: '2026-11-20T09:32:08.832531032Z',
            provenance: 'synthetic',
            encounterId: '8a3c787c217841caf58b8745a2e98580',
            mapRevision: 1,
            territoryId: 'moscow-pilot',
            qualityFlags: [],
            operatorReview: 'confirmed',
            violationTypes: [],
            slotObservations: [
              {
                slotId: 'PU_16',
                occupancy: 'occupied',
                parkingState: 'parked',
                bindingStatus: 'reliable',
              },
            ],
          },
        },
        occurredAt: '2026-11-20T09:33:59.261Z',
        messageType: 'nonpayment.submitted',
        correlationId: '19e3c8b2-4f0e-4bf9-9c29-78049cabea7e',
        contractVersion: '1.0.0-draft.6',
        integrationClientId: 'rms-ajman-01',
      },
      text: 'nonpayment.submitted',
      chat_id: '8a3c787c217841caf58b8745a2e98580',
      message_id: 'nonpayment.submitted:19e3c8b2-4f0e-4bf9-9c29-78049cabea7e',
    },
  },
  {
    id: 'rms_contract_departure',
    labelEn: 'RMS 1.0: Departure Free (PU_16)',
    labelAr: 'RMS: مغادرة وتحرير الموقف (PU_16)',
    endpoint: '/api/hub/ingest/rms-message',
    payload: {
      data: {
        payload: {
          original: {
            photos: [],
            eventId: 'PU_16:1795167709476',
            vehicle: null,
            eventType: 'observation',
            observedAt: '2026-11-20T09:41:49.476219098Z',
            provenance: 'synthetic',
            encounterId: 'e324588ad02f39c0eb5a98e8ced155b7',
            mapRevision: 1,
            territoryId: 'moscow-pilot',
            qualityFlags: [],
            violationTypes: [],
            slotObservations: [
              {
                slotId: 'PU_16',
                occupancy: 'free',
                parkingState: 'unknown',
                bindingStatus: 'reliable',
              },
            ],
          },
        },
        occurredAt: '2026-11-20T09:41:49.476219098Z',
        messageType: 'nonpayment.submitted',
        correlationId: 'PU_16:1795167709476',
        contractVersion: '1.0.0-draft.6',
        integrationClientId: 'rms-ajman-01',
      },
      text: 'nonpayment.submitted',
      chat_id: 'e324588ad02f39c0eb5a98e8ced155b7',
      message_id: 'nonpayment.submitted:PU_16:1795167709476',
    },
  },
  {
    id: 'rms_contract_pod_violation',
    labelEn: 'RMS 1.0: POD Violation RAK M 88041 (PU_12)',
    labelAr: 'RMS: مخالفة ذوي الهمم RAK M 88041 (PU_12)',
    endpoint: '/api/hub/ingest/rms-message',
    payload: {
      data: {
        payload: {
          original: {
            photos: [
              {
                url: 'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg',
                sha256: '3ee61739958cbe61f3148d9bc559869e27fc4d096786b262da0222a615f02e08',
                viewType: 'plate',
                sizeBytes: 504042,
                capturedAt: '2026-11-19T15:21:53.947766447Z',
                contentType: 'image/jpeg',
                facesMasked: true,
              },
            ],
            eventId: 'f453c3c9-246e-43fa-9b89-e6279d8cf02d',
            vehicle: {
              region: 'RAK',
              country: 'AE',
              vehicleId: 'f453c3c9-246e-43fa-9b89-e6279d8cf02d',
              numberText: 'M88041',
              plateFormat: null,
              vehicle_bbox: {
                corners: [
                  { lat: 55.7804151, lon: 37.7106057 },
                  { lat: 55.7804364, lon: 37.710665 },
                  { lat: 55.7804504, lon: 37.7106491 },
                  { lat: 55.780429, lon: 37.7105898 },
                ],
              },
              identityStatus: 'reliable',
            },
            eventType: 'violation_candidate',
            observedAt: '2026-11-19T15:21:53.947766447Z',
            provenance: 'synthetic',
            encounterId: '15cdc083972b2d76d100388620e33d41',
            mapRevision: 1,
            territoryId: 'moscow-pilot',
            qualityFlags: [],
            operatorReview: 'confirmed',
            violationTypes: ['disabled_spot'],
            slotObservations: [
              {
                slotId: 'PU_12',
                occupancy: 'occupied',
                parkingState: 'parked',
                bindingStatus: 'reliable',
              },
            ],
          },
        },
        occurredAt: '2026-11-19T15:22:43.838Z',
        messageType: 'violation.submitted',
        correlationId: 'f453c3c9-246e-43fa-9b89-e6279d8cf02d',
        contractVersion: '1.0.0-draft.6',
        integrationClientId: 'rms-ajman-01',
      },
      text: 'violation.submitted',
      chat_id: '15cdc083972b2d76d100388620e33d41',
      message_id: 'violation.submitted:f453c3c9-246e-43fa-9b89-e6279d8cf02d',
    },
  },
  {
    id: 'robot_outbound',
    labelEn: 'Outbound: Dispatch Robot to Slot',
    labelAr: 'صادر: توجيه روبوت الدورية لموقف',
    endpoint: '/api/hub/dispatch/robot',
    payload: {
      robotId: 'lynx-local-01',
      taskType: 'reinspect',
      targetZoneId: 'PZ_A1',
      targetSpaceId: 'A04',
    },
  },
];

export function IntegrationHubView({
  state,
  lang = 'en',
  sseConnected,
  userRole,
  onRefreshState,
}: IntegrationHubViewProps) {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';

  const [selectedPresetId, setSelectedPresetId] = useState(PRESETS[0].id);
  const [endpoint, setEndpoint] = useState(PRESETS[0].endpoint);
  const [payloadText, setPayloadText] = useState(
    JSON.stringify(PRESETS[0].payload, null, 2)
  );
  const [responseText, setResponseText] = useState<string>('');
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<'ALL' | HubEvent['source']>('ALL');

  // Admin Partner API v1 key rotation & test capture state
  const [rotatingKey, setRotatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [testCapturing, setTestCapturing] = useState(false);
  const [partnerNotice, setPartnerNotice] = useState<string | null>(null);
  const [partnerError, setPartnerError] = useState<string | null>(null);

  const handleRotatePartnerKey = async () => {
    setRotatingKey(true);
    setPartnerError(null);
    setPartnerNotice(null);
    setCopiedKey(false);
    try {
      const res = await authFetch('/api/hub/partner-key/rotate', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Rotation failed (HTTP ${res.status})`);
      setRevealedKey(data.plaintextKey || null);
      setPartnerNotice(
        isAr
          ? 'تم تدوير مفتاح الشريك بنجاح — انسخه الآن لأنه يظهر مرة واحدة فقط وتوقف المفتاح القديم.'
          : 'Partner API key rotated — copy it now (shown once). Previous key has been invalidated.'
      );
      await onRefreshState();
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'Unable to rotate partner key');
    } finally {
      setRotatingKey(false);
    }
  };

  const handleSendTestCapture = async () => {
    setTestCapturing(true);
    setPartnerError(null);
    setPartnerNotice(null);
    try {
      const res = await authFetch('/api/hub/partner-key/test-capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Test capture failed (HTTP ${res.status})`);
      setPartnerNotice(
        isAr
          ? `تم إرسال صورة تجريبية (${data.capture?.captureId}) — لوحة ${data.capture?.plate} في الموقف ${data.capture?.spaceId}`
          : `Test capture ingested (${data.capture?.captureId}) — Plate ${data.capture?.plate} at bay ${data.capture?.spaceId}`
      );
      await onRefreshState();
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'Unable to send test capture');
    } finally {
      setTestCapturing(false);
    }
  };

  const handleCopyRevealedKey = () => {
    if (!revealedKey) return;
    navigator.clipboard?.writeText(revealedKey).then(() => {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2500);
    }).catch(() => {});
  };

  const handleSelectPreset = (id: string) => {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setEndpoint(preset.endpoint);
    setPayloadText(JSON.stringify(preset.payload, null, 2));
    setResponseText('');
    setResponseStatus(null);
  };

  const handleBumpMessageId = () => {
    try {
      const parsed = JSON.parse(payloadText);
      const stamp = Date.now();
      if (parsed && typeof parsed === 'object') {
        if (parsed.message_id) {
          parsed.message_id = `${String(parsed.message_id).split('#')[0]}#${stamp}`;
        }
        if (parsed.data?.occurredAt) {
          parsed.data.occurredAt = new Date(stamp).toISOString();
        }
        setPayloadText(JSON.stringify(parsed, null, 2));
      }
    } catch {
      // ignore invalid JSON
    }
  };

  const handleSendWebhook = async () => {
    setSending(true);
    try {
      const parsed = JSON.parse(payloadText);
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      setResponseStatus(res.status);
      const data = await res.json();
      setResponseText(JSON.stringify(data, null, 2));
      await onRefreshState();
    } catch (err) {
      setResponseStatus(400);
      setResponseText(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Invalid JSON payload' },
          null,
          2
        )
      );
    } finally {
      setSending(false);
    }
  };

  const filteredEvents = state.events.filter((ev) =>
    sourceFilter === 'ALL' ? true : ev.source === sourceFilter
  );

  return (
    <div className="space-y-4">
      {/* Hub Architecture Topology */}
      <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-xs">
      <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl p-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          {/* Left Spokes: External Systems */}
          <div className="space-y-2.5">
            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/75 via-slate-200/80 to-teal-300/65 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-teal-500/35">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/90 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <PatrolRobotSvgIcon className="w-6 h-6 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {t.rmsTitle}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {t.rmsSub}
                  </div>
                </div>
              </div>
              <ConnectionStatusLabel status="connected" lang={lang} />
            </div>
            </div>

            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-sky-300/75 via-slate-200/80 to-indigo-300/65 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-indigo-500/35">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/90 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Camera className="w-5 h-5 text-sky-500 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {t.vmsTitle}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {t.vmsSub}
                  </div>
                </div>
              </div>
              <ConnectionStatusLabel status="connected" lang={lang} />
            </div>
            </div>
          </div>

          {/* Center Hub Core */}
          <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-[#0054A6]/70 via-sky-400/75 to-teal-400/70 dark:from-sky-500/60 dark:via-blue-500/45 dark:to-emerald-500/50">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-sky-50/40 dark:from-[#0B172A] dark:via-[#0F172A] dark:to-[#111827] text-center space-y-1.5">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-[#0054A6] to-[#0284C7] text-white mx-auto shadow-sm">
              <Server className="w-5 h-5" />
            </div>
            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {t.intCoreTitle}
            </div>
            <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-[#0054A6] dark:text-sky-400">
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>REST Webhooks + SSE Bus ({sseConnected ? 'LIVE' : 'SYNC'})</span>
            </div>
          </div>
          </div>

          {/* Right Spokes: ANPR & Payments */}
          <div className="space-y-2.5">
            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-rose-300/75 via-slate-200/80 to-sky-300/65 dark:from-rose-500/40 dark:via-slate-700/80 dark:to-sky-500/35">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/90 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ScanLine className="w-5 h-5 text-[#E11D48] shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {t.anprTitle}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {t.anprSub}
                  </div>
                </div>
              </div>
              <ConnectionStatusLabel status="connected" lang={lang} />
            </div>
            </div>

            <div className="p-[1.5px] rounded-[17.5px] bg-gradient-to-br from-emerald-300/75 via-slate-200/80 to-sky-300/65 dark:from-emerald-500/40 dark:via-slate-700/80 dark:to-sky-500/35">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/90 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-emerald-500 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? 'بوابة السداد والتصاريح' : 'Payments & Permits API'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {isAr ? 'التحقق الفوري من الجلسات' : 'Real-time Entitlement Check'}
                  </div>
                </div>
              </div>
              <ConnectionStatusLabel status="connected" lang={lang} />
            </div>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Guide Digital / Partner Integration API v1 (Admin Key Rotation + Test Capture) */}
      <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-indigo-300/75 via-white/95 to-emerald-300/65 dark:from-indigo-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
        <div className="bg-white/92 dark:bg-[#111827]/94 backdrop-blur-xl rounded-3xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-[#0054A6] text-white flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isAr
                    ? 'الربط مع الشريك — جايد ديجيتال (API v1 + X-Api-Key)'
                    : 'Guide Digital Partner Integration API (/api/v1/*)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAr
                    ? 'نقاط الربط الرسمية مع الشريك مع مصادقة X-Api-Key وتدوير المفتاح وإرسال الصور التجريبية'
                    : 'Authenticated partner endpoints with show-once key rotation and live test capture ingest'}
                </p>
              </div>
            </div>

            {userRole === 'admin' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={testCapturing}
                  onClick={handleSendTestCapture}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {testCapturing
                      ? isAr ? 'جارٍ الإرسال...' : 'Sending...'
                      : isAr ? 'إرسال صورة تجريبية' : 'Send Test Capture'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={rotatingKey}
                  onClick={handleRotatePartnerKey}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rotatingKey ? 'animate-spin' : ''}`} />
                  <span>
                    {rotatingKey
                      ? isAr ? 'جارٍ التدوير...' : 'Rotating...'
                      : isAr ? 'تدوير مفتاح الربط' : 'Rotate Partner Key'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-3">
              <div className="text-[10.5px] font-bold uppercase text-slate-500">
                {isAr ? 'حالة مفتاح الربط' : 'Active Partner Key'}
              </div>
              <div className="mt-1 font-mono font-extrabold text-slate-900 dark:text-white" dir="ltr">
                {state.partnerKeyMeta?.configured
                  ? `${state.partnerKeyMeta.prefix}••••••••`
                  : isAr ? 'غير مُنشأ بعد' : 'Not Provisioned'}
              </div>
              <div className="mt-0.5 text-[10.5px] text-slate-500">
                {state.partnerKeyMeta?.rotatedAt
                  ? `${isAr ? 'آخر تدوير:' : 'Rotated:'} ${new Date(state.partnerKeyMeta.rotatedAt).toLocaleString()}`
                  : isAr ? 'يتطلب مدير النظام للتدوير' : 'Admin role required to rotate'}
              </div>
            </div>

            <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-3 font-mono text-[11px] space-y-1" dir="ltr">
              <div className="font-sans text-[10.5px] font-bold uppercase text-slate-500">
                Partner v1 Contract Endpoints (Header: X-Api-Key)
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-300">GET /api/v1/ping</span>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0054A6] dark:text-sky-300">POST /api/v1/captures</span>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0054A6] dark:text-sky-300">POST /api/v1/observations</span>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300">GET /api/v1/inspection-requests</span>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-amber-700 dark:text-amber-300">POST /api/v1/robots/status</span>
              </div>
            </div>
          </div>

          {revealedKey && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/90 dark:border-amber-700/70 dark:bg-amber-950/35 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  {isAr
                    ? 'مفتاح الربط الجديد (يظهر مرة واحدة فقط — انسخه الآن)'
                    : 'New Partner X-Api-Key (Shown Once — Copy Now)'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRevealedKey}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ المفتاح' : 'Copy Key')}</span>
                </button>
              </div>
              <div
                dir="ltr"
                className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800 font-mono text-xs font-bold text-slate-900 dark:text-amber-200 break-all select-all"
              >
                {revealedKey}
              </div>
            </div>
          )}

          {partnerNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
              {partnerNotice}
            </div>
          )}
          {partnerError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
              {partnerError}
            </div>
          )}
        </div>
      </div>

      {/* Connector Registry Table */}
      <div className="p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-teal-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-xs">
      <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {isAr ? 'دليل التكامل المباشر RMS 1.0.0-draft.6' : 'RMS 1.0.0-draft.6 Live Integration Pack'}
            </span>
            <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-600">·</span>
            <span>
              {isAr ? 'نقاط الربط واختبارات curl جاهزة للإرسال لفريق RMS' : 'Verified endpoints, auth spec & curl smoke tests'}
            </span>
          </div>
          <a
            href="/api/hub/rms/integration-guide.docx"
            download="ParkHub_PMS_RMS_Integration_Guide.docx"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'تحميل ملف Word (.docx)' : 'Download Word Guide (.docx)'}</span>
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                <th className="py-3 px-4 font-semibold text-start">{t.intColSystem}</th>
                <th className="py-3 px-4 font-semibold text-start">{t.intColProtocol}</th>
                <th className="py-3 px-4 font-semibold text-start">{t.intColInbound}</th>
                <th className="py-3 px-4 font-semibold text-start">{t.intColOutbound}</th>
                <th className="py-3 px-4 font-semibold text-end">{t.intColThroughput}</th>
                <th className="py-3 px-4 font-semibold text-start">{t.intColStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {state.connectors.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{c.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {c.id}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{c.protocol}</td>
                  <td className="py-2.5 px-4 font-mono text-[#0054A6] dark:text-sky-400">
                    {c.inboundEndpoint}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                    {c.outboundEndpoint}
                  </td>
                  <td className="py-2.5 px-4 text-end font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {c.eventsPerMin} evt/min
                  </td>
                  <td className="py-2.5 px-4">
                    <ConnectionStatusLabel status={c.status} lang={lang} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      {/* Live API Payload Tester + Event Stream */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-6 p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-sky-300/75 via-white/95 to-indigo-300/65 dark:from-sky-500/45 dark:via-slate-700/80 dark:to-indigo-500/40 shadow-xs">
        <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl p-4 space-y-3.5">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => handleSelectPreset(p.id)}
                className={`px-2.5 py-1.5 text-xs font-bold rounded-xl transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${
                  selectedPresetId === p.id
                    ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {isAr ? p.labelAr : p.labelEn}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
              POST
            </span>
            <input
              type="text"
              dir="ltr"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
            {endpoint.includes('rms-message') && (
              <button
                type="button"
                onClick={handleBumpMessageId}
                title="Generate fresh message_id to bypass idempotent deduplication"
                className="px-2.5 py-1.5 text-[11px] font-mono font-bold rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0054A6] whitespace-nowrap cursor-pointer"
              >
                {isAr ? 'معرّف جديد' : 'New msg_id'}
              </button>
            )}
            <button
              onClick={handleSendWebhook}
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:from-[#0284C7] hover:to-[#0369A1] text-white shadow-sm shadow-sky-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{sending ? t.intSendingBtn : t.intExecuteBtn}</span>
            </button>
          </div>

          <div>
            <textarea
              rows={7}
              dir="ltr"
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full p-3 text-xs font-mono rounded-2xl bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
            />
          </div>

          {responseText && (
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                <span className="text-slate-500 dark:text-slate-400">Hub Response</span>
                <span
                  className={
                    responseStatus && responseStatus < 300
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-[#E11D48] dark:text-rose-400 font-semibold'
                  }
                >
                  HTTP {responseStatus}
                </span>
              </div>
              <pre
                dir="ltr"
                className="p-3 text-xs font-mono rounded-2xl bg-emerald-50/70 dark:bg-slate-900 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-slate-700 overflow-x-auto max-h-48"
              >
                {responseText}
              </pre>
            </div>
          )}
        </div>
        </div>

        {/* Live Hub Event Bus */}
        <div className="xl:col-span-6 p-[1.5px] rounded-[25.5px] bg-gradient-to-br from-emerald-300/75 via-white/95 to-sky-300/65 dark:from-emerald-500/45 dark:via-slate-700/80 dark:to-sky-500/40 shadow-xs">
        <div className="bg-white/90 dark:bg-[#111827]/92 backdrop-blur-xl rounded-3xl overflow-hidden">
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'RMS', 'Cameras', 'ANPR', 'PMS Hub', 'Payments'] as const).map(
                (src) => (
                  <button
                    key={src}
                    onClick={() => setSourceFilter(src)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                      sourceFilter === src
                        ? 'bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {src === 'ALL' ? t.allZones : src}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800 max-h-[500px] overflow-y-auto">
            {filteredEvents.map((ev) => (
              <div key={ev.id} className="p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {ev.source} · {ev.eventType}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {ev.timestamp.slice(11, 19)} UTC
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{ev.summary}</p>
                <div
                  dir="ltr"
                  className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate"
                >
                  {ev.direction.toUpperCase()} · {JSON.stringify(ev.payload)}
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>

      {/* End-to-End Live Journey Evaluator */}
      <JourneySimulatorPanel zones={state.zones} onRefreshState={onRefreshState} />
    </div>
  );
}

