import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Mic,
  Pause,
  Play,
  Radio,
  Send,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { FieldInspectorUnit, InspectorDirectChatMessage } from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';

/** Authentic subtle walkie-talkie roger-beep using Web Audio API */
function playWalkieBeep(kind: 'start' | 'end') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'start' ? 880 : 620, ctx.currentTime);
    if (kind === 'end') {
      osc.frequency.setValueAtTime(480, ctx.currentTime + 0.06);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // ignore audio context restrictions
  }
}

/* ============================================================================
 * 1. WALKIE-TALKIE AUDIO MESSAGE PLAYER BUBBLE
 * ============================================================================ */
export function WalkieTalkieAudioBubble({
  audioDataUrl,
  durationSec,
  isMe,
}: {
  audioDataUrl: string;
  durationSec?: number;
  isMe: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      if (el.readyState === 0) el.load();
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => setPlaying(true))
          .catch(() => setPlaying(false));
      } else {
        setPlaying(true);
      }
    }
  };

  return (
    <div className="mt-1.5 flex items-center gap-2.5 min-w-[205px]">
      <audio
        ref={audioRef}
        src={audioDataUrl}
        preload="auto"
        playsInline
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration && Number.isFinite(el.duration)) {
            setProgress(Math.min(100, Math.round((el.currentTime / el.duration) * 100)));
          }
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
          isMe
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-[#0054A6] hover:bg-[#004282] text-white'
        }`}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
      >
        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ms-0.5" />}
      </button>
      <div className="flex-1 space-y-1">
        <div className="flex items-center gap-0.5 h-4">
          {[35, 70, 50, 95, 60, 80, 40, 90, 55, 75, 45, 85, 65, 50].map((h, i) => {
            const filled = (i / 14) * 100 <= progress;
            return (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  playing ? 'animate-pulse' : ''
                } ${
                  isMe
                    ? filled
                      ? 'bg-emerald-300'
                      : 'bg-white/45'
                    : filled
                      ? 'bg-[#0054A6]'
                      : 'bg-slate-400/50'
                }`}
              />
            );
          })}
        </div>
        <div className={`flex items-center justify-between text-[9.5px] font-mono ${isMe ? 'text-sky-100' : 'text-slate-500'}`}>
          <span className="inline-flex items-center gap-1 font-bold">
            <Volume2 className="w-2.5 h-2.5" /> PTT AUDIO
          </span>
          <span>{durationSec ? `0:${String(durationSec).padStart(2, '0')}` : 'VOICE'}</span>
        </div>
      </div>
    </div>
  );
}

