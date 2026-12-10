import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  X,
  AlertCircle,
} from 'lucide-react';
import { authFetch } from '../utils/authClient';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { parseUaePlate } from './UaePlateAndDossier';
import { compressImageFileToDataUrl } from '../utils/stampEvidencePhoto';

export type EmirateShortCode = 'AD' | 'DXB' | 'SHJ' | 'AJM' | 'RAK' | 'FU' | 'UAQ' | 'OTHER';

export interface EmirateOption {
  code: EmirateShortCode;
  nameEn: string;
  nameAr: string;
  driverName:
    | 'Abu Dhabi'
    | 'Dubai'
    | 'Sharjah'
    | 'Ajman'
    | 'Ras Al Khaimah'
    | 'Fujairah'
    | 'Umm Al Quwain';
}

export const UAE_EMIRATE_OPTIONS: EmirateOption[] = [
  { code: 'AD', nameEn: 'Abu Dhabi', nameAr: 'أبوظبي', driverName: 'Abu Dhabi' },
  { code: 'DXB', nameEn: 'Dubai', nameAr: 'دبي', driverName: 'Dubai' },
  { code: 'SHJ', nameEn: 'Sharjah', nameAr: 'الشارقة', driverName: 'Sharjah' },
  { code: 'AJM', nameEn: 'Ajman', nameAr: 'عجمان', driverName: 'Ajman' },
  { code: 'RAK', nameEn: 'Ras Al Khaimah', nameAr: 'رأس الخيمة', driverName: 'Ras Al Khaimah' },
  { code: 'FU', nameEn: 'Fujairah', nameAr: 'الفجيرة', driverName: 'Fujairah' },
  { code: 'UAQ', nameEn: 'Umm Al Quwain', nameAr: 'أم القيوين', driverName: 'Umm Al Quwain' },
];

export function mapEmirateCodeToDriverName(
  code?: string
): EmirateOption['driverName'] {
  const clean = (code || '').toUpperCase().trim();
  const found = UAE_EMIRATE_OPTIONS.find(
    (e) =>
      e.code === clean ||
      e.nameEn.toUpperCase() === clean ||
      (clean === 'FUJ' && e.code === 'FU')
  );
  return found?.driverName || 'Abu Dhabi';
}

export function normalizeEmirateShortCode(code?: string): EmirateShortCode {
  const clean = (code || '').toUpperCase().trim();
  if (clean === 'FUJ') return 'FU';
  const found = UAE_EMIRATE_OPTIONS.find(
    (e) => e.code === clean || e.nameEn.toUpperCase() === clean
  );
  return found ? found.code : 'AD';
}

export function formatStructuredUaePlate(
  emirateCode: string,
  plateCode: string,
  plateNumber: string
): string {
  const em = normalizeEmirateShortCode(emirateCode);
  const codeClean = plateCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const numClean = plateNumber.trim().toUpperCase().replace(/\s+/g, '');
  return [em === 'OTHER' ? '' : em, codeClean, numClean].filter(Boolean).join(' ');
}

export interface PlateScanResult {
  detected: boolean;
  country: string;
  emirateCode: EmirateShortCode;
  emirateName: string;
  plateCode: string;
  plateNumber: string;
  formattedPlate: string;
  plateCategory: string;
  vehicleMakeModel: string;
  vehicleBodyType: string;
  vehicleColor: string;
  confidence: number;
  latencyMs: number;
  engineType: string;
  reasoning: string;
  photoDataUrl: string;
  capturedPhotoUrl?: string;
}

interface PlatePhotoScannerProps {
  lang: Language;
  zoneId?: string;
  spaceId?: string;
  sourceId?: string;
  variant?: 'inspector' | 'customer';
  compact?: boolean;
  onScanComplete: (result: PlateScanResult) => void;
  onPhotoOnly?: (photoDataUrl: string) => void;
}

