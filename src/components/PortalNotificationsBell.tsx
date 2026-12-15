import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Bot,
  CheckCheck,
  ClipboardList,
  Clock,
  CreditCard,
  MessageSquareWarning,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PortalNotification, UserRole } from '../types/parkingHub';
import { authFetch } from '../utils/authClient';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';

export interface ClientPortalNotification extends PortalNotification {
  read: boolean;
}

interface PortalNotificationsBellProps {
  lang: Language;
  viewerRole: UserRole;
  driverId?: string;
  variant?: 'hub' | 'inspector' | 'driver';
  onSelectNotification?: (item: ClientPortalNotification) => void;
}

function formatRelativeTime(iso: string, isAr: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return isAr ? 'الآن' : 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isAr ? `منذ ${mins} د` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isAr ? `منذ ${hrs} س` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isAr ? `منذ ${days} ي` : `${days}d ago`;
}

let sharedNotifAudioCtx: AudioContext | null = null;
function getNotifAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedNotifAudioCtx) sharedNotifAudioCtx = new AudioCtx();
    if (sharedNotifAudioCtx.state === 'suspended') {
      void sharedNotifAudioCtx.resume().catch(() => null);
    }
    return sharedNotifAudioCtx;
  } catch {
    return null;
  }
}

export function playPortalNotificationSound(severity: PortalNotification['severity'] = 'info') {
  const ctx = getNotifAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const tones =
      severity === 'urgent' || severity === 'warning'
        ? [
            { freq: 880, start: 0, dur: 0.11 },
            { freq: 1174, start: 0.13, dur: 0.14 },
          ]
        : [
            { freq: 740, start: 0, dur: 0.1 },
            { freq: 988, start: 0.11, dur: 0.13 },
          ];
    tones.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(0.14, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  } catch {
    // ignore audio playback restrictions
  }
}

