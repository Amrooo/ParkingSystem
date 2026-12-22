import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Car,
  CheckCircle2,
  Code2,
  Copy,
  MapPin,
  Pause,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type { ParkingSpace, ParkingZone } from '../types/parkingHub';
import { authFetch } from '../utils/authClient';
import { pickLang, type Language } from '../i18n/translations';

interface PatrolPassItem {
  id: string;
  patrolId: string;
  cameraSide: 'left' | 'right' | 'front' | 'rear';
  zoneId: string;
  spaceId: string;
  occupancy: 'occupied' | 'empty';
  plate: string;
  confidence: number;
  qrPayload?: string | null;
  qrMatchType?: 'slot_qr' | 'customer_pass_qr' | null;
  gps: { lat: number; lng: number; speedKmh?: number };
  matchedDistanceMeters?: number | null;
  decision: string;
  decisionSummary: string;
  caseId?: string | null;
  imageUrl?: string | null;
  capturedAt: string;
}

export function PatrolAnprIntegrationView({
  lang,
  zones,
  spaces,
  onRefreshState,
}: {
  lang: Language;
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  onRefreshState?: () => void;
}) {
  const isAr = lang === 'ar';
  const [modeTab, setModeTab] = useState<'live_cam' | 'api_spec'>('live_cam');
  const [patrolId, setPatrolId] = useState('PATROL-01');
  const [selectedZoneId, setSelectedZoneId] = useState(zones[0]?.id || 'PZ_A1');
  const [cameraSide, setCameraSide] = useState<'right' | 'left' | 'front'>('right');
  const [intervalSec, setIntervalSec] = useState<number>(3);
  const [autoRunning, setAutoRunning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraErr, setCameraErr] = useState<string | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number; speedKmh: number }>({
    lat: zones[0]?.lat ?? 24.4945,
    lng: zones[0]?.lng ?? 54.3695,
    speedKmh: 15,
  });
  const [passes, setPasses] = useState<PatrolPassItem[]>([]);
  const [summary, setSummary] = useState({ totalPasses: 0, compliant: 0, grace: 0, violations: 0, empty: 0 });
  const [demoApiKey, setDemoApiKey] = useState('SAAED-PATROL-CAM-2026');
  const [lastHud, setLastHud] = useState<PatrolPassItem | null>(null);
  const [manualPlate, setManualPlate] = useState('');
  const [manualQr, setManualQr] = useState('');
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const simSlotIdxRef = useRef<number>(0);

  const loadPatrolStatus = useCallback(async () => {
    try {
      const res = await authFetch('/api/patrol/status');
      const d = await res.json();
      if (Array.isArray(d?.passes)) setPasses(d.passes);
      if (d?.summary) setSummary(d.summary);
      if (d?.integration?.demoApiKey) setDemoApiKey(d.integration.demoApiKey);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadPatrolStatus();
    const t = window.setInterval(() => void loadPatrolStatus(), 6000);
    return () => window.clearInterval(t);
  }, [loadPatrolStatus]);

  // Live GPS watcher while auto-patrol is active
  useEffect(() => {
    if (!autoRunning || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 14,
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [autoRunning]);

  const stopCamera = useCallback(() => {
    if (autoTimerRef.current) {
      window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setAutoRunning(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    setCameraErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setCameraErr(
        err instanceof Error
          ? err.message
          : 'Camera permission denied or unavailable. Use HTTPS or Simulate Patrol Pass below.'
      );
    }
  };

  const captureAndIngestFrame = useCallback(
    async (opts?: { simulated?: boolean }) => {
      const zoneSpaces = spaces.filter((s) => s.zoneId === selectedZoneId);
      const targetSpace = zoneSpaces[simSlotIdxRef.current % Math.max(1, zoneSpaces.length)];
      simSlotIdxRef.current += 1;

      let imageUrl: string | null = null;
      let detectedQr: string | null = manualQr.trim() || null;

      if (!opts?.simulated && videoRef.current && videoRef.current.videoWidth > 0) {
        const canvas = document.createElement('canvas');
        canvas.width = 960;
        canvas.height = Math.round((videoRef.current.videoHeight / videoRef.current.videoWidth) * 960);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
          imageUrl = canvas.toDataURL('image/jpeg', 0.78);

          // Native BarcodeDetector QR scanning (Slot QR Sticker or Customer Windshield Pass QR)
          const BarcodeDet = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
          if (!detectedQr && BarcodeDet) {
            try {
              const det = new BarcodeDet({ formats: ['qr_code'] });
              const found = await det.detect(canvas);
              if (Array.isArray(found) && found[0]?.rawValue) {
                detectedQr = String(found[0].rawValue);
              }
            } catch {
              // ignore unsupported format
            }
          }
        }
      }

      const demoPlates = ['AD 12 45891', 'DXB H 77201', 'SHJ 3 19044', 'AJM B 81304', ''];
      const chosenPlate =
        manualPlate.trim() ||
        (opts?.simulated ? demoPlates[simSlotIdxRef.current % demoPlates.length] : targetSpace?.plate || 'AD 12 45891');

      setBusy(true);
      try {
        const res = await authFetch('/api/patrol/ingest-pass', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patrolId,
            cameraSide,
            zoneId: selectedZoneId,
            spaceId: targetSpace?.code,
            occupancy: chosenPlate ? 'occupied' : 'empty',
            plate: chosenPlate,
            confidence: 97.2,
            qrPayload: detectedQr,
            gps,
            imageUrl,
          }),
        });
        const d = await res.json();
        if (res.ok && d?.pass) {
          setLastHud(d.pass);
          await loadPatrolStatus();
          onRefreshState?.();
        }
      } finally {
        setBusy(false);
      }
    },
    [cameraSide, gps, loadPatrolStatus, manualPlate, manualQr, onRefreshState, patrolId, selectedZoneId, spaces]
  );

  const toggleAutoPatrol = () => {
    if (autoRunning) {
      if (autoTimerRef.current) window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
      setAutoRunning(false);
      return;
    }
    setAutoRunning(true);
    void captureAndIngestFrame({ simulated: !cameraActive });
    autoTimerRef.current = window.setInterval(() => {
      void captureAndIngestFrame({ simulated: !cameraActive });
    }, intervalSec * 1000);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-cloud-run-url';
  const sampleCurl = `curl -X POST "${origin}/api/patrol/ingest-pass" \\
  -H "Content-Type: application/json" \\
  -H "x-patrol-api-key: ${demoApiKey}" \\
  -d '{
    "patrolId": "PATROL-01",
    "cameraSide": "right",
    "zoneId": "${selectedZoneId}",
    "plate": "AD 12 45891",
    "confidence": 98.4,
    "qrPayload": "SAAED-BAY:${selectedZoneId}:PU_1",
    "occupancy": "occupied",
    "gps": { "lat": 24.4945, "lng": 54.3695, "speedKmh": 18 }
  }'`;

  const hudColor = (decision?: string) => {
    switch (decision) {
      case 'COMPLIANT':
      case 'QR_PASS_VERIFIED':
        return 'bg-emerald-600 text-white';
      case 'GRACE_STARTED':
      case 'GRACE_ACTIVE':
        return 'bg-amber-500 text-white';
      case 'VIOLATION_CREATED':
        return 'bg-rose-600 text-white';
      case 'BAY_EMPTY':
        return 'bg-[#0054A6] text-white';
      default:
        return 'bg-slate-700 text-white';
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white flex items-center justify-center shadow-sm">
            <Car className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#0054A6] dark:text-sky-400">
              {pickLang(lang, { en: 'MOBILE ANPR PATROL CAR INTEGRATION', ar: 'ربط دوريات المسح الذكي وكاميرات ANPR' })}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2942] dark:text-white">
              {pickLang(lang, {
                en: 'Auto-Capture Slot Photos, Plate OCR & QR Pass Scanner',
                ar: 'التصوير التلقائي للمواقف، قراءة اللوحات ومسح رموز QR أثناء الدورية',
              })}
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setModeTab('live_cam')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
              modeTab === 'live_cam' ? 'bg-[#0054A6] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {pickLang(lang, { en: 'Live Patrol Auto-Capture', ar: 'التصوير التلقائي المباشر' })}
          </button>
          <button
            type="button"
            onClick={() => setModeTab('api_spec')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
              modeTab === 'api_spec' ? 'bg-[#0054A6] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {pickLang(lang, { en: 'Hardware Camera Webhook API', ar: 'واجهة ربط كاميرات الدوريات' })}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: isAr ? 'إجمالي لقطات الدورية' : 'Total Passes', val: summary.totalPasses, cls: 'text-[#0F2942] dark:text-white' },
          { label: isAr ? 'ملتزم / QR ساري' : 'Compliant / QR', val: summary.compliant, cls: 'text-emerald-600' },
          { label: isAr ? 'فترة سماح' : 'Grace Started', val: summary.grace, cls: 'text-amber-600' },
          { label: isAr ? 'مخالفات تلقائية' : 'Auto Violations', val: summary.violations, cls: 'text-rose-600' },
          { label: isAr ? 'مواقف شاغرة' : 'Empty Bays', val: summary.empty, cls: 'text-[#0054A6]' },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[10.5px] font-bold text-slate-500">{k.label}</div>
            <div className={`text-xl font-black mt-0.5 ${k.cls}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {modeTab === 'live_cam' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Live Patrol Camera Feed & Auto-Capture Controls */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <input
                type="text"
                value={patrolId}
                onChange={(e) => setPatrolId(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                placeholder="PATROL-01"
              />
              <select
                value={selectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} — {z.name}
                  </option>
                ))}
              </select>
              <select
                value={cameraSide}
                onChange={(e) => setCameraSide(e.target.value as any)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                <option value="right">{isAr ? 'كاميرا يمين' : 'Right Curb Cam'}</option>
                <option value="left">{isAr ? 'كاميرا يسار' : 'Left Curb Cam'}</option>
                <option value="front">{isAr ? 'كاميرا أمامية' : 'Front ANPR Cam'}</option>
              </select>
              <select
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                <option value={2}>{isAr ? 'تلقائي كل 2 ث' : 'Auto every 2s'}</option>
                <option value={3}>{isAr ? 'تلقائي كل 3 ث' : 'Auto every 3s'}</option>
                <option value={5}>{isAr ? 'تلقائي كل 5 ث' : 'Auto every 5s'}</option>
              </select>
            </div>

            {/* Live Video Viewport with ANPR + QR HUD Overlay */}
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video border border-slate-800 flex items-center justify-center">
              <video ref={videoRef} playsInline muted className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`} />
              {!cameraActive && (
                <div className="text-center p-6 space-y-2.5 text-slate-300">
                  <ScanLine className="w-10 h-10 mx-auto text-sky-400" />
                  <div className="text-xs font-extrabold">
                    {pickLang(lang, {
                      en: 'Windshield / Roof ANPR Camera Feed (Ready for Live Auto-Capture + QR)',
                      ar: 'بث كاميرا الدورية الذكية (جاهز للتصوير التلقائي وقراءة QR)',
                    })}
                  </div>
                  {cameraErr && <div className="text-[11px] text-amber-300 max-w-md mx-auto">{cameraErr}</div>}
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="px-4 py-2 rounded-xl bg-[#0054A6] hover:bg-[#0284C7] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Enable Live Patrol Camera', ar: 'تشغيل كاميرا الدورية المباشرة' })}</span>
                  </button>
                </div>
              )}

              {/* Live HUD Overlay */}
              <div className="absolute top-2.5 start-2.5 flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 text-white font-mono text-[10px] font-extrabold inline-flex items-center gap-1.5 border border-white/15">
                  <Radio className={`w-3 h-3 ${autoRunning ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                  {patrolId} · {gps.lat.toFixed(4)}, {gps.lng.toFixed(4)}
                </span>
                <span className="px-2 py-1 rounded-lg bg-slate-950/80 text-sky-300 font-mono text-[10px] font-extrabold inline-flex items-center gap-1 border border-white/15">
                  <QrCode className="w-3 h-3" /> QR + ANPR
                </span>
              </div>

              {lastHud && (
                <div className={`absolute bottom-2.5 inset-x-2.5 px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 shadow-lg ${hudColor(lastHud.decision)}`}>
                  <span className="truncate">
                    {lastHud.spaceId} · {lastHud.plate} — {lastHud.decisionSummary}
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/25 shrink-0">{lastHud.decision}</span>
                </div>
              )}
            </div>

            {/* Optional Plate / QR Override + Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={manualPlate}
                onChange={(e) => setManualPlate(e.target.value)}
                placeholder={isAr ? 'لوحة اختبار (اختياري)' : 'Test Plate Override (optional)'}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
              <input
                type="text"
                value={manualQr}
                onChange={(e) => setManualQr(e.target.value)}
                placeholder={isAr ? 'رمز QR للموقف أو التذكرة (اختياري)' : 'Slot QR or Pass QR (e.g. SAAED-BAY:PZ_A1:PU_1)'}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAutoPatrol}
                className={`flex-1 min-h-[44px] px-4 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm ${
                  autoRunning ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {autoRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>
                  {autoRunning
                    ? pickLang(lang, { en: 'Stop Auto-Capture Patrol', ar: 'إيقاف المسح التلقائي' })
                    : pickLang(lang, { en: `Start Auto-Capture Patrol (Every ${intervalSec}s)`, ar: `بدء المسح التلقائي (كل ${intervalSec} ث)` })}
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void captureAndIngestFrame({ simulated: !cameraActive })}
                className="min-h-[44px] px-4 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{pickLang(lang, { en: 'Capture Single Pass', ar: 'التقاط لقطة واحدة' })}</span>
              </button>
            </div>
          </div>

          {/* Right: Live Pass-By Filmstrip Feed */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col max-h-[560px]">
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-extrabold">
                {pickLang(lang, { en: 'Live Patrol Slot Pass Feed', ar: 'سجل مرور الدورية المباشر على المواقف' })}
              </span>
              <button type="button" onClick={() => void loadPatrolStatus()} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto space-y-2 flex-1">
              {passes.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  {pickLang(lang, {
                    en: 'No patrol camera passes yet. Start Auto-Capture or tap Capture Single Pass to test.',
                    ar: 'لا توجد لقطات دورية بعد. ابدأ المسح التلقائي أو اضغط التقاط لقطة واحدة للتجربة.',
                  })}
                </div>
              ) : (
                passes.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex gap-2.5">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.plate} className="w-16 h-14 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-950" />
                    ) : (
                      <div className="w-16 h-14 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-500">
                        <Camera className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] font-black truncate">{p.spaceId} · {p.plate}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${hudColor(p.decision)}`}>{p.decision}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-600 dark:text-slate-300 line-clamp-2">{p.decisionSummary}</div>
                      <div className="text-[10px] text-slate-400 flex items-center justify-between">
                        <span>{p.patrolId} · {p.cameraSide}</span>
                        {p.qrMatchType && <span className="text-[#0054A6] font-bold">QR: {p.qrMatchType}</span>}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Hardware ANPR Camera Integration Architecture & Webhook Spec */
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {[
              {
                icon: Camera,
                title: isAr ? '1. كاميرات سقفية مزدوجة + Edge AI' : '1. Dual Roof ANPR + Edge Box',
                desc: isAr
                  ? 'كاميرات يمين/يسار (Genetec AutoVu / Hikvision / Jetson Orin) تلتقط صور كل موقف تلقائياً عند 10–40 كم/ساعة وتقرأ اللوحة + QR.'
                  : 'Dual left/right curb ANPR cameras (Genetec AutoVu, Hikvision Mobile, Axis, or Jetson Orin) auto-snap each bay at 10–40 km/h and read Plate + QR.',
              },
              {
                icon: Wifi,
                title: isAr ? '2. إرسال فوري عبر 4G/5G Webhook' : '2. Real-Time 4G/5G HTTPS Webhook',
                desc: isAr
                  ? 'ترسل وحدة السيارة كل لقطة مع GPS إلى POST /api/patrol/ingest-pass بمفتاح x-patrol-api-key.'
                  : 'Vehicle edge unit pushes each frame + GPS + Plate/QR to POST /api/patrol/ingest-pass authenticated with x-patrol-api-key.',
              },
              {
                icon: ShieldAlert,
                title: isAr ? '3. مطابقة الموقف وتطبيق القواعد تلقائياً' : '3. Auto Bay Match & Enforcement Cycle',
                desc: isAr
                  ? 'مطابقة الموقف عبر QR أو GPS ← التحقق من الدفع ← بدء سماح 5 دقائق في المرور الأول ← مخالفة تلقائية في المرور الثاني (مع منع التكرار 24 ساعة).'
                  : 'Matches bay via Slot QR or GPS → verifies payment/QR pass → Pass 1 starts 5-min grace → Pass 2 auto-creates violation (respecting 24h rule).',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                  <Icon className="w-5 h-5 text-[#0054A6] dark:text-sky-400" />
                  <div className="font-extrabold text-slate-900 dark:text-white">{card.title}</div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-[#0054A6]" />
                <span>{pickLang(lang, { en: 'Hardware ANPR Patrol Webhook Example (cURL)', ar: 'مثال ربط كاميرا الدورية (Webhook cURL)' })}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(sampleCurl);
                  setCopiedCurl(true);
                  setTimeout(() => setCopiedCurl(false), 2000);
                }}
                className="px-3 py-1 rounded-lg bg-[#0054A6] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedCurl ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCurl ? 'Copied!' : 'Copy cURL'}</span>
              </button>
            </div>
            <pre className="p-4 rounded-2xl bg-slate-950 text-sky-200 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {sampleCurl}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
