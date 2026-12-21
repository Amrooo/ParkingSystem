import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Camera, ImagePlus, SwitchCamera, X } from 'lucide-react';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';

interface VehicleCameraModalProps {
  open: boolean;
  lang: Language;
  metaSummary: string;
  onClose: () => void;
  onCaptureDataUrl: (rawDataUrl: string) => void;
  onPickFromGallery: (file: File) => void;
}

export function VehicleCameraModal({
  open,
  lang,
  metaSummary,
  onClose,
  onCaptureDataUrl,
  onPickFromGallery,
}: VehicleCameraModalProps) {
  const isRtl = isRtlLanguage(lang);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }
    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    const start = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          pickLang(lang, {
            en: 'Live tablet camera is unavailable in this browser. Use Device Camera or Gallery below.',
            ar: 'الكاميرا المباشرة غير متاحة في هذا المتصفح. استخدم كاميرا الجهاز أو المعرض أدناه.',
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
          // try fallback
        }
      }
      if (!stream) {
        if (!cancelled) {
          setCameraError(
            pickLang(lang, {
              en: 'Camera permission denied or unavailable. Use Device Camera or Upload from Gallery below.',
              ar: 'لم يتم منح إذن الكاميرا. استخدم كاميرا الجهاز أو اختر صورة من المعرض أدناه.',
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
        if (videoRef.current.videoWidth > 0 && !cancelled) setCameraReady(true);
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, lang]);

  if (!open || typeof document === 'undefined') return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopStream();
    onCaptureDataUrl(dataUrl);
    onClose();
  };

  return createPortal(
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[1400] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-2xl bg-slate-900 rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 text-white">
          <div className="min-w-0">
            <div className="text-sm font-extrabold flex items-center gap-2">
              <Camera className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">
                {pickLang(lang, { en: 'Vehicle Evidence Camera', ar: 'كاميرا إثبات المركبة' })}
              </span>
            </div>
            <div className="text-[10.5px] font-mono text-sky-300/90 truncate mt-0.5">{metaSummary}</div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
              title={pickLang(lang, { en: 'Switch camera', ar: 'تبديل الكاميرا' })}
            >
              <SwitchCamera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopStream();
                onClose();
              }}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Viewfinder */}
        <div className="relative bg-black aspect-[16/10] w-full flex items-center justify-center overflow-hidden">
          {cameraError ? (
            <div className="p-6 text-center space-y-2 max-w-sm">
              <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full h-full object-cover"
              />
              {/* Vehicle Framing Corners */}
              <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-sky-400/55 rounded-2xl" />
              <div className="pointer-events-none absolute bottom-3 inset-x-4 text-center">
                <span className="inline-block px-3 py-1 rounded-full bg-slate-950/75 text-[11px] font-mono text-sky-200 border border-sky-400/30">
                  {pickLang(lang, {
                    en: 'Auto-stamps Parking ID · Slot ID · Inspector ID · Date/Time',
                    ar: 'ختم تلقائي برقم المنطقة · الموقف · المفتش · التاريخ والوقت',
                  })}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Bottom Smart Control Bar: Capture Photo + Upload from Gallery */}
        <div className="p-3.5 bg-slate-900 border-t border-slate-800 grid grid-cols-2 gap-2.5">
          {cameraError ? (
            <button
              type="button"
              onClick={() => nativeCamInputRef.current?.click()}
              className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:from-[#004488] hover:to-sky-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>{pickLang(lang, { en: 'Use Device Camera', ar: 'كاميرا الجهاز' })}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!cameraReady}
              onClick={handleSnap}
              className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:from-[#004488] hover:to-sky-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>
                {cameraReady
                  ? pickLang(lang, { en: 'Capture Vehicle Photo', ar: 'التقاط صورة المركبة' })
                  : pickLang(lang, { en: 'Starting Camera...', ar: 'تشغيل الكاميرا...' })}
              </span>
            </button>
          )}
          <input
            ref={nativeCamInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) {
                stopStream();
                onPickFromGallery(f);
                onClose();
              }
            }}
          />

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="min-h-[48px] px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{pickLang(lang, { en: 'Upload from Gallery', ar: 'رفع من المعرض' })}</span>
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) {
                stopStream();
                onPickFromGallery(f);
                onClose();
              }
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