export function PortalNotificationsBell({
  lang,
  viewerRole,
  driverId,
  variant = 'hub',
  onSelectNotification,
}: PortalNotificationsBellProps) {
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [items, setItems] = useState<ClientPortalNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveBanner, setLiveBanner] = useState<ClientPortalNotification | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('saaed_notif_sound') !== 'muted';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Unlock Web Audio context on first user gesture so notification chimes play reliably on all devices
  useEffect(() => {
    const unlock = () => {
      getNotifAudioContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);
  const [browserAlertPerm, setBrowserAlertPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const optimisticallyReadIdsRef = useRef<Set<string>>(new Set());

  const querySuffix = useMemo(() => {
    if (viewerRole === 'driver') {
      const qs = new URLSearchParams({ portal: 'driver' });
      if (driverId) qs.set('driverId', driverId);
      return `?${qs.toString()}`;
    }
    return '';
  }, [viewerRole, driverId]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await authFetch(`/api/notifications${querySuffix}`);
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data?.notifications)) return;
      const next: ClientPortalNotification[] = data.notifications;

      if (initializedRef.current) {
        const brandNew = next.find((n) => !n.read && !knownIdsRef.current.has(n.id));
        if (brandNew) {
          setLiveBanner(brandNew);
          if (soundEnabledRef.current) {
            playPortalNotificationSound(brandNew.severity);
            // Spoken voice notification via Web Speech API
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              try {
                window.speechSynthesis.cancel();
                const spoken = new SpeechSynthesisUtterance(
                  isAr ? brandNew.titleAr || brandNew.title : brandNew.title
                );
                spoken.lang = isAr ? 'ar-AE' : 'en-US';
                spoken.rate = 1.02;
                window.speechSynthesis.speak(spoken);
              } catch {
                // ignore speech synthesis restrictions
              }
            }
          }
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            window.Notification.permission === 'granted'
          ) {
            try {
              new window.Notification(isAr ? brandNew.titleAr : brandNew.title, {
                body: isAr ? brandNew.messageAr : brandNew.message,
                icon: '/pwa-192x192.png',
              });
            } catch {
              // ignore browser notification restrictions inside iframe
            }
          }
        }
      } else {
        initializedRef.current = true;
      }

      knownIdsRef.current = new Set(next.map((n) => n.id));
      const merged = next.map((n) =>
        optimisticallyReadIdsRef.current.has(n.id) ? { ...n, read: true } : n
      );
      setItems(merged);
      setUnreadCount(merged.filter((n) => !n.read).length);
    } catch {
      // ignore transient network errors
    }
  }, [querySuffix, isAr]);

  useEffect(() => {
    initializedRef.current = false;
    knownIdsRef.current = new Set();
    void loadNotifications();

    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 12000);

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/hub/stream');
      es.onmessage = () => {
        void loadNotifications();
      };
    } catch {
      // fallback polling remains active
    }

    return () => {
      window.clearInterval(timer);
      es?.close();
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!liveBanner) return;
    const t = window.setTimeout(() => setLiveBanner(null), 5000);
    return () => window.clearTimeout(t);
  }, [liveBanner]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markRead = async (item: ClientPortalNotification) => {
    optimisticallyReadIdsRef.current.add(item.id);
    if (!item.read) {
      setItems((prev) => {
        const updated = prev.map((x) => (x.id === item.id ? { ...x, read: true } : x));
        setUnreadCount(updated.filter((x) => !x.read).length);
        return updated;
      });
      try {
        await authFetch(`/api/notifications/${encodeURIComponent(item.id)}/read${querySuffix}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(viewerRole === 'driver' ? { portal: 'driver', driverId } : {}),
        });
      } catch {
        // ignore
      }
    }
    setOpen(false);
    setLiveBanner(null);
    onSelectNotification?.(item);
  };

  const markAllRead = async () => {
    if (unreadCount === 0) return;
    items.forEach((x) => optimisticallyReadIdsRef.current.add(x.id));
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
    setUnreadCount(0);
    try {
      await authFetch(`/api/notifications/read-all${querySuffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(viewerRole === 'driver' ? { portal: 'driver', driverId } : {}),
      });
    } catch {
      // ignore
    }
  };

  const requestBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserAlertPerm(perm);
    } catch {
      // ignore
    }
  };

  const visibleItems = useMemo(
    () => (filter === 'unread' ? items.filter((n) => !n.read) : items),
    [items, filter]
  );

  const renderCategoryIcon = (n: ClientPortalNotification) => {
    const tone =
      n.severity === 'urgent'
        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
        : n.severity === 'warning'
          ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
          : n.severity === 'success'
            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
            : 'bg-sky-500/12 text-[#0054A6] dark:text-sky-400';

    let Icon = Bell;
    if (n.category === 'dispatch') Icon = ClipboardList;
    else if (n.category === 'grace_followup') Icon = Clock;
    else if (n.category === 'citation') Icon = ShieldAlert;
    else if (n.category === 'payment') Icon = CreditCard;
    else if (n.category === 'appeal') Icon = MessageSquareWarning;
    else if (n.category === 'robot') Icon = Bot;
    else if (n.severity === 'urgent') Icon = AlertTriangle;

    return (
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
        <Icon className="w-4 h-4" />
      </div>
    );
  };

  const triggerClass =
    variant === 'driver'
      ? `relative min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
          open
            ? 'bg-[#4A9F72] text-white'
            : 'bg-[#F4F6F5] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#EAF5EF] dark:hover:bg-slate-700'
        }`
      : variant === 'inspector'
        ? `relative min-w-[40px] min-h-[40px] rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer ${
            open
              ? 'bg-[#0054A6] border-[#0054A6] text-white'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#0054A6] hover:text-[#0054A6]'
          }`
        : `relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors shrink-0 cursor-pointer ${
            open
              ? 'bg-[#0054A6] border-[#0054A6] text-white shadow-sm shadow-[#0054A6]/25'
              : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`;

  return (
    <div ref={containerRef} className="relative" dir={isRtl ? 'rtl' : 'ltr'}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) void loadNotifications();
        }}
        aria-label={pickLang(lang, { en: 'Notifications', ar: 'الإشعارات' })}
        title={pickLang(lang, { en: 'Notifications', ar: 'الإشعارات' })}
        className={triggerClass}
      >
        {unreadCount > 0 ? <BellRing className="w-4 h-4 shrink-0" /> : <Bell className="w-4 h-4 shrink-0" />}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Live Incoming Notification Banner (non-blocking, auto-dismisses) */}
      <AnimatePresence>
        {liveBanner && !open && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="fixed top-16 inset-x-3 sm:inset-x-auto sm:end-4 z-[90] sm:w-[360px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-3.5"
          >
            <div className="flex items-start gap-3">
              {renderCategoryIcon(liveBanner)}
              <button
                type="button"
                onClick={() => void markRead(liveBanner)}
                className="flex-1 min-w-0 text-start cursor-pointer"
              >
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {isAr ? liveBanner.titleAr : liveBanner.title}
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-snug">
                  {isAr ? liveBanner.messageAr : liveBanner.message}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setLiveBanner(null)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Portaled Notification Center — Always Fits Within Viewport Fold on Mobile, Tablet & Desktop */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 z-[9990] bg-slate-950/30 sm:bg-transparent backdrop-blur-[1px] sm:backdrop-blur-none"
                />
                <motion.div
                  ref={panelRef}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className={`fixed top-16 z-[9995] inset-x-3 sm:inset-x-auto ${
                    isRtl ? 'sm:left-4' : 'sm:right-4'
                  } sm:w-[min(400px,calc(100vw-2rem))] max-h-[calc(100dvh-5.5rem)] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden`}
                >
                  {/* Header */}
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {pickLang(lang, { en: 'Notifications', ar: 'الإشعارات' })}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {unreadCount}{' '}
                        {pickLang(lang, { en: 'unread', ar: 'غير مقروءة' })} · {items.length}{' '}
                        {pickLang(lang, { en: 'total', ar: 'الإجمالي' })}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !soundEnabled;
                          setSoundEnabled(next);
                          try {
                            window.localStorage.setItem('saaed_notif_sound', next ? 'on' : 'muted');
                          } catch {
                            // ignore
                          }
                          if (next) playPortalNotificationSound('info');
                        }}
                        title={
                          soundEnabled
                            ? pickLang(lang, { en: 'Notification Sound: ON', ar: 'صوت الإشعارات: مفعّل' })
                            : pickLang(lang, { en: 'Notification Sound: Muted', ar: 'صوت الإشعارات: صامت' })
                        }
                        className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                          soundEnabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      </button>
                      {browserAlertPerm === 'default' && (
                        <button
                          type="button"
                          onClick={() => void requestBrowserAlerts()}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0054A6] hover:text-[#0054A6] cursor-pointer whitespace-nowrap"
                        >
                          {pickLang(lang, { en: 'Enable Alerts', ar: 'تفعيل التنبيهات' })}
                        </button>
                      )}
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllRead()}
                          className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-[11px] font-bold text-[#0054A6] dark:text-sky-400 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>{pickLang(lang, { en: 'Mark all read', ar: 'قراءة الكل' })}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Close notifications"
                        className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Segmented Filter Control */}
                  <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 shrink-0">
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setFilter('all')}
                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          filter === 'all'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {pickLang(lang, { en: 'All Activity', ar: 'الكل' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilter('unread')}
                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                          filter === 'unread'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {pickLang(lang, { en: `Unread (${unreadCount})`, ar: `غير مقروءة (${unreadCount})` })}
                      </button>
                    </div>
                  </div>

                  {/* Notification Feed — Smooth Scroll Strictly Inside Viewport Fold */}
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleItems.length === 0 ? (
                      <div className="px-6 py-10 text-center space-y-1.5">
                        <Bell className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          {filter === 'unread'
                            ? pickLang(lang, { en: 'All caught up', ar: 'تمت قراءة جميع الإشعارات' })
                            : pickLang(lang, { en: 'No notifications yet', ar: 'لا توجد إشعارات حتى الآن' })}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {pickLang(lang, {
                            en: 'Live updates from parking zones, inspectors, and payments appear here instantly.',
                            ar: 'ستظهر تحديثات المواقف والمفتشين والمدفوعات هنا بشكل فوري.',
                          })}
                        </p>
                      </div>
                    ) : (
                      visibleItems.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markRead(n)}
                          className={`w-full px-4 py-3 text-start flex items-start gap-3 transition-colors cursor-pointer ${
                            n.read
                              ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              : 'bg-sky-50/55 dark:bg-sky-950/25 hover:bg-sky-50 dark:hover:bg-sky-950/40'
                          }`}
                        >
                          {renderCategoryIcon(n)}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                {isAr ? n.titleAr : n.title}
                              </span>
                              {!n.read && (
                                <span className="w-2 h-2 rounded-full bg-[#0054A6] dark:bg-sky-400 shrink-0 mt-1" />
                              )}
                            </div>
                            <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                              {isAr ? n.messageAr : n.message}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1.5 text-[10.5px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                              {n.plate && <span className="font-bold text-slate-600 dark:text-slate-300">{n.plate}</span>}
                              {n.plate && (n.zoneId || n.spaceId) && <span aria-hidden="true">·</span>}
                              {(n.zoneId || n.spaceId) && (
                                <span>{[n.zoneId, n.spaceId].filter(Boolean).join('/')}</span>
                              )}
                              {(n.plate || n.zoneId || n.spaceId) && <span aria-hidden="true">·</span>}
                              <span>{formatRelativeTime(n.createdAt, isAr)}</span>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