async function compressImageDataUrl(
  dataUrl: string,
  maxEdge = 1440
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const [, b64 = ''] = dataUrl.split(',');
        resolve({ dataUrl, base64: b64, mimeType: 'image/jpeg' });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const outUrl = canvas.toDataURL('image/jpeg', 0.9);
      const [, base64 = ''] = outUrl.split(',');
      resolve({ dataUrl: outUrl, base64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      resolve({
        dataUrl,
        base64: match?.[2] || '',
        mimeType: match?.[1] || 'image/jpeg',
      });
    };
    img.src = dataUrl;
  });
}

export function PlatePhotoScanner({
  lang,
  zoneId,
  spaceId,
  sourceId,
  variant = 'inspector',
  compact = false,
  onScanComplete,
  onPhotoOnly,
}: PlatePhotoScannerProps) {
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastScanMeta, setLastScanMeta] = useState<{
    plate: string;
    confidence: number;
    latencyMs: number;
    detected: boolean;
  } | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }
    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    const startStream = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          pickLang(lang, {
            en: 'Live camera preview is unavailable in this browser. Use Take Photo or Gallery below.',
            ar: 'معاينة الكاميرا المباشرة غير متاحة في هذا المتصفح. استخدم زر التصوير أو المعرض أدناه.',
          })
        );
        return;
      }
      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
        { video: { facingMode }, audio: false },
        { video: true, audio: false },
      ];
      let stream: MediaStream | null = null;
      for (const constraints of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch {
          // try next fallback constraint
        }
      }
      if (!stream) {
        if (!cancelled) {
          setCameraError(
            pickLang(lang, {
              en: 'Camera permission was not granted. Use Device Camera or Gallery below.',
              ar: 'لم يتم منح إذن الكاميرا. يمكنك استخدام كاميرا الجهاز أو اختيار صورة من المعرض أدناه.',
            })
          );
        }
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          if (!cancelled) setCameraReady(true);
        };
        await videoRef.current.play().catch(() => {});
        if (videoRef.current.videoWidth > 0 && !cancelled) {
          setCameraReady(true);
        }
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, facingMode, lang]);

  const runAnprOnDataUrl = async (rawDataUrl: string) => {
    setScanning(true);
    setScanError(null);
    try {
      const prepared = await compressImageDataUrl(rawDataUrl, 1440);
      setPreviewUrl(prepared.dataUrl);
      onPhotoOnly?.(prepared.dataUrl);

      const res = await authFetch('/api/anpr/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
          zoneId,
          spaceId,
          sourceType: 'Camera',
          sourceId: sourceId || (variant === 'inspector' ? 'FIELD-INSPECTOR-CAM' : 'DRIVER-APP-CAM'),
          persistPhoto: true,
          ingestIntoHub: false,
        }),
      });
      const payload = await res.json();
      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || `ANPR request failed (HTTP ${res.status})`);
      }

      const rec = payload.recognition || {};
      const parsedFallback = parseUaePlate(rec.formattedPlate || '');
      const emCode = normalizeEmirateShortCode(
        rec.emirateCode && rec.emirateCode !== 'UNKNOWN' ? rec.emirateCode : parsedFallback.shortCode
      );
      const emOpt = UAE_EMIRATE_OPTIONS.find((e) => e.code === emCode);
      const plateCode = (rec.plateCode || parsedFallback.categoryOrCode || '').trim().toUpperCase();
      const plateNumber = (
        rec.plateNumber ||
        (parsedFallback.number !== '—' ? parsedFallback.number : '')
      )
        .trim()
        .toUpperCase();
      const formattedPlate =
        (rec.formattedPlate || '').trim().toUpperCase() ||
        formatStructuredUaePlate(emCode, plateCode, plateNumber);

      const result: PlateScanResult = {
        detected: Boolean(rec.detected && (plateNumber || formattedPlate)),
        country: rec.country || 'UAE',
        emirateCode: emCode,
        emirateName: rec.emirateName && rec.emirateName !== 'Unknown'
          ? rec.emirateName
          : emOpt?.nameEn || 'Abu Dhabi',
        plateCode,
        plateNumber,
        formattedPlate,
        plateCategory: rec.plateCategory || 'Private',
        vehicleMakeModel: rec.vehicleMakeModel || 'Unknown',
        vehicleBodyType: rec.vehicleBodyType || 'Sedan',
        vehicleColor: rec.vehicleColor || 'White',
        confidence: typeof rec.confidence === 'number' ? rec.confidence : 0,
        latencyMs: typeof rec.latencyMs === 'number' ? rec.latencyMs : 0,
        engineType: rec.engineType || 'local_offline',
        reasoning: rec.reasoning || '',
        photoDataUrl: prepared.dataUrl,
        capturedPhotoUrl: rec.capturedPhotoUrl,
      };

      setLastScanMeta({
        plate: result.formattedPlate,
        confidence: result.confidence,
        latencyMs: result.latencyMs,
        detected: result.detected,
      });

      if (!result.detected) {
        setScanError(
          pickLang(lang, {
            en: 'Photo captured, but the plate digits were too blurred or angled. Retake closer or fill the fields below.',
            ar: 'تم التقاط الصورة ولكن الأرقام غير واضحة بالكامل. أعد التصوير عن قرب أو عدّل الحقول أدناه.',
          })
        );
      }

      onScanComplete(result);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : pickLang(lang, {
              en: 'Unable to analyze plate photo. Try again or enter manually.',
              ar: 'تعذّر تحليل صورة اللوحة. حاول مجدداً أو أدخل البيانات يدوياً.',
            })
      );
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImageMime = !file.type || file.type.startsWith('image/');
    const isImageExt = /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name || '');
    if (!isImageMime && !isImageExt) {
      setScanError(
        pickLang(lang, {
          en: 'Please select a valid image photo.',
          ar: 'يرجى اختيار صورة صالحة.',
        })
      );
      return;
    }
    void compressImageFileToDataUrl(file, 1024, 0.82).then((compressedUrl) => {
      if (compressedUrl) {
        void runAnprOnDataUrl(compressedUrl);
      } else {
        setScanError(
          pickLang(lang, {
            en: 'Unable to process this image. Please try another photo.',
            ar: 'تعذر معالجة الصورة. يرجى المحاولة بصورة أخرى.',
          })
        );
      }
    });
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError(
        pickLang(lang, {
          en: 'Camera is still warming up. Wait a moment or use Device Camera / Gallery below.',
          ar: 'الكاميرا لا تزال قيد التشغيل. انتظر لحظة أو استخدم كاميرا الجهاز / المعرض أدناه.',
        })
      );
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCameraOpen(false);
    void runAnprOnDataUrl(dataUrl);
  };

  const accentBtn =
    variant === 'customer'
      ? 'bg-[#4A9F72] hover:bg-[#3B8B61] text-white'
      : 'bg-[#0054A6] hover:bg-[#004488] text-white';

  const secondaryBtn =
    variant === 'customer'
      ? 'bg-[#EAF5EF] hover:bg-[#d8eee2] dark:bg-emerald-950/50 text-[#2F7550] dark:text-emerald-300 border border-[#4A9F72]/35'
      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Primary Action Strip: Live Camera Capture + Photo Upload */}
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'}>
        <button
          type="button"
          disabled={scanning}
          onClick={() => setCameraOpen(true)}
          className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55 ${accentBtn}`}
        >
          {scanning ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Camera className="w-4 h-4 shrink-0" />
          )}
          <span className="whitespace-nowrap">
            {scanning
              ? pickLang(lang, { en: 'Scanning Plate...', ar: 'جارٍ قراءة اللوحة...' })
              : pickLang(lang, { en: 'Scan Plate Camera', ar: 'تصوير اللوحة بالكاميرا' })}
          </span>
        </button>

        <button
          type="button"
          disabled={scanning}
          onClick={() => fileInputRef.current?.click()}
          className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55 ${secondaryBtn}`}
        >
          <ImagePlus className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">
            {pickLang(lang, { en: 'Upload Plate Photo', ar: 'رفع صورة اللوحة' })}
          </span>
        </button>
      </div>

      {/* Captured Thumbnail & ANPR Extraction Status Strip */}
      {previewUrl && (
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
          <img
            src={previewUrl}
            alt="Captured plate"
            className="w-20 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            {scanning ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0054A6] dark:text-sky-400">
                <ScanLine className="w-3.5 h-3.5 animate-pulse shrink-0" />
                <span className="truncate">
                  {pickLang(lang, {
                    en: 'Extracting Emirate, code, digits & vehicle specs...',
                    ar: 'جارٍ استخراج الإمارة والرمز والرقم ومواصفات المركبة...',
                  })}
                </span>
              </div>
            ) : lastScanMeta?.detected ? (
              <>
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono">{lastScanMeta.plate}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                  {Math.round(lastScanMeta.confidence * 100)}% ANPR · {lastScanMeta.latencyMs}ms ·{' '}
                  {pickLang(lang, { en: 'Auto-populated', ar: 'تعبئة تلقائية' })}
                </div>
              </>
            ) : (
              <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 truncate">
                {pickLang(lang, {
                  en: 'Photo ready — verify or enter digits below',
                  ar: 'الصورة جاهزة — تحقق من الأرقام أدناه',
                })}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={scanning}
              onClick={() => setCameraOpen(true)}
              className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#0054A6] dark:text-sky-400 hover:bg-sky-100/70 dark:hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer"
              title={pickLang(lang, { en: 'Retake with camera', ar: 'إعادة التصوير بالكاميرا' })}
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{pickLang(lang, { en: 'Camera', ar: 'كاميرا' })}</span>
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer"
              title={pickLang(lang, { en: 'Upload from gallery', ar: 'رفع من المعرض' })}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{pickLang(lang, { en: 'Gallery', ar: 'المعرض' })}</span>
            </button>
          </div>
        </div>
      )}

      {scanError && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{scanError}</span>
        </div>
      )}

      {/* Live Camera Viewfinder Modal */}
      {cameraOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[130] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setCameraOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-700/80 overflow-hidden shadow-2xl text-white"
            >
              <div className="px-4 py-3 flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <ScanLine className="w-4 h-4 text-sky-400" />
                  <span className="text-sm font-bold">
                    {pickLang(lang, { en: 'Align License Plate Inside Frame', ar: 'وجّه الإطار نحو لوحة المركبة' })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  aria-label="Close camera"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
                {cameraError ? (
                  <div className="p-6 text-center space-y-3 max-w-sm">
                    <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCameraOpen(false);
                          nativeCameraInputRef.current?.click();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0054A6] hover:bg-[#0284C7] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>{pickLang(lang, { en: 'Take Photo', ar: 'التقاط صورة' })}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCameraOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-emerald-400" />
                        <span>{pickLang(lang, { en: 'Photo Gallery', ar: 'معرض الصور' })}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                    {/* Crisp UAE License Plate Alignment Reticle */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                      <div className="w-[82%] max-w-[340px] aspect-[3.6/1] rounded-xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative">
                        <span className="absolute -top-6 start-0 text-[11px] font-semibold text-emerald-300">
                          {pickLang(lang, { en: 'UAE / GCC Plate Zone', ar: 'نطاق لوحة المركبة' })}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {!cameraError && (
                <div className="px-4 py-3.5 bg-slate-900 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                    className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Flip', ar: 'تبديل' })}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleCaptureFrame}
                    className="min-h-[48px] px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {cameraReady
                        ? pickLang(lang, { en: 'Capture & Read Plate', ar: 'التقاط وقراءة اللوحة' })
                        : pickLang(lang, { en: 'Starting Camera...', ar: 'تشغيل الكاميرا...' })}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCameraOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{pickLang(lang, { en: 'Gallery', ar: 'المعرض' })}</span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
