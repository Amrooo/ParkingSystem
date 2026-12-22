import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Car,
  CheckCircle2,
  Clock,
  Headphones,
  Lock,
  MapPin,
  MessageSquare,
  Power,
  Radio,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type {
  FieldInspectorUnit,
  InspectionCase,
  InspectorDirectChatMessage,
  InspectorLibraryItem,
  ParkingArea,
  ParkingSpace,
  UnitScanRoundCoverage,
} from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';
import { authFetch } from '../utils/authClient';
import { UaeLicensePlate } from './UaePlateAndDossier';
import { WalkieTalkieAudioBubble, WalkieTalkieRecorderBar } from './WalkieTalkieComms';

/** Haversine distance in meters between two WGS-84 coordinates */
export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Format elapsed seconds into HH:MM:SS */
export function formatShiftTimer(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface GeofenceCheckState {
  isExemptMoscow: boolean;
  isWithinRadius: boolean;
  distanceMeters: number | null;
  gpsStatus: 'checking' | 'located' | 'denied' | 'exempt';
  userCoords: { lat: number; lng: number } | null;
}

/* ============================================================================
 * 1. ANIMATED LEFT-SIDE DRAWER (Profile, My Library, Ops Chat, Support Chat)
 * ============================================================================ */
interface InspectorSideDrawerProps {
  open: boolean;
  onClose: () => void;
  initialSection?: 'profile' | 'library' | 'ops_chat' | 'support_chat';
  lang: Language;
  isRtl: boolean;
  inspectorName: string;
  inspectorTitle: string;
  inspectorBadgeId: string;
  inspectorStatus: FieldInspectorUnit['status'];
  assignedArea?: ParkingArea;
  shiftElapsedSec: number;
  geofence: GeofenceCheckState;
  onRefreshGps: () => void;
  onChangeStatus: (status: 'available' | 'break' | 'off_duty') => void;
  roundCoverage: UnitScanRoundCoverage[];
  library: InspectorLibraryItem[];
  opsChat: InspectorDirectChatMessage[];
  supportChat: InspectorDirectChatMessage[];
  userEmail: string;
  onRefreshComms: () => void;
}

export function InspectorSideDrawer({
  open,
  onClose,
  initialSection = 'profile',
  lang,
  isRtl,
  inspectorName,
  inspectorTitle,
  inspectorBadgeId,
  inspectorStatus,
  assignedArea,
  shiftElapsedSec,
  geofence,
  onRefreshGps,
  onChangeStatus,
  roundCoverage,
  library,
  opsChat,
  supportChat,
  userEmail,
  onRefreshComms,
}: InspectorSideDrawerProps) {
  const [section, setSection] = useState<'profile' | 'library' | 'ops_chat' | 'support_chat'>(initialSection);
  React.useEffect(() => {
    if (open && initialSection) {
      setSection(initialSection);
    }
  }, [open, initialSection]);

  const onRefreshCommsRef = React.useRef(onRefreshComms);
  onRefreshCommsRef.current = onRefreshComms;

  const [localSentMsgs, setLocalSentMsgs] = useState<InspectorDirectChatMessage[]>([]);

  // Fast 3-second live polling while chat drawer is open (uses ref so 1s shift timer never resets interval)
  React.useEffect(() => {
    if (!open || (section !== 'ops_chat' && section !== 'support_chat')) return;
    onRefreshCommsRef.current();
    const id = window.setInterval(() => onRefreshCommsRef.current(), 3000);
    return () => window.clearInterval(id);
  }, [open, section]);
  const [chatText, setChatText] = useState('');
  const [sending, setSending] = useState(false);
  const [expandedLibId, setExpandedLibId] = useState<string | null>(null);
  const [kpiPopupOpen, setKpiPopupOpen] = useState(false);

  const myKpi = useMemo(
    () => roundCoverage.find((c) => c.unitType === 'inspector') || roundCoverage[0] || null,
    [roundCoverage]
  );

  const unreadLibCount = useMemo(
    () => library.filter((item) => !item.readBy.includes(userEmail)).length,
    [library, userEmail]
  );

  const handleMarkRead = async (id: string) => {
    setExpandedLibId((prev) => (prev === id ? null : id));
    await authFetch(`/api/field/comms/library/${encodeURIComponent(id)}/read`, { method: 'POST' }).catch(() => null);
    onRefreshComms();
  };

  const handleSendChat = async (
    channel: 'ops' | 'support',
    audio?: { audioDataUrl: string; audioDurationSec: number }
  ) => {
    const clean = chatText.trim();
    if (!clean && !audio) return;
    setSending(true);
    try {
      const res = await authFetch('/api/field/comms/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          text: clean || undefined,
          audioDataUrl: audio?.audioDataUrl,
          audioDurationSec: audio?.audioDurationSec,
          isWalkieTalkie: Boolean(audio),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((json as { error?: string }).error || `Send failed (${res.status})`);
      }
      if (json.message) {
        setLocalSentMsgs((prev) => [...prev, json.message]);
      }
      if (!audio) setChatText('');
      onRefreshCommsRef.current();
    } finally {
      setSending(false);
    }
  };

  const activeMessages = useMemo(() => {
    const base = section === 'support_chat' ? supportChat : opsChat;
    const ch = section === 'support_chat' ? 'support' : 'ops';
    const seen = new Set(base.map((m) => m.id));
    const extras = localSentMsgs.filter((m) => m.channel === ch && !seen.has(m.id));
    return [...base, ...extras];
  }, [section, supportChat, opsChat, localSentMsgs]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[1250] bg-slate-950/60 backdrop-blur-xs flex"
          dir={isRtl ? 'rtl' : 'ltr'}
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: isRtl ? 340 : -340 }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? 340 : -340 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-[90vw] max-w-[390px] h-full bg-white dark:bg-[#0B1220] border-e border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-4 py-4 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center font-extrabold text-sm shrink-0">
                  {inspectorName
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">{inspectorName}</div>
                  <div className="text-[11px] text-sky-200 font-semibold truncate">{inspectorTitle}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4-Section Drawer Tabs */}
            <div className="p-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-1 shrink-0">
              {(
                [
                  { id: 'profile', icon: User, label: pickLang(lang, { en: 'Profile', ar: 'الملف' }) },
                  {
                    id: 'library',
                    icon: BookOpen,
                    label: pickLang(lang, { en: 'Library', ar: 'مكتبتي' }),
                    badge: unreadLibCount,
                  },
                  { id: 'ops_chat', icon: MessageSquare, label: pickLang(lang, { en: 'Ops Room', ar: 'العمليات' }) },
                  { id: 'support_chat', icon: Headphones, label: pickLang(lang, { en: 'Support', ar: 'الدعم' }) },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = section === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSection(t.id)}
                    className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-extrabold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0054A6] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="truncate max-w-full">{t.label}</span>
                    {'badge' in t && t.badge > 0 && (
                      <span className="absolute top-1 end-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono flex items-center justify-center">
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {section === 'profile' && (
                <div className="space-y-3.5">
                  {/* Live Shift Timer Card */}
                  <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-[#0F2942] text-white p-4 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-sky-300">
                        {pickLang(lang, { en: 'On-Duty Shift Timer', ar: 'مؤقت المناوبة الحية' })}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          inspectorStatus === 'off_duty'
                            ? 'bg-slate-700 text-slate-300'
                            : inspectorStatus === 'break'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        }`}
                      >
                        {inspectorStatus === 'off_duty'
                          ? pickLang(lang, { en: 'OFF DUTY', ar: 'خارج الخدمة' })
                          : inspectorStatus === 'break'
                          ? pickLang(lang, { en: 'ON BREAK', ar: 'في استراحة' })
                          : pickLang(lang, { en: 'ACTIVE SHIFT', ar: 'في المناوبة' })}
                      </span>
                    </div>
                    <div className="text-3xl font-mono font-extrabold tracking-widest tabular-nums text-center py-1">
                      {formatShiftTimer(shiftElapsedSec)}
                    </div>
                  </div>

                  {/* Dedicated Duty Status Section (Spacious UX) */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {pickLang(lang, { en: 'Duty Status', ar: 'حالة المناوبة' })}
                      </span>
                      <span className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400">
                        {inspectorStatus === 'available'
                          ? pickLang(lang, { en: 'Available', ar: 'متاح' })
                          : inspectorStatus === 'break'
                          ? pickLang(lang, { en: 'On Break', ar: 'استراحة' })
                          : pickLang(lang, { en: 'Off Duty', ar: 'خارج الخدمة' })}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'available',
                            en: 'Available',
                            ar: 'متاح',
                            dot: 'bg-emerald-500',
                            activeCls:
                              'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-500/25',
                          },
                          {
                            id: 'break',
                            en: 'On Break',
                            ar: 'استراحة',
                            dot: 'bg-amber-400',
                            activeCls:
                              'bg-amber-500 text-slate-950 border-amber-500 shadow-sm ring-2 ring-amber-400/30',
                          },
                          {
                            id: 'off_duty',
                            en: 'Off Duty',
                            ar: 'خارج الخدمة',
                            dot: 'bg-rose-500',
                            activeCls:
                              'bg-rose-600 text-white border-rose-600 shadow-sm ring-2 ring-rose-500/25',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = inspectorStatus === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeStatus(opt.id)}
                            className={`min-h-[46px] px-2 py-2 rounded-xl border text-[11.5px] font-extrabold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                              active
                                ? opt.activeCls
                                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${active ? 'bg-white/90' : opt.dot}`}
                            />
                            <span className="leading-none">{pickLang(lang, { en: opt.en, ar: opt.ar })}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Patrol Scanning KPIs Launcher Button (Opens Detailed KPI Popup) */}
                  <button
                    type="button"
                    onClick={() => setKpiPopupOpen(true)}
                    className="w-full text-start rounded-2xl bg-gradient-to-r from-sky-50 to-emerald-50 dark:from-sky-950/35 dark:to-emerald-950/30 border border-sky-200/80 dark:border-sky-800/60 hover:border-[#0054A6] p-3.5 transition-all cursor-pointer space-y-2 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0F2942] dark:text-white inline-flex items-center gap-1.5">
                        <ScanLine className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                        <span>{pickLang(lang, { en: 'My Patrol Scanning KPIs', ar: 'مؤشرات جولة التفتيش' })}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#0054A6] text-white font-mono text-[10px] font-extrabold">
                        {myKpi ? `${myKpi.currentRoundCoveragePct}%` : '0%'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/90 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-emerald-500 transition-all duration-500"
                        style={{ width: `${myKpi ? myKpi.currentRoundCoveragePct : 0}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                      <span>
                        {myKpi
                          ? `${myKpi.scannedSlotsInRound}/${myKpi.totalParkableSlots} ${pickLang(lang, { en: 'slots scanned', ar: 'مواقف ممسوحة' })}`
                          : pickLang(lang, { en: 'View scanning progress', ar: 'عرض تقدم المسح' })}
                      </span>
                      <span className="text-[#0054A6] dark:text-sky-400 font-extrabold">
                        {pickLang(lang, { en: 'Open KPIs →', ar: 'فتح المؤشرات ←' })}
                      </span>
                    </div>
                  </button>

                  {/* GPS Geofence Card (10m Radius + Moscow Pilot Exception) */}
                  <div
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      geofence.isWithinRadius || geofence.isExemptMoscow
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[#0054A6]" />
                        <span>{pickLang(lang, { en: 'Geofence Location Lock (10m)', ar: 'التحقق الجغرافي للموقع (10م)' })}</span>
                      </span>
                      <button
                        type="button"
                        onClick={onRefreshGps}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                        title="Refresh GPS"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#0054A6]" />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {geofence.isExemptMoscow
                        ? pickLang(lang, {
                            en: 'Moscow Pilot Area Exception Active — Remote field inspection permitted from Dubai/UAE.',
                            ar: 'استثناء منطقة موسكو التجريبية مفعّل — يُسمح بالتفتيش الميداني عن بُعد من دبي/الإمارات.',
                          })
                        : geofence.isWithinRadius
                          ? pickLang(lang, {
                              en: `Verified on-site (${geofence.distanceMeters ?? 0}m from assigned area). Full enforcement unlocked.`,
                              ar: `تم التحقق من تواجدك في الموقع (${geofence.distanceMeters ?? 0}م). جميع صلاحيات التفتيش مفعّلة.`,
                            })
                          : pickLang(lang, {
                              en: `View-Only Mode: You are ${geofence.distanceMeters !== null ? `${geofence.distanceMeters}m` : 'outside'} away from ${assignedArea?.name || 'assigned area'} (must be within 10m to inspect).`,
                              ar: `وضع العرض فقط: أنت خارج نطاق 10 أمتار من ${assignedArea?.nameAr || assignedArea?.name || 'المنطقة المخصصة'}. يمكنك مشاهدة المهام فقط حتى تصل للموقع.`,
                            })}
                    </p>
                  </div>

                  {/* Inspector Details */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{pickLang(lang, { en: 'Badge ID', ar: 'الرقم الوظيفي' })}</span>
                      <span className="font-mono font-extrabold">{inspectorBadgeId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{pickLang(lang, { en: 'Title', ar: 'المسمى الوظيفي' })}</span>
                      <span className="font-bold">{inspectorTitle}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{pickLang(lang, { en: 'Assigned Area', ar: 'المنطقة المخصصة' })}</span>
                      <span className="font-bold text-[#0054A6] dark:text-sky-400">
                        {assignedArea ? (isRtl && assignedArea.nameAr ? assignedArea.nameAr : assignedArea.name) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {section === 'library' && (
                <div className="space-y-2.5">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    {pickLang(lang, { en: 'My Library — Directives & Field Instructions', ar: 'مكتبتي — التعليمات والتوجيهات الميدانية' })}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {library.map((item) => {
                      const isUnread = !item.readBy.includes(userEmail);
                      const isOpen = expandedLibId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleMarkRead(item.id)}
                          className={`w-full text-start rounded-2xl border p-3.5 transition-all cursor-pointer space-y-1.5 ${
                            isUnread
                              ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800'
                              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-slate-900/10 dark:bg-white/10 text-[9.5px] font-extrabold uppercase">
                              {item.category}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {item.priority === 'high' && (
                                <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[9px] font-extrabold">
                                  {pickLang(lang, { en: 'Priority', ar: 'هام' })}
                                </span>
                              )}
                              {isUnread && <span className="w-2 h-2 rounded-full bg-[#0054A6]" />}
                            </div>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {isRtl ? item.titleAr : item.title}
                          </div>
                          <p className={`text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed ${isOpen ? '' : 'line-clamp-2'}`}>
                            {isRtl ? item.bodyAr : item.body}
                          </p>
                          <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1">
                            <span>{item.sender}</span>
                            <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(section === 'ops_chat' || section === 'support_chat') && (
                <div className="flex flex-col h-full min-h-[380px]">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                    {section === 'ops_chat' ? (
                      <>
                        <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                        <span>{pickLang(lang, { en: 'Operations Control Room Live Chat', ar: 'محادثة غرفة العمليات المباشرة' })}</span>
                      </>
                    ) : (
                      <>
                        <Headphones className="w-3.5 h-3.5 text-[#0054A6]" />
                        <span>{pickLang(lang, { en: 'Field Technical Support 24/7', ar: 'الدعم الفني الميداني 24/7' })}</span>
                      </>
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto pe-1 pb-3">
                    {activeMessages.map((m) => {
                      const isMe = m.senderRole === 'inspector';
                      return (
                        <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                              isMe
                                ? 'bg-[#0054A6] text-white rounded-be-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bs-sm'
                            }`}
                          >
                            <div className={`text-[9.5px] font-bold mb-0.5 ${isMe ? 'text-sky-200' : 'text-slate-500'}`}>
                              {m.senderName}
                            </div>
                            {m.text && <div>{m.text}</div>}
                            {m.audioDataUrl && (
                              <WalkieTalkieAudioBubble
                                audioDataUrl={m.audioDataUrl}
                                durationSec={m.audioDurationSec}
                                isMe={isMe}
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

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
                    {section === 'ops_chat' && (
                      <WalkieTalkieRecorderBar
                        lang={lang}
                        disabled={sending}
                        onSendAudio={(audioDataUrl, audioDurationSec) =>
                          handleSendChat('ops', { audioDataUrl, audioDurationSec })
                        }
                      />
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendChat(section === 'support_chat' ? 'support' : 'ops');
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder={pickLang(lang, {
                          en: section === 'support_chat' ? 'Message support...' : 'Or type to Operations Room...',
                          ar: section === 'support_chat' ? 'راسل الدعم الفني...' : 'أو اكتب لغرفة العمليات...',
                        })}
                        className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#0054A6]/30"
                      />
                      <button
                        type="submit"
                        disabled={sending || !chatText.trim()}
                        className="min-w-[42px] min-h-[42px] rounded-xl bg-[#0054A6] hover:bg-[#004282] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
      {kpiPopupOpen && myKpi && (
        <motion.div
          key="patrol-kpi-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[1310] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          dir={isRtl ? 'rtl' : 'ltr'}
          onClick={() => setKpiPopupOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">
                  {pickLang(lang, { en: 'My Patrol Scanning KPIs', ar: 'مؤشرات جولة التفتيش الخاصة بي' })}
                </h3>
                <p className="text-[11px] text-sky-200">
                  {assignedArea ? (isRtl && assignedArea.nameAr ? assignedArea.nameAr : assignedArea.name) : 'Active Area'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKpiPopupOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800 p-3">
                  <div className="text-lg font-mono font-extrabold text-[#0054A6] dark:text-sky-300">
                    {myKpi.scannedSlotsInRound}/{myKpi.totalParkableSlots}
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                    {pickLang(lang, { en: 'Slots Scanned', ar: 'المواقف الممسوحة' })}
                  </div>
                </div>
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800 p-3">
                  <div className="text-lg font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                    {myKpi.completedRoundsToday}/{myKpi.targetRoundsPerDay}
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                    {pickLang(lang, { en: 'Rounds Today', ar: 'جولات اليوم' })}
                  </div>
                </div>
                <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 p-3">
                  <div className="text-lg font-mono font-extrabold text-indigo-700 dark:text-indigo-300">
                    {myKpi.dailyProgressPct}%
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                    {pickLang(lang, { en: 'Daily Target', ar: 'الهدف اليومي' })}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-600 dark:text-slate-300">
                    {pickLang(lang, { en: 'Current Round Coverage', ar: 'تغطية الجولة الحالية' })}
                  </span>
                  <span className="font-mono font-extrabold text-[#0054A6] dark:text-sky-300">
                    {myKpi.currentRoundCoveragePct}%
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-emerald-500 transition-all duration-500"
                    style={{ width: `${myKpi.currentRoundCoveragePct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setKpiPopupOpen(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                {pickLang(lang, { en: 'Done', ar: 'تم' })}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* ============================================================================
 * 2. DAILY SCANNING ROUNDS & COVERAGE PROGRESS BAR
 * ============================================================================ */
export function InspectorRoundCoverageStrip({
  coverage,
  lang,
}: {
  coverage: UnitScanRoundCoverage[];
  lang: Language;
}) {
  const mine = coverage.find((c) => c.unitType === 'inspector') || coverage[0];
  if (!mine) return null;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F2942] dark:text-white">
          <ScanLine className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
          <span>{pickLang(lang, { en: 'My Patrol Scanning KPIs', ar: 'مؤشرات جولة التفتيش الخاصة بي' })}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-bold">
          <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-[#0054A6] dark:text-sky-300 border border-sky-200/70 dark:border-sky-800">
            {mine.scannedSlotsInRound}/{mine.totalParkableSlots}{' '}
            {pickLang(lang, { en: 'slots scanned', ar: 'موقف ممسوح' })}
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800">
            {pickLang(lang, { en: 'Round', ar: 'الجولة' })} {mine.completedRoundsToday}/{mine.targetRoundsPerDay}
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {mine.dailyProgressPct}% {pickLang(lang, { en: 'daily target', ar: 'الهدف اليومي' })}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-emerald-500 transition-all duration-500"
            style={{ width: `${mine.currentRoundCoveragePct}%` }}
          />
        </div>
        <span className="text-[11px] font-mono font-extrabold text-[#0054A6] dark:text-sky-300 tabular-nums shrink-0">
          {mine.currentRoundCoveragePct}% {pickLang(lang, { en: 'of round', ar: 'من الجولة' })}
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. ORGANIZED SLOTS BOXES VIEW (Scalable for 200+ Slots, Like Admin Portal)
 * ============================================================================ */
export function InspectorOrganizedSlotsGrid({
  spaces,
  selectedSpaceId,
  lang,
  onSelectSlot,
}: {
  spaces: ParkingSpace[];
  selectedSpaceId: string;
  lang: Language;
  onSelectSlot: (space: ParkingSpace) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'violation' | 'awaiting_review' | 'occupied' | 'free'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return spaces.filter((s) => {
      const isGraceOrReview = s.status === 'awaiting_review' || s.paymentStatus === 'grace_period';
      if (filter === 'awaiting_review' && !isGraceOrReview) return false;
      if (filter === 'occupied' && (s.status !== 'occupied' || s.paymentStatus === 'grace_period')) return false;
      if (filter !== 'all' && filter !== 'awaiting_review' && filter !== 'occupied' && s.status !== filter) return false;
      if (!q) return true;
      return s.code.toLowerCase().includes(q) || (s.plate || '').toLowerCase().includes(q);
    });
  }, [spaces, filter, search]);

  return (
    <div className="p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: pickLang(lang, { en: 'All', ar: 'الكل' }), count: spaces.length },
              {
                id: 'violation',
                label: pickLang(lang, { en: 'Violations', ar: 'مخالفات' }),
                count: spaces.filter((s) => s.status === 'violation').length,
              },
              {
                id: 'awaiting_review',
                label: pickLang(lang, { en: 'Grace/Review', ar: 'مهلة/تدقيق' }),
                count: spaces.filter((s) => s.status === 'awaiting_review' || s.paymentStatus === 'grace_period').length,
              },
              {
                id: 'occupied',
                label: pickLang(lang, { en: 'Paid', ar: 'مدفوع' }),
                count: spaces.filter((s) => s.status === 'occupied' && s.paymentStatus !== 'grace_period').length,
              },
              {
                id: 'free',
                label: pickLang(lang, { en: 'Free', ar: 'متاح' }),
                count: spaces.filter((s) => s.status === 'free').length,
              },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors ${
                filter === pill.id
                  ? 'bg-[#0054A6] text-white shadow-2xs'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
              }`}
            >
              {pill.label} ({pill.count})
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-44">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pickLang(lang, { en: 'Find bay or plate...', ar: 'بحث برقم الموقف...' })}
            className="w-full ps-8 pe-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
          />
        </div>
      </div>

      <div className="grid grid-cols-5 sm:grid-cols-7 md:grid-cols-9 lg:grid-cols-10 gap-1.5 max-h-[215px] overflow-y-auto pe-1">
        {filtered.map((sp) => {
          const isSelected = selectedSpaceId === sp.code || selectedSpaceId === sp.id;
          const toneCls =
            sp.status === 'violation'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : sp.paymentStatus === 'expired'
                ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-800 text-orange-800 dark:text-orange-200'
                : sp.status === 'awaiting_review' || sp.paymentStatus === 'grace_period'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  : sp.status === 'occupied'
                    ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-200'
                    : sp.type === 'Restricted'
                      ? 'bg-slate-200/70 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200';
          return (
            <motion.button
              key={sp.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onSelectSlot(sp)}
              className={`px-1.5 py-1.5 rounded-lg border text-center cursor-pointer transition-all hover:shadow-xs ${toneCls}`}
            >
              <div className="font-mono text-[10px] font-extrabold leading-tight truncate">{sp.code}</div>
              <div className="text-[8.5px] font-mono opacity-80 truncate mt-0.5">
                {sp.plate ? sp.plate.split(' ').slice(-1)[0] : sp.type}
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. ANIMATED SLOT DETAIL POPUP (On Clicking Any Map Slot or Organized Slot Box)
 * ============================================================================ */
export function InspectorSlotDetailPopup({
  space,
  linkedCase,
  lang,
  viewOnly,
  onClose,
  onInspectSlot,
  onMarkScanned,
  renderInspectWorkbench,
}: {
  space: ParkingSpace | null;
  linkedCase?: InspectionCase | null;
  lang: Language;
  viewOnly: boolean;
  onClose: () => void;
  onInspectSlot: (space: ParkingSpace) => void;
  onMarkScanned?: (space: ParkingSpace, occupancy?: 'occupied' | 'empty') => void;
  renderInspectWorkbench?: (space: ParkingSpace, onFinish: () => void) => React.ReactNode;
}) {
  const [inspectMode, setInspectMode] = useState(false);
  const [showScanOccupancyChoice, setShowScanOccupancyChoice] = useState(false);

  React.useEffect(() => {
    setInspectMode(false);
    setShowScanOccupancyChoice(false);
  }, [space?.id]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {space && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[1280] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            layout
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${
              inspectMode ? 'max-w-2xl' : 'max-w-md'
            } max-h-[92dvh] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col`}
          >
            {/* Header */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                    {space.code}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[10.5px] font-bold">
                    {space.type}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      space.status === 'violation'
                        ? 'bg-rose-100 text-rose-700'
                        : space.status === 'awaiting_review'
                          ? 'bg-amber-100 text-amber-800'
                          : space.status === 'occupied'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {space.status.replace('_', ' ')}
                  </span>
                  {inspectMode && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0054A6] text-white text-[9.5px] font-extrabold uppercase">
                      {pickLang(lang, { en: 'Live Inspection', ar: 'تفتيش مباشر' })}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Zone {space.zoneId} · Source: {space.sourceSystem}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {inspectMode && (
                  <button
                    type="button"
                    onClick={() => setInspectMode(false)}
                    className="px-2.5 h-8 rounded-xl bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    {pickLang(lang, { en: 'Slot Info', ar: 'بيانات الموقف' })}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {inspectMode && renderInspectWorkbench ? (
                renderInspectWorkbench(space, onClose)
              ) : (
                <>
                  {space.plate ? (
                    <div className="flex flex-col items-center gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700">
                      <UaeLicensePlate plate={space.plate} size="md" />
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Payment Compliance:', ar: 'حالة الدفع:' })}{' '}
                        <span className="font-extrabold uppercase">{space.paymentStatus.replace('_', ' ')}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/60 text-center text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      {pickLang(lang, { en: 'Slot is currently free & available.', ar: 'الموقف شاغر ومتاح حالياً.' })}
                    </div>
                  )}

                  {linkedCase && (
                    <div className="rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between font-extrabold text-rose-800 dark:text-rose-200">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{linkedCase.violationType}</span>
                        </span>
                        <span className="font-mono">{linkedCase.id}</span>
                      </div>
                      <div className="text-[11px] text-rose-700 dark:text-rose-300 flex items-center justify-between">
                        <span>Stage: {linkedCase.stage}</span>
                        {linkedCase.fineAed ? (
                          <span className="font-mono font-extrabold">AED {linkedCase.fineAed}</span>
                        ) : null}
                      </div>
                    </div>
                  )}

                  {(linkedCase?.initialObservation?.imageUrl ||
                    linkedCase?.repeatObservation?.imageUrl ||
                    space.photoUrl) && (
                    <img
                      src={
                        linkedCase?.initialObservation?.imageUrl ||
                        linkedCase?.repeatObservation?.imageUrl ||
                        space.photoUrl
                      }
                      alt={space.code}
                      className="w-full max-h-44 object-cover rounded-2xl border border-slate-200 dark:border-slate-700"
                    />
                  )}

                  {viewOnly ? (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          en: 'View-Only Mode: Move within 10m of this parking area to inspect or verify.',
                          ar: 'وضع العرض فقط: يجب التواجد ضمن 10 أمتار من منطقة المواقف للبدء بالتفتيش.',
                        })}
                      </span>
                    </div>
                  ) : showScanOccupancyChoice && onMarkScanned ? (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {pickLang(lang, {
                            en: `Confirm Current Status of Slot ${space.code}`,
                            ar: `تأكيد الحالة الحالية للموقف ${space.code}`,
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowScanOccupancyChoice(false)}
                          className="text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {pickLang(lang, { en: 'Back', ar: 'رجوع' })}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onMarkScanned(space, 'occupied');
                            setShowScanOccupancyChoice(false);
                            onClose();
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Car className="w-4 h-4 shrink-0" />
                          <span>
                            {pickLang(lang, {
                              en: 'Occupied · Still Parked',
                              ar: 'مشغول · المركبة موجودة',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onMarkScanned(space, 'empty');
                            setShowScanOccupancyChoice(false);
                            onClose();
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            {pickLang(lang, {
                              en: 'Empty · Vehicle Left',
                              ar: 'فارغ · غادرت المركبة',
                            })}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {onMarkScanned && (
                        <button
                          type="button"
                          onClick={() => {
                            if (space.status !== 'free' || Boolean(space.plate)) {
                              setShowScanOccupancyChoice(true);
                            } else {
                              onMarkScanned(space, 'empty');
                              onClose();
                            }
                          }}
                          className="min-h-[46px] px-3.5 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{pickLang(lang, { en: 'Mark Scanned', ar: 'تم المسح ✓' })}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onInspectSlot(space);
                          if (renderInspectWorkbench) {
                            setInspectMode(true);
                          } else {
                            onClose();
                          }
                        }}
                        className="flex-1 min-h-[46px] rounded-2xl bg-[#0054A6] hover:bg-[#004282] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                      >
                        <ScanLine className="w-4 h-4" />
                        <span>{pickLang(lang, { en: 'Select & Inspect This Slot', ar: 'اختيار وتفتيش هذا الموقف' })}</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
