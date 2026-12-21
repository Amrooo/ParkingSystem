import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Camera, ImagePlus, Loader2, RefreshCw, SwitchCamera, X } from 'lucide-react';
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
  const [retryNonce, setRetryNonce] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [flashActive, setFlashActive] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopStream();
    onClose();
  }, [stopStream, onClose]);

  useEffect(() => {
    if (!open) {
      stopStream();
      setCameraReady(false);
      setStartingCamera(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose, stopStream]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let readyTimer: number | null = null;
    stopStream();
    setCameraError(null);
    setCameraReady(false);
    setStartingCamera(true);

    const markReadyIfHasFrame = () => {
      const v = videoRef.current;
      if (!cancelled && v && v.videoWidth > 0 && v.videoHeight > 0) {
        setCameraReady(true);
        setStartingCamera(false);
      }
    };

    const start = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setStartingCamera(false);
          setCameraError(
            pickLang(lang, {
              en: 'Live camera requires HTTPS or camera permissions. Use Device Camera or Gallery below.',
              ar: 'الكاميرا المباشرة غير متاحة في هذا المتصفح. استخدم كاميرا الجهاز أو المعرض أدناه.',
            })
          );
        }
        return;
      }

      const attempts: MediaStreamConstraints[] = [
        {
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        },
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
          setStartingCamera(false);
          setCameraError(
            pickLang(lang, {
              en: 'Camera permission denied or unavailable. Tap Retry, Device Camera, or Gallery below.',
              ar: 'لم يتم منح إذن الكاميرا. اضغط إعادة المحاولة أو استخدم كاميرا الجهاز أو المعرض.',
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
      const video = videoRef.current;
      if (video) {
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');
        video.muted = true;
        video.srcObject = stream;
        video.onloadedmetadata = markReadyIfHasFrame;
        video.oncanplay = markReadyIfHasFrame;
        video.onplaying = markReadyIfHasFrame;
        try {
          await video.play();
        } catch {
          // autoplay may need a brief tick on mobile Safari
        }
        markReadyIfHasFrame();
      }

      // Polling fallback for mobile browsers that omit oncanplay/onplaying events
      let checks = 0;
      readyTimer = window.setInterval(() => {
        checks += 1;
        markReadyIfHasFrame();
        if (checks >= 25 && readyTimer !== null) {
          window.clearInterval(readyTimer);
          readyTimer = null;
          if (!cancelled) setStartingCamera(false);
        }
      }, 200);
    };

    void start();
    return () => {
      cancelled = true;
      if (readyTimer !== null) window.clearInterval(readyTimer);
      stopStream();
    };
  }, [open, facingMode, retryNonce, lang, stopStream]);

  if (!open || typeof document === 'undefined') return null;

  const handleSnap = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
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

    setFlashActive(true);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    window.setTimeout(() => {
      setFlashActive(false);
      stopStream();
      onCaptureDataUrl(dataUrl);
      onClose();
    }, 120);
  };

  const openNativeCamera = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Release live stream first so iOS/Android native camera never hits hardware lock
    stopStream();
    nativeCamInputRef.current?.click();
  };

  const openGalleryPicker = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    galleryInputRef.current?.click();
  };

  return createPortal(
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={handleClose}
      className="fixed inset-0 z-[1400] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-slate-900 rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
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
              onClick={handleClose}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Viewfinder */}
        <div className="relative bg-black aspect-[4/3] sm:aspect-[16/10] w-full flex items-center justify-center overflow-hidden">
          {cameraError ? (
            <div className="p-6 text-center space-y-3 max-w-sm">
              <AlertCircle className="w-9 h-9 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{pickLang(lang, { en: 'Retry Camera', ar: 'إعادة تشغيل الكاميرا' })}</span>
              </button>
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
              {startingCamera && !cameraReady && (
                <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center gap-2 text-sky-200">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <span className="text-xs font-bold">
                    {pickLang(lang, { en: 'Starting camera...', ar: 'جاري تشغيل الكاميرا...' })}
                  </span>
                </div>
              )}
              {flashActive && <div className="absolute inset-0 bg-white/85 pointer-events-none" />}
              {/* Plate Framing Guide */}
              <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-sky-400/50 rounded-2xl flex items-center justify-center">
                <div className="w-48 h-16 sm:w-56 sm:h-20 border-2 border-emerald-400/80 rounded-xl bg-emerald-400/5" />
              </div>
              <div className="pointer-events-none absolute bottom-3 inset-x-4 text-center">
                <span className="inline-block px-3 py-1 rounded-full bg-slate-950/75 text-[10.5px] font-mono text-sky-200 border border-sky-400/30">
                  {pickLang(lang, {
                    en: 'Align plate in frame · Auto-reads & stamps evidence',
                    ar: 'ضع اللوحة داخل الإطار · قراءة وختم تلقائي',
                  })}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Bottom Control Bar */}
        <div className="p-3.5 bg-slate-900 border-t border-slate-800 space-y-2">
          <div className="grid grid-cols-2 gap-2.5">
            {cameraError ? (
              <button
                type="button"
                onClick={openNativeCamera}
                className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>{pickLang(lang, { en: 'Device Camera', ar: 'كاميرا الجهاز' })}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleSnap}
                className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>
                  {cameraReady
                    ? pickLang(lang, { en: 'Capture Photo', ar: 'التقاط صورة' })
                    : pickLang(lang, { en: 'Starting...', ar: 'تشغيل...' })}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={openGalleryPicker}
              className="min-h-[48px] px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{pickLang(lang, { en: 'Upload Gallery', ar: 'رفع من المعرض' })}</span>
            </button>
          </div>

          {!cameraError && (
            <button
              type="button"
              onClick={openNativeCamera}
              className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-sky-300 transition-colors cursor-pointer"
            >
              {pickLang(lang, {
                en: 'Having trouble with live preview? Use Device Camera instead',
                ar: 'هل تواجه مشكلة في المعاينة؟ استخدم كاميرا الجهاز مباشرة',
              })}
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