/** Encode Float32 PCM samples into a universal 16-bit mono WAV Blob (plays on 100% of iOS/Android/Desktop browsers) */
function encodeMonoWav(chunks: Float32Array[], sampleRate: number): Blob {
  const totalSamples = chunks.reduce((acc, c) => acc + c.length, 0);
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const s = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/* ============================================================================
 * 2. PUSH-TO-TALK (WALKIE-TALKIE) RECORDER BAR (Universal WAV + MediaRecorder)
 * ============================================================================ */
export function WalkieTalkieRecorderBar({
  lang,
  disabled,
  onSendAudio,
}: {
  lang: Language;
  disabled?: boolean;
  onSendAudio: (audioDataUrl: string, durationSec: number) => Promise<void> | void;
}) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [sentFeedback, setSentFeedback] = useState<string | null>(null);
  const [sendingAudio, setSendingAudio] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(16000);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const cleanupAudio = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => null);
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => cleanupAudio();
  }, []);

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Audio encoding failed'));
      reader.readAsDataURL(blob);
    });

  const startRecording = async () => {
    if (disabled || recording || sendingAudio) return;
    setMicError(null);
    setSentFeedback(null);

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      if (
        window.location.protocol === 'http:' &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        window.location.href = `https://${window.location.hostname}:3443${window.location.pathname}${window.location.search}`;
        return;
      }
      setMicError(
        pickLang(lang, {
          en: 'Microphone API unavailable. Open via HTTPS (:3443) and allow microphone access.',
          ar: 'واجهة الميكروفون غير متاحة. افتح الرابط عبر HTTPS (:3443) واسمح بالميكروفون.',
        })
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      if (typeof MediaRecorder !== 'undefined') {
        mediaChunksRef.current = [];
        // Let the mobile/tablet browser pick its own native hardware-supported codec (AAC/MP4 on iOS Safari, WebM/Opus on Android Chrome)
        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(stream);
        } catch {
          const fallbackType = ['audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => {
            try {
              return MediaRecorder.isTypeSupported(t);
            } catch {
              return false;
            }
          });
          recorder = fallbackType ? new MediaRecorder(stream, { mimeType: fallbackType }) : new MediaRecorder(stream);
        }
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            mediaChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          // Allow mobile WebKit / Android Chrome to flush the final ondataavailable chunk before reading
          await new Promise((r) => window.setTimeout(r, 180));
          const chunks = [...mediaChunksRef.current];
          const detectedType = chunks.find((c) => c.type)?.type || recorder.mimeType || 'audio/mp4';
          cleanupAudio();

          const blob = new Blob(chunks, { type: detectedType });
          if (blob.size === 0) {
            setMicError(
              pickLang(lang, {
                en: `Mic returned 0 bytes (${detectedType}). Please reload the page and allow Microphone permission.`,
                ar: `لم يلتقط الميكروفون أي بيانات (${detectedType}). أعد تحميل الصفحة واسمح بإذن الميكروفون.`,
              })
            );
            return;
          }

          setSendingAudio(true);
          try {
            const dataUrl = await blobToDataUrl(blob);
            await onSendAudio(dataUrl, dur);
            setSentFeedback(
              pickLang(lang, {
                en: `Voice message sent (${dur}s · ${Math.max(1, Math.round(blob.size / 1024))} KB) ✓`,
                ar: `تم إرسال الرسالة الصوتية (${dur}ث) ✓`,
              })
            );
            window.setTimeout(() => setSentFeedback(null), 3500);
          } catch (err) {
            setMicError(err instanceof Error ? err.message : 'Failed to send audio message');
          } finally {
            setSendingAudio(false);
          }
        };

        // IMPORTANT: Do NOT open a separate AudioContext beep while mic stream is active (steals iOS/Android audio session!)
        startTimeRef.current = Date.now();
        setElapsedSec(0);
        setRecording(true);
        recorder.start();
      } else {
        // Fallback for older browsers without MediaRecorder: pure Web Audio WAV PCM
        pcmChunksRef.current = [];
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') await ctx.resume();
        audioCtxRef.current = ctx;
        sampleRateRef.current = ctx.sampleRate || 16000;

        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;
        processor.onaudioprocess = (ev) => {
          pcmChunksRef.current.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
        };
        source.connect(processor);
        processor.connect(ctx.destination);

        playWalkieBeep('start');
        startTimeRef.current = Date.now();
        setElapsedSec(0);
        setRecording(true);
      }

      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000)));
      }, 300);
    } catch (err) {
      cleanupAudio();
      const msg = err instanceof Error ? err.message : '';
      setMicError(
        pickLang(lang, {
          en: `Microphone access failed (${msg || 'permission denied'}) — allow Microphone in browser site settings.`,
          ar: `تعذر الوصول للميكروفون (${msg || 'تم رفض الإذن'}) — يرجى السماح بالميكروفون من إعدادات الموقع.`,
        })
      );
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      return;
    }

    // Fallback WAV path
    const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    const captured = [...pcmChunksRef.current];
    const rate = sampleRateRef.current;
    cleanupAudio();
    if (captured.length === 0) return;

    setSendingAudio(true);
    try {
      const wavBlob = encodeMonoWav(captured, rate);
      const dataUrl = await blobToDataUrl(wavBlob);
      playWalkieBeep('end');
      await onSendAudio(dataUrl, dur);
      setSentFeedback(
        pickLang(lang, {
          en: `Voice message sent (${dur}s) ✓`,
          ar: `تم إرسال الرسالة الصوتية (${dur}ث) ✓`,
        })
      );
      window.setTimeout(() => setSentFeedback(null), 3000);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'Failed to send audio message');
    } finally {
      setSendingAudio(false);
    }
  };

  const isPlainHttpLan =
    typeof window !== 'undefined' &&
    window.location.protocol === 'http:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || sendingAudio}
          onClick={() => {
            if (recording) {
              stopRecording();
            } else {
              void startRecording();
            }
          }}
          className={`flex-1 min-h-[46px] px-4 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer select-none shadow-sm ${
            recording
              ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-500/30 animate-pulse'
              : 'bg-gradient-to-r from-[#0F2942] to-[#0054A6] hover:from-[#0a1d30] hover:to-[#004488] text-white'
          }`}
        >
          {recording ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="font-mono">
                {pickLang(lang, {
                  en: `RECORDING · 0:${String(elapsedSec).padStart(2, '0')} — Tap to Send`,
                  ar: `جاري التسجيل · 0:${String(elapsedSec).padStart(2, '0')} — اضغط للإرسال`,
                })}
              </span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 text-emerald-300" />
              <span>
                {sendingAudio
                  ? pickLang(lang, { en: 'Sending Voice...', ar: 'جاري إرسال الصوت...' })
                  : isPlainHttpLan
                    ? pickLang(lang, {
                        en: 'Enable Live Mic (Switch to Secure HTTPS)',
                        ar: 'تفعيل الميكروفون المباشر (الانتقال إلى HTTPS)',
                      })
                    : pickLang(lang, {
                        en: 'Tap to Talk (Walkie-Talkie Mic)',
                        ar: 'اضغط للتحدث بالصوت (لاسلكي)',
                      })}
              </span>
            </>
          )}
        </button>
      </div>

      {sentFeedback && (
        <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-2.5 py-1.5">
          {sentFeedback}
        </div>
      )}

      {micError && (
        <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl px-2.5 py-1.5">
          {micError}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. OPERATIONS ROOM WALKIE-TALKIE & INSPECTOR COMMS CONSOLE (Admin / Ops Portal)
 * ============================================================================ */
export function OpsWalkieTalkieModal({
  open,
  onClose,
  lang,
  inspectors,
}: {
  open: boolean;
  onClose: () => void;
  lang: Language;
  inspectors: FieldInspectorUnit[];
}) {
  const [messages, setMessages] = useState<InspectorDirectChatMessage[]>([]);
  const [targetInspectorId, setTargetInspectorId] = useState<string>('ALL');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const fetchMessages = async () => {
    try {
      const res = await authFetch('/api/field/comms');
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.opsChat)) setMessages(json.opsChat);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    void fetchMessages();
    const id = window.setInterval(() => void fetchMessages(), 5000);
    return () => window.clearInterval(id);
  }, [open]);

  const sendOpsMessage = async (payload: { text?: string; audioDataUrl?: string; audioDurationSec?: number }) => {
    setSending(true);
    try {
      const res = await authFetch('/api/field/comms/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'ops',
          targetInspectorId,
          text: payload.text,
          audioDataUrl: payload.audioDataUrl,
          audioDurationSec: payload.audioDurationSec,
          isWalkieTalkie: Boolean(payload.audioDataUrl),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((json as { error?: string }).error || `Failed to send (${res.status})`);
      }
      if (json.message) {
        setMessages((prev) => [...prev, json.message]);
      }
      setText('');
      await fetchMessages();
    } finally {
      setSending(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[1320] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
          >
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
                  <Radio className="w-5 h-5 text-emerald-300 animate-pulse" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold">
                    {pickLang(lang, {
                      en: 'Operations Room Walkie-Talkie & Radio',
                      ar: 'جهاز اللاسلكي والنداء الصوتي — غرفة العمليات',
                    })}
                  </h2>
                  <p className="text-[11px] text-sky-200">
                    {pickLang(lang, {
                      en: 'Live Push-to-Talk voice & text channel with Field Inspectors',
                      ar: 'قناة اتصال صوتي ونصي فورية مع المفتشين الميدانيين',
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Inspector Channel Selector */}
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {pickLang(lang, { en: 'Radio Channel:', ar: 'قناة الإرسال:' })}
              </span>
              <select
                value={targetInspectorId}
                onChange={(e) => setTargetInspectorId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
              >
                <option value="ALL">
                  {pickLang(lang, { en: 'Broadcast to All Field Inspectors', ar: 'بث لجميع المفتشين الميدانيين' })}
                </option>
                {inspectors.map((ins) => (
                  <option key={ins.id} value={ins.id}>
                    {ins.name} ({ins.id})
                  </option>
                ))}
              </select>
            </div>

            {/* Live Feed of Inspector & Ops Voice/Text Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[260px]">
              {messages.map((m) => {
                const isOps = m.senderRole !== 'inspector';
                return (
                  <div key={m.id} className={`flex flex-col ${isOps ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs ${
                        isOps
                          ? 'bg-[#0054A6] text-white rounded-be-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-bs-sm'
                      }`}
                    >
                      <div className={`text-[10px] font-bold flex items-center justify-between gap-2 ${isOps ? 'text-sky-200' : 'text-slate-500'}`}>
                        <span>{m.senderName}</span>
                        {m.inspectorId !== 'ALL' && <span className="font-mono">{m.inspectorId}</span>}
                      </div>
                      {m.text && <div className="mt-0.5 leading-relaxed">{m.text}</div>}
                      {m.audioDataUrl && (
                        <WalkieTalkieAudioBubble
                          audioDataUrl={m.audioDataUrl}
                          durationSec={m.audioDurationSec}
                          isMe={isOps}
                        />
                      )}
                    </div>
                    <span className="text-[9.5px] text-slate-400 mt-0.5 px-1">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Bottom Push-to-Talk & Text Input */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 space-y-2.5 shrink-0">
              <WalkieTalkieRecorderBar
                lang={lang}
                disabled={sending}
                onSendAudio={(audioDataUrl, audioDurationSec) =>
                  sendOpsMessage({ audioDataUrl, audioDurationSec })
                }
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim()) return;
                  void sendOpsMessage({ text: text.trim() });
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={pickLang(lang, {
                    en: 'Or type a radio dispatch message...',
                    ar: 'أو اكتب رسالة نصية للمفتش...',
                  })}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#0054A6]/30"
                />
                <button
                  type="submit"
                  disabled={sending || !text.trim()}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-[#0054A6] hover:bg-[#004282] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
