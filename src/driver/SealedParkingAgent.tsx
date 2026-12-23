import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot,
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Crosshair,
  ExternalLink,
  Lock,
  MapPin,
  Navigation,
  QrCode,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  DriverBootstrapPayload,
  DriverReceipt,
  DriverVehicle,
  ParkingArea,
  ParkingSpace,
  ParkingZone,
} from '../types/parkingHub';
import { bookParkingSession } from './driverApi';
import { formatDistance, getZoneCoords, haversineMeters, type LatLng } from './ParkingMapLocator';
import type { ParkingTicketData } from './ParkingTicketCard';

export interface SealedParkingAgentProps {
  open: boolean;
  onClose: () => void;
  data: DriverBootstrapPayload;
  driverId: string;
  activeVehicle?: DriverVehicle;
  defaultPlate: string;
  defaultPaymentMethod: DriverReceipt['paymentMethod'];
  isAr: boolean;
  onPaymentSuccess: (nextData: DriverBootstrapPayload, receipt: DriverReceipt) => void;
  onOpenQrTicket: (ticket: ParkingTicketData) => void;
  onFocusOnMap: (zoneId: string, bayId: string) => void;
}

interface AgentCandidateZone {
  zone: ParkingZone;
  areaName: string;
  areaId: string;
  distanceMeters: number;
  etaMinutes: number;
  freeCount: number;
  totalCount: number;
  evFreeCount: number;
  podFreeCount: number;
  bestBay: ParkingSpace | null;
  hourlyRate: number;
}

type MessageKind =
  | 'welcome'
  | 'location_results'
  | 'checkout_link'
  | 'payment_receipt'
  | 'blocked'
  | 'text';

interface AgentMessage {
  id: string;
  sender: 'agent' | 'user';
  kind: MessageKind;
  text: string;
  timestamp: string;
  candidates?: AgentCandidateZone[];
  filterTag?: string;
  receipt?: DriverReceipt;
  ticket?: ParkingTicketData;
}

const GPS_SECTORS: Array<{
  id: string;
  labelEn: string;
  labelAr: string;
  coords: LatLng;
}> = [
  { id: 'corniche', labelEn: 'Corniche West', labelAr: 'الكورنيش غرب', coords: { lat: 24.4958, lng: 54.3574 } },
  { id: 'reem', labelEn: 'Al Reem Island', labelAr: 'جزيرة الريم', coords: { lat: 24.4995, lng: 54.4045 } },
  { id: 'yas', labelEn: 'Yas Bay', labelAr: 'ياس باي', coords: { lat: 24.4628, lng: 54.6025 } },
  { id: 'danah', labelEn: 'Al Danah CBD', labelAr: 'الدانة المركزية', coords: { lat: 24.4918, lng: 54.3672 } },
];

const PAYMENT_OPTIONS: DriverReceipt['paymentMethod'][] = [
  'Apple Pay',
  'Google Pay',
  'ParkPay Wallet',
  'Visa •• 4821',
];

const ABU_DHABI_CENTER: LatLng = { lat: 24.4945, lng: 54.3695 };

const PARKING_DOMAIN_REGEX =
  /park|parking|bay|slot|zone|area|sector|map|ev|charg|pod|handicap|disab|vip|premium|near|closest|detect|gps|locat|coord|tariff|rate|price|fee|cheap|low|cost|pay|book|reserv|checkout|link|ticket|qr|permit|pass|plate|car|vehicl|hour|hr|hrs|min|advance|corniche|reem|yas|danah|saadiyat|maryah|khalifa|promenade|business|hello|hi|hey|help|tow|towing|truck|roadside|battery|tire|fuel|lockout|request|status|active|receipt|order|موقف|مواقف|باركن|حجز|احجز|دفع|ادفع|رابط|خريطة|موقع|قريب|أقرب|شحن|كهرب|همم|تعرفة|سعر|أرخص|سيارة|مركبة|لوحة|تذكرة|تذاكر|تصريح|ساعة|دقائق|الكورنيش|الريم|ياس|الدانة|السعديات|المارية|خليفة|مرحبا|السلام|ونش|سحب|طلب|طلباتي|حالة|بطارية|إطار|وقود|إيصال/i;

const EXTERNAL_SEARCH_BLOCK_REGEX =
  /google|bing|internet|web\s*search|browse|wikipedia|weather|news|stock|crypto|bitcoin|recipe|movie|music|sport|football|politics|chatgpt|openai|translate|طقس|أخبار|انترنت|الإنترنت|جوجل|ويكيبيديا|أسهم|رياضة|مباراة|طبخ/i;

export function SealedParkingAgent({
  open,
  onClose,
  data,
  driverId,
  activeVehicle,
  defaultPlate,
  defaultPaymentMethod,
  isAr,
  onPaymentSuccess,
  onOpenQrTicket,
  onFocusOnMap,
}: SealedParkingAgentProps) {
  const [userCoords, setUserCoords] = useState<LatLng>({ lat: 24.4948, lng: 54.3602 });
  const [locationLabel, setLocationLabel] = useState<string>(
    isAr ? 'وسط أبوظبي' : 'Central Abu Dhabi'
  );
  const [locationPermissionGranted, setLocationPermissionGranted] = useState(false);
  const [locating, setLocating] = useState(false);

  const [selectedZoneId, setSelectedZoneId] = useState<string>(data.zones[0]?.id || 'PZ_A1');
  const [selectedBayId, setSelectedBayId] = useState<string>('AUTO');
  const [selectedPlate, setSelectedPlate] = useState<string>(defaultPlate || data.vehicles[0]?.plate || '');
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [bookingMode, setBookingMode] = useState<'now' | 'advance'>('now');
  const [paymentMethod, setPaymentMethod] = useState<DriverReceipt['paymentMethod']>(defaultPaymentMethod);

  const [inputText, setInputText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [towingOrders, setTowingOrders] = useState<any[]>([]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !driverId) return;
    fetch(`/api/towing/requests?driverId=${encodeURIComponent(driverId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.requests)) setTowingOrders(json.requests);
      })
      .catch(() => {});
  }, [open, driverId]);

  useEffect(() => {
    if (defaultPlate && !selectedPlate) {
      setSelectedPlate(defaultPlate);
    }
  }, [defaultPlate, selectedPlate]);

  useEffect(() => {
    setPaymentMethod(defaultPaymentMethod);
  }, [defaultPaymentMethod]);

  const computeCandidates = useMemo(() => {
    return (
      coords: LatLng,
      filter: 'all' | 'ev' | 'pod' | 'cheap' | 'area' = 'all',
      areaHint?: string
    ): AgentCandidateZone[] => {
      const selectedVeh = data.vehicles.find((v) => v.plate === selectedPlate) || activeVehicle;
      const vehCategory = selectedVeh?.category || 'Standard';

      const areasMap = new Map<string, ParkingArea>();
      for (const a of data.parkingAreas || []) {
        areasMap.set(a.id, a);
      }

      const list: AgentCandidateZone[] = data.zones.map((zone) => {
        const zCoords = getZoneCoords(zone);
        const zSpaces = data.spaces.filter((s) => s.zoneId === zone.id);
        const freeSpaces = zSpaces.filter((s) => s.status === 'free' && s.type !== 'Restricted');

        const sortedFree = [...freeSpaces].sort((a, b) => {
          const aMatch =
            (filter === 'ev' && a.type === 'EV') ||
            (filter === 'pod' && a.type === 'POD') ||
            (vehCategory === 'EV' && a.type === 'EV') ||
            (vehCategory === 'POD' && a.type === 'POD')
              ? -1
              : 0;
          const bMatch =
            (filter === 'ev' && b.type === 'EV') ||
            (filter === 'pod' && b.type === 'POD') ||
            (vehCategory === 'EV' && b.type === 'EV') ||
            (vehCategory === 'POD' && b.type === 'POD')
              ? -1
              : 0;
          return aMatch - bMatch;
        });

        const dist = haversineMeters(coords, zCoords);
        const areaObj = zone.areaId ? areasMap.get(zone.areaId) : undefined;
        const areaName =
          (isAr && areaObj?.nameAr ? areaObj.nameAr : areaObj?.name) ||
          zone.areaName ||
          'Abu Dhabi District';

        return {
          zone,
          areaId: zone.areaId || 'PA-01',
          areaName,
          distanceMeters: dist,
          etaMinutes: Math.max(1, Math.round(dist / 420)),
          freeCount: freeSpaces.length,
          totalCount: zSpaces.length,
          evFreeCount: freeSpaces.filter((s) => s.type === 'EV').length,
          podFreeCount: freeSpaces.filter((s) => s.type === 'POD').length,
          bestBay: sortedFree[0] || null,
          hourlyRate: zone.tariffPeakAed,
        };
      });

      const filtered = list.filter((item) => {
        if (filter === 'ev') return item.evFreeCount > 0;
        if (filter === 'pod') return item.podFreeCount > 0;
        if (filter === 'area' && areaHint) {
          const h = areaHint.toLowerCase();
          return (
            item.zone.name.toLowerCase().includes(h) ||
            item.areaName.toLowerCase().includes(h) ||
            (item.zone.address || '').toLowerCase().includes(h)
          );
        }
        return true;
      });

      const base = filtered.length > 0 ? filtered : list;
      return [...base].sort((a, b) => {
        if (a.freeCount === 0 && b.freeCount > 0) return 1;
        if (b.freeCount === 0 && a.freeCount > 0) return -1;
        if (filter === 'cheap') {
          if (a.hourlyRate !== b.hourlyRate) return a.hourlyRate - b.hourlyRate;
        }
        return a.distanceMeters - b.distanceMeters;
      });
    };
  }, [data.zones, data.spaces, data.parkingAreas, data.vehicles, selectedPlate, activeVehicle, isAr]);

  const initConversation = () => {
    const initialCandidates = computeCandidates(userCoords, 'all').slice(0, 4);
    const best = initialCandidates[0];
    if (best) {
      setSelectedZoneId(best.zone.id);
      setSelectedBayId(best.bestBay?.id || 'AUTO');
    }
    setPayError(null);
    setMessages([
      {
        id: `msg-welcome-${Date.now()}`,
        sender: 'agent',
        kind: 'welcome',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: isAr
          ? 'أهلاً بك في SaaedAI. أعمل محلياً بالكامل داخل النظام (0 توكن إنترنت) — أكتشف موقعك GPS لأقترح أقرب المواقف الشاغرة، وأعرض لك حالة تذاكر المواقف وطلبات السحب فوراً.'
          : 'Welcome to SaaedAI! I run 100% locally inside the system (0 internet tokens) — I detect your GPS location to suggest the nearest available parking and give you instant status on your parking tickets and towing requests.',
        candidates: initialCandidates,
      },
    ]);
  };

  useEffect(() => {
    if (open && messages.length === 0) {
      initConversation();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [messages, open]);

  const activeCandidate = useMemo(() => {
    const list = computeCandidates(userCoords, 'all');
    return list.find((c) => c.zone.id === selectedZoneId) || list[0];
  }, [computeCandidates, userCoords, selectedZoneId]);

  const activeBay = useMemo(() => {
    if (!activeCandidate) return null;
    if (selectedBayId && selectedBayId !== 'AUTO') {
      const explicit = data.spaces.find(
        (s) => s.id === selectedBayId && s.zoneId === activeCandidate.zone.id && s.status === 'free'
      );
      if (explicit) return explicit;
    }
    return activeCandidate.bestBay;
  }, [activeCandidate, selectedBayId, data.spaces]);

  const fareBreakdown = useMemo(() => {
    const zone = activeCandidate?.zone;
    if (!zone) {
      return { hourlyRate: 6, subtotal: 12, vat: 0.6, serviceFee: 2, total: 14.6, isFree: false };
    }
    const hourlyRate = zone.tariffPeakAed;
    const activePermit = data.paymentsPermits.find(
      (p) =>
        p.status === 'active' &&
        p.type !== 'Active Session' &&
        p.plate.toUpperCase() === selectedPlate.toUpperCase() &&
        (p.zoneId === zone.id || p.zoneId === 'ALL')
    );
    const hr = new Date().getHours();
    const isNightFree =
      data.activeConfig.operations.nightFreeParking &&
      (hr >= data.activeConfig.operations.peakEndHour || hr < data.activeConfig.operations.peakStartHour);

    if (activePermit || isNightFree) {
      return { hourlyRate: 0, subtotal: 0, vat: 0, serviceFee: 0, total: 0, isFree: true };
    }

    const subtotal = Math.round(((hourlyRate * durationMinutes) / 60) * 100) / 100;
    const vat = Math.round(subtotal * ((data.activeConfig.operations.vatPct || 5) / 100) * 100) / 100;
    const serviceFee = data.activeConfig.operations.serviceFeeAed || 0;
    const total = Math.round((subtotal + vat + serviceFee) * 100) / 100;
    return { hourlyRate, subtotal, vat, serviceFee, total, isFree: false };
  }, [activeCandidate, data.paymentsPermits, data.activeConfig.operations, selectedPlate, durationMinutes]);

  const pushUserAndAgent = (
    userText: string,
    agentKind: MessageKind,
    agentText: string,
    candidates?: AgentCandidateZone[],
    filterTag?: string
  ) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'user',
        kind: 'text',
        text: userText,
        timestamp: nowTime,
      },
      {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'agent',
        kind: agentKind,
        text: agentText,
        timestamp: nowTime,
        candidates,
        filterTag,
      },
    ]);
  };

  const applyLocationDetection = (coords: LatLng, label: string, granted: boolean, promptText?: string) => {
    setUserCoords(coords);
    setLocationLabel(label);
    setLocationPermissionGranted(granted);
    const ranked = computeCandidates(coords, 'all').slice(0, 4);
    const top = ranked[0];
    if (top) {
      setSelectedZoneId(top.zone.id);
      setSelectedBayId(top.bestBay?.id || 'AUTO');
    }

    pushUserAndAgent(
      promptText || (isAr ? `تحديد موقعي (${label})` : `Detect Location (${label})`),
      'location_results',
      isAr
        ? `تم قفل موقعك محلياً في «${label}». إليك أقرب مناطق المواقف المصنفة حسب المسافة والشواغر:`
        : `Location locked on-device near ${label}. Here are the closest parking areas ranked by distance & open bays:`,
      ranked,
      label
    );
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      applyLocationDetection(
        GPS_SECTORS[0].coords,
        isAr ? GPS_SECTORS[0].labelAr : GPS_SECTORS[0].labelEn,
        true
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const gps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const dist = haversineMeters(gps, ABU_DHABI_CENTER);
        if (dist <= 85_000) {
          applyLocationDetection(
            gps,
            isAr ? 'إحداثيات GPS الفعلية' : `Live GPS (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)})`,
            true
          );
        } else {
          applyLocationDetection(
            GPS_SECTORS[0].coords,
            isAr ? 'الكورنيش غرب (محاكاة قطاع أبوظبي)' : 'Corniche West (Abu Dhabi Sector)',
            true
          );
        }
      },
      () => {
        setLocating(false);
        applyLocationDetection(
          GPS_SECTORS[0].coords,
          isAr ? 'الكورنيش غرب (وضع محلي)' : 'Corniche West (On-Device Coordinates)',
          true
        );
      },
      { enableHighAccuracy: true, timeout: 5500 }
    );
  };

  const handlePickZoneInsideChat = (cand: AgentCandidateZone) => {
    setSelectedZoneId(cand.zone.id);
    setSelectedBayId(cand.bestBay?.id || 'AUTO');
    setPayError(null);
    const bayText = cand.bestBay ? `${cand.bestBay.code} (${cand.bestBay.type})` : isAr ? 'تخصيص تلقائي' : 'Auto-Assign';
    pushUserAndAgent(
      isAr ? `اخترت ${cand.areaName} — ${cand.zone.name}` : `Choose ${cand.areaName} — ${cand.zone.name}`,
      'checkout_link',
      isAr
        ? `تم ربط تفاصيل الموقف «${cand.zone.name}» (${bayText}) مع مركبتك ${selectedPlate}. راجع المدة ورابط الدفع الآمن أدناه لإتمام الحجز:`
        : `Linked ${cand.zone.name} · Bay ${bayText} with plate ${selectedPlate}. Review duration & tap the secure checkout link below to pay:`,
      undefined,
      cand.zone.code
    );
  };

  const handleSendQuery = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    setInputText('');
    const lower = q.toLowerCase();

    // Parse optional hours/minutes mentioned in message
    const hrMatch = lower.match(/(\d+)\s*(h|hr|hrs|hour|hours|ساعة|ساعات)/);
    if (hrMatch) {
      const hrs = Math.min(4, Math.max(1, parseInt(hrMatch[1], 10)));
      setDurationMinutes(hrs * 60);
    } else if (lower.includes('30m') || lower.includes('half') || lower.includes('نصف')) {
      setDurationMinutes(30);
    } else if (lower.includes('ساعتين') || lower.includes('two hour')) {
      setDurationMinutes(120);
    }

    if (lower.includes('advance') || lower.includes('later') || lower.includes('مسبق')) {
      setBookingMode('advance');
    }

    // Strict Sealed Security Guardrail: Block external internet searches & non-parking topics
    const isBlockedExternal =
      EXTERNAL_SEARCH_BLOCK_REGEX.test(q) ||
      (!PARKING_DOMAIN_REGEX.test(q) && q.split(/\s+/).length >= 3);
    if (isBlockedExternal) {
      pushUserAndAgent(
        q,
        'blocked',
        isAr
          ? 'تم حظر الطلب بواسطة جدار الحماية المغلق: هذا المساعد يعمل محلياً دون اتصال بالإنترنت ومخصص حصرياً لخدمات مواقف سعيد، كشف الموقع، الخريطة، والحجز والدفع الآمن.'
          : 'Blocked by Sealed Security Guardrail: External internet search and off-domain topics are disabled. I operate strictly inside SAAED ParkPay UAE for GPS parking detection, map lookup, bay reservation, and checkout.'
      );
      return;
    }

    // 1-Step Smart "Book Nearest" / "Book Best" intent -> lock top candidate and open checkout link
    const isDirectBookNearest =
      (lower.includes('book') || lower.includes('reserv') || lower.includes('park me') || lower.includes('احجز') || lower.includes('حجز')) &&
      (lower.includes('near') || lower.includes('closest') || lower.includes('best') || lower.includes('now') || lower.includes('أقرب') || lower.includes('فوري'));
    if (isDirectBookNearest) {
      const wantEv = lower.includes('ev') || lower.includes('شحن');
      const wantPod = lower.includes('pod') || lower.includes('همم');
      const ranked = computeCandidates(userCoords, wantEv ? 'ev' : wantPod ? 'pod' : 'all');
      const top = ranked[0];
      if (top) {
        setSelectedZoneId(top.zone.id);
        setSelectedBayId(top.bestBay?.id || 'AUTO');
        setThinking(true);
        setTimeout(() => {
          setThinking(false);
          pushUserAndAgent(
            q,
            'checkout_link',
            isAr
              ? `تم تحديد أقرب موقف متاح تلقائياً في «${top.areaName} — ${top.zone.name}» (${top.bestBay?.code || 'AUTO'}) على بُعد ${formatDistance(top.distanceMeters, true)}. راجع التفاصيل واضغط رابط الدفع الآمن:`
              : `Auto-matched closest open bay at ${top.areaName} — ${top.zone.name} (${top.bestBay?.code || 'AUTO'}, ${formatDistance(top.distanceMeters, false)} away). Review and tap the sealed checkout link below:`,
            undefined,
            top.zone.code
          );
        }, 180);
        return;
      }
    }

    // Local System Status: Parking Tickets / Active Sessions
    const isTicketQuery =
      /\b(ticket|tickets|receipt|session|sessions|valid|active|expir)\b|تذكرة|تذاكر|إيصال|جلسة|سارية|منتهية/.test(lower);
    if (isTicketQuery && !lower.includes('book') && !lower.includes('احجز')) {
      const receipts = (Array.isArray(data.receipts) ? data.receipts : []).filter(
        (r) => r.kind === 'parking_booking' || r.kind === 'parking_extension'
      );
      const getEndMs = (r: DriverReceipt) => {
        const startMs = new Date(r.startsAt || r.createdAt).getTime();
        const durMs = (r.durationMinutes || 60) * 60_000;
        return startMs + durMs;
      };
      const getZoneLabel = (zoneId: string | null) =>
        data.zones.find((z) => z.id === zoneId)?.name || zoneId || '—';
      const activeReceipts = receipts.filter((r) => !r.refunded && getEndMs(r) > Date.now());
      if (activeReceipts.length > 0) {
        const summary = activeReceipts
          .slice(0, 3)
          .map((r) => {
            const minsLeft = Math.max(1, Math.round((getEndMs(r) - Date.now()) / 60000));
            return isAr
              ? `• ${r.plate || '—'} — ${getZoneLabel(r.zoneId)} (${r.spaceId || 'AUTO'}) · متبقي ${minsLeft} د · ${r.referenceCode}`
              : `• ${r.plate || '—'} — ${getZoneLabel(r.zoneId)} (${r.spaceId || 'AUTO'}) · ${minsLeft}m left · ${r.referenceCode}`;
          })
          .join('\n');
        pushUserAndAgent(
          q,
          'text',
          isAr ? `لديك ${activeReceipts.length} تذكرة مواقف سارية الآن:\n${summary}` : `You have ${activeReceipts.length} active parking ticket(s):\n${summary}`
        );
      } else if (receipts.length > 0) {
        const latest = receipts[0];
        pushUserAndAgent(
          q,
          'text',
          isAr
            ? `لا توجد تذاكر سارية حالياً. آخر تذكرة: ${latest.plate || '—'} في ${getZoneLabel(latest.zoneId)} (${latest.referenceCode}).`
            : `No active parking tickets right now. Latest ticket: ${latest.plate || '—'} at ${getZoneLabel(latest.zoneId)} (${latest.referenceCode}).`
        );
      } else {
        pushUserAndAgent(
          q,
          'text',
          isAr
            ? 'لا توجد لديك أي تذاكر مواقف مسجلة حالياً. هل ترغب في حجز أقرب موقف؟'
            : 'You have no parking tickets on record yet. Would you like me to find the nearest open bay?'
        );
      }
      return;
    }

    // Local System Status: Towing & Roadside Requests
    const isTowingQuery =
      /\b(tow|towing|truck|roadside|recovery|request|requests|order|battery|tire|fuel|lockout)\b|ونش|سحب|طلب|طلباتي|بطارية|إطار|وقود/.test(lower);
    if (isTowingQuery) {
      if (towingOrders.length === 0) {
        pushUserAndAgent(
          q,
          'text',
          isAr
            ? 'لا توجد لديك أي طلبات سحب أو دعم طريق حالياً. يمكنك تقديم طلب من قائمة «طلباتي» أو خدمة سحب المركبات.'
            : 'You have no active or past towing requests right now. You can submit one from Roadside / Towing Services.'
        );
      } else {
        const activeTow = towingOrders.find((r) => !['closed', 'rejected'].includes(r.status));
        const target = activeTow || towingOrders[0];
        const stageText =
          target.status === 'submitted'
            ? isAr ? '1/6 تقديم · بانتظار الاعتماد' : '1/6 Submitted · Awaiting Approval'
            : target.status === 'approved'
              ? isAr ? '2/6 معتمد · جاري تعيين الونش' : '2/6 Approved · Assigning Truck'
              : target.status === 'assigned'
                ? isAr ? `3/6 تم الإسناد · الوصول خلال ${target.etaMin ?? 12} د` : `3/6 Assigned · ETA ${target.etaMin ?? 12}m`
                : target.status === 'arrived'
                  ? isAr ? '4/6 وصلت مركبة الونش' : '4/6 Truck Arrived'
                  : target.status === 'in_action'
                    ? isAr ? '5/6 جاري تنفيذ الخدمة' : '5/6 Service In Action'
                    : target.status === 'closed'
                      ? isAr ? '6/6 مغلق ومكتمل ✓' : '6/6 Closed & Completed ✓'
                      : isAr ? 'مرفوض' : 'Declined';
        pushUserAndAgent(
          q,
          'text',
          isAr
            ? `حالة طلب السحب ${target.id} (${target.plate}):\n• المرحلة: ${stageText}\n• الخدمة: ${target.serviceLabelAr}\n• الموقع: ${target.pickupAddress}${target.assignedTruckId ? `\n• الونش: ${target.assignedTruckId} (${target.assignedDriverName || ''})` : ''}`
            : `Towing Request ${target.id} (${target.plate}):\n• Stage: ${stageText}\n• Service: ${target.serviceLabel}\n• Location: ${target.pickupAddress}${target.assignedTruckId ? `\n• Unit: ${target.assignedTruckId} (${target.assignedDriverName || ''})` : ''}`
        );
      }
      return;
    }

    if (lower.includes('detect') || lower.includes('near') || lower.includes('gps') || lower.includes('location') || lower.includes('موقعي') || lower.includes('أقرب') || lower.includes('قريب')) {
      handleDetectGps();
      return;
    }

    if (lower.includes('ev') || lower.includes('electric') || lower.includes('charg') || lower.includes('شحن') || lower.includes('كهرب')) {
      const evRanked = computeCandidates(userCoords, 'ev').slice(0, 4);
      pushUserAndAgent(
        q,
        'location_results',
        isAr
          ? 'تمت تصفية المناطق القريبة التي تتوفر بها مواقف شحن كهربائي EV:'
          : 'Filtered nearby parking areas with active EV charging bays:',
        evRanked,
        'EV Chargers'
      );
      return;
    }

    if (lower.includes('pod') || lower.includes('access') || lower.includes('disab') || lower.includes('الهمم')) {
      const podRanked = computeCandidates(userCoords, 'pod').slice(0, 4);
      pushUserAndAgent(
        q,
        'location_results',
        isAr
          ? 'تمت تصفية المواقف القريبة المخصصة لأصحاب الهمم (POD):'
          : 'Filtered nearby parking areas with open POD accessible bays:',
        podRanked,
        'POD Accessible'
      );
      return;
    }

    if (lower.includes('cheap') || lower.includes('low') || lower.includes('tariff') || lower.includes('أرخص') || lower.includes('سعر')) {
      const cheapRanked = computeCandidates(userCoords, 'cheap').slice(0, 4);
      pushUserAndAgent(
        q,
        'location_results',
        isAr
          ? 'أقل المناطق القريبة تعرفةً بالساعة حسب موقعك الحالي:'
          : 'Lowest hourly tariff parking areas closest to your location:',
        cheapRanked,
        'Best Tariff'
      );
      return;
    }

    const districtMatch = ['corniche', 'reem', 'yas', 'business', 'danah', 'promenade', 'الكورنيش', 'الريم', 'ياس'].find((kw) =>
      lower.includes(kw)
    );
    if (districtMatch) {
      const areaFiltered = computeCandidates(userCoords, 'area', districtMatch).slice(0, 4);
      if (areaFiltered[0]) {
        setSelectedZoneId(areaFiltered[0].zone.id);
        setSelectedBayId(areaFiltered[0].bestBay?.id || 'AUTO');
      }
      pushUserAndAgent(
        q,
        'location_results',
        isAr
          ? `نتائج البحث المحلية لقطاع «${q}» مع الشواغر والأسعار الحية:`
          : `On-device match for "${q}" showing live bays and tariffs:`,
        areaFiltered,
        q
      );
      return;
    }

    if (lower.includes('pay') || lower.includes('link') || lower.includes('book') || lower.includes('checkout') || lower.includes('دفع') || lower.includes('رابط') || lower.includes('احجز')) {
      const zone = activeCandidate?.zone;
      pushUserAndAgent(
        q,
        'checkout_link',
        isAr
          ? `رابط الدفع الآمن جاهز للمنطقة «${zone?.name || selectedZoneId}» والمركبة ${selectedPlate}:`
          : `Secure payment link ready for ${zone?.name || selectedZoneId} · Vehicle ${selectedPlate}:`,
        undefined,
        zone?.code
      );
      return;
    }

    // Default helpful local ranking reply
    const fallbackRanked = computeCandidates(userCoords, 'all').slice(0, 4);
    pushUserAndAgent(
      q,
      'location_results',
      isAr
        ? 'تم التحقق محلياً من جميع المناطق المتاحة حول موقعك. اختر المنطقة المفضلة لتجهيز رابط الدفع:'
        : 'Scanned local parking database around your coordinates. Select any area card below to generate your checkout link:',
      fallbackRanked,
      locationLabel
    );
  };

  const handleExecuteSealedCheckout = async () => {
    if (!activeCandidate || !selectedPlate) return;
    setPaying(true);
    setPayError(null);
    try {
      const scheduledStartAt =
        bookingMode === 'advance' ? new Date(Date.now() + 30 * 60_000).toISOString() : undefined;
      const res = await bookParkingSession({
        driverId,
        plate: selectedPlate,
        zoneId: activeCandidate.zone.id,
        spaceId: activeBay?.id,
        durationMinutes,
        tariffMode: 'peak',
        bookingMode,
        scheduledStartAt,
        paymentMethod,
      });

      const validUntil = new Date(
        (bookingMode === 'advance' ? Date.now() + 30 * 60_000 : Date.now()) + durationMinutes * 60_000
      ).toISOString();

      const ticketData: ParkingTicketData = {
        referenceCode: res.receipt.referenceCode,
        plate: selectedPlate,
        zoneId: activeCandidate.zone.id,
        zoneName: activeCandidate.zone.name,
        zoneAddress: activeCandidate.zone.address,
        bayCode: activeBay?.code || res.receipt.spaceId || undefined,
        validUntil,
        startsAt: res.receipt.startsAt,
        bookingMode: res.receipt.bookingMode,
        amountAed: res.receipt.totalAed,
      };

      onPaymentSuccess(res.driverState, res.receipt);

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setMessages((prev) => [
        ...prev,
        {
          id: `rcpt-${Date.now()}`,
          sender: 'agent',
          kind: 'payment_receipt',
          timestamp: nowTime,
          text: isAr
            ? `تم الدفع بنجاح وتأكيد الموقف ${activeBay?.code || ''} في ${activeCandidate.zone.name}!`
            : `Payment verified! Bay ${activeBay?.code || 'Assigned'} at ${activeCandidate.zone.name} is now locked & active.`,
          receipt: res.receipt,
          ticket: ticketData,
        },
      ]);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setPaying(false);
    }
  };

  const checkoutSlug = useMemo(() => {
    const z = activeCandidate?.zone.code || 'ZONE';
    const b = activeBay?.code || 'AUTO';
    return `saaed://parkpay/sealed/${z}/${b}?hrs=${(durationMinutes / 60).toFixed(1)}&aed=${fareBreakdown.total.toFixed(2)}`;
  }, [activeCandidate?.zone.code, activeBay?.code, durationMinutes, fareBreakdown.total]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg h-[92dvh] sm:h-[85dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#F7F9F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            {/* Sealed Agent Header */}
            <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-4 py-3 shrink-0 space-y-2">
              <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#4A9F72] to-emerald-700 text-white flex items-center justify-center shadow-xs shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {isAr ? 'ساعد الذكي (SaaedAI)' : 'SaaedAI'}
                      </h2>
                      <Lock className="w-3.5 h-3.5 text-[#4A9F72] shrink-0" />
                    </div>
                    <div className="text-[11px] text-[#3B8B61] dark:text-emerald-400 font-medium truncate">
                      {isAr
                        ? '0 توكن إنترنت · موقعك وبيانات النظام فقط'
                        : '0 Internet Tokens · Local GPS & System Data'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={initConversation}
                    title={isAr ? 'محادثة جديدة' : 'Reset chat'}
                    aria-label={isAr ? 'محادثة جديدة' : 'Reset chat'}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={isAr ? 'إغلاق' : 'Close'}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Location-Only Sandbox Bar + Instant Sector Simulators */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={locating}
                  className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                    locationPermissionGranted
                      ? 'bg-[#EAF5EF] dark:bg-emerald-950/60 text-[#3B8B61] dark:text-emerald-300 border border-[#4A9F72]/40'
                      : 'bg-[#4A9F72] text-white'
                  }`}
                >
                  <Crosshair className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
                  <span>{isAr ? 'كشف موقعي GPS' : 'Detect GPS'}</span>
                </button>

                {GPS_SECTORS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() =>
                      applyLocationDetection(
                        sec.coords,
                        isAr ? sec.labelAr : sec.labelEn,
                        true,
                        isAr ? `فحص المواقف قرب ${sec.labelAr}` : `Check parking near ${sec.labelEn}`
                      )
                    }
                    className="min-h-[34px] px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer hover:border-[#4A9F72]"
                  >
                    {isAr ? sec.labelAr : sec.labelEn}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 bg-[#F7F9F8] dark:bg-slate-800/70 rounded-xl px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1 truncate">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#4A9F72] shrink-0" />
                  <span className="truncate">
                    {isAr
                      ? 'نطاق مغلق: بيانات المواقف والخريطة فقط · بدون بحث إنترنت'
                      : 'Domain Firewall Active: Parking & Map Only · Zero Web Search'}
                  </span>
                </span>
                <span className="font-mono font-bold text-[#3B8B61] dark:text-emerald-400 shrink-0">
                  {locationLabel}
                </span>
              </div>
            </div>

            {/* Chat Conversation Body */}
            <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3.5">
              {messages.map((msg) => {
                if (msg.sender === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-ee-sm bg-[#4A9F72] text-white px-3.5 py-2.5 text-xs shadow-xs">
                        <div>{msg.text}</div>
                        <div className="text-[9px] text-emerald-100 mt-1 text-end font-mono">{msg.timestamp}</div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2">
                    <div className="w-7 h-7 rounded-xl bg-slate-900 dark:bg-slate-800 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div
                        className={`rounded-2xl rounded-ss-sm border px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                          msg.kind === 'blocked'
                            ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {msg.kind === 'blocked' && (
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 mb-1">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>{isAr ? 'حماية النطاق المغلق' : 'Sealed Security Guardrail'}</span>
                          </div>
                        )}
                        <div>{msg.text}</div>
                        <div className="flex items-center justify-between mt-1.5 text-[9px] text-slate-400 font-mono">
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-[#4A9F72]" />
                            <span>{isAr ? 'معالجة محلية مشفرة' : 'On-device · Sealed'}</span>
                          </span>
                          <span>{msg.timestamp}</span>
                        </div>
                      </div>

                      {/* Parking Area & Zone Candidate Cards inside Chat */}
                      {msg.candidates && msg.candidates.length > 0 && (
                        <div className="space-y-2">
                          {msg.candidates.map((cand) => {
                            const isPicked = selectedZoneId === cand.zone.id;
                            return (
                              <div
                                key={`${msg.id}-${cand.zone.id}`}
                                onClick={() => handlePickZoneInsideChat(cand)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handlePickZoneInsideChat(cand);
                                  }
                                }}
                                className={`w-full text-start rounded-2xl border p-3 transition-all cursor-pointer shadow-2xs ${
                                  isPicked
                                    ? 'bg-[#EAF5EF] dark:bg-emerald-950/40 border-[#4A9F72]'
                                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-[#4A9F72]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-bold text-[#4A9F72] uppercase tracking-wide truncate">
                                      {cand.areaName} · {cand.zone.code}
                                    </div>
                                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                                      {cand.zone.name}
                                    </div>
                                  </div>
                                  <div className="text-end shrink-0">
                                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                      {cand.hourlyRate} AED/hr
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                                      {formatDistance(cand.distanceMeters, isAr)} · {cand.etaMinutes}{' '}
                                      {isAr ? 'د' : 'min'}
                                    </div>
                                  </div>
                                </div>

                                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
                                    <span className="font-bold text-[#3B8B61] dark:text-emerald-400">
                                      {cand.freeCount}/{cand.totalCount} {isAr ? 'شاغر' : 'free'}
                                    </span>
                                    {cand.evFreeCount > 0 && (
                                      <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400 font-semibold">
                                        <Zap className="w-3 h-3" />
                                        {cand.evFreeCount} EV
                                      </span>
                                    )}
                                    {cand.podFreeCount > 0 && (
                                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                                        {cand.podFreeCount} POD
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onFocusOnMap(cand.zone.id, cand.bestBay?.id || 'AUTO');
                                        onClose();
                                      }}
                                      className="px-2 py-1 rounded-lg bg-[#F4F6F5] dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 hover:bg-slate-200 cursor-pointer"
                                    >
                                      <MapPin className="w-3 h-3 text-[#4A9F72]" />
                                      <span>{isAr ? 'خريطة' : 'Map'}</span>
                                    </button>
                                    <span className="inline-flex items-center gap-0.5 font-bold text-[#4A9F72]">
                                      <span>{isAr ? 'حجز ودفع' : 'Book & Pay'}</span>
                                      <ChevronRight className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Linked Details & Sealed Payment Link Card inside Chat */}
                      {msg.kind === 'checkout_link' && activeCandidate && (
                        <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#4A9F72]/60 p-3.5 space-y-3 shadow-sm">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-bold text-[#4A9F72] uppercase">
                                {isAr ? 'تفاصيل الحجز المربوطة' : 'Linked Bay & Vehicle Dossier'}
                              </div>
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {activeCandidate.areaName} — {activeCandidate.zone.name}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onFocusOnMap(activeCandidate.zone.id, activeBay?.id || 'AUTO');
                                onClose();
                              }}
                              className="min-h-[34px] px-2.5 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <MapPin className="w-3 h-3 text-[#4A9F72]" />
                              <span>{isAr ? 'على الخريطة' : 'Map'}</span>
                            </button>
                          </div>

                          {/* Linked Vehicle Plate Selector */}
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            {data.vehicles.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => setSelectedPlate(v.plate)}
                                className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-mono font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                                  selectedPlate === v.plate
                                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900'
                                    : 'bg-[#F7F9F8] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <Car className="w-3 h-3" />
                                <span>{v.plate}</span>
                              </button>
                            ))}
                          </div>

                          {/* Duration & Mode Selector */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              {[30, 60, 120, 180, 240].map((mins) => (
                                <button
                                  key={mins}
                                  type="button"
                                  onClick={() => setDurationMinutes(mins)}
                                  className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-mono font-bold cursor-pointer ${
                                    durationMinutes === mins
                                      ? 'bg-[#4A9F72] text-white'
                                      : 'bg-[#F4F6F5] dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {mins < 60 ? '30m' : `${mins / 60}h`}
                                </button>
                              ))}
                            </div>

                            <div className="inline-flex rounded-xl bg-[#F4F6F5] dark:bg-slate-800 p-0.5">
                              <button
                                type="button"
                                onClick={() => setBookingMode('now')}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                  bookingMode === 'now'
                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500'
                                }`}
                              >
                                {isAr ? 'الآن' : 'Now'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setBookingMode('advance')}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                  bookingMode === 'advance'
                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500'
                                }`}
                              >
                                <CalendarClock className="w-3 h-3" />
                                <span>+30m</span>
                              </button>
                            </div>
                          </div>

                          {/* Complete Linked Details Breakdown */}
                          <div className="rounded-2xl bg-[#F7F9F8] dark:bg-slate-800/70 p-3 space-y-1.5 text-[11px] tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-slate-500">{isAr ? 'الموقف المخصص' : 'Assigned Bay'}</span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {activeBay ? `${activeBay.code} · ${activeBay.type}` : 'Auto-Match'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">{isAr ? 'المركبة والمدة' : 'Vehicle & Duration'}</span>
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {selectedPlate} · {durationMinutes < 60 ? '30m' : `${durationMinutes / 60}h`}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">
                                {isAr ? 'ضريبة القيمة المضافة والخدمة' : `VAT (${data.activeConfig.operations.vatPct}%) & Service`}
                              </span>
                              <span className="font-mono text-slate-700 dark:text-slate-300">
                                AED {(fareBreakdown.vat + fareBreakdown.serviceFee).toFixed(2)}
                              </span>
                            </div>
                            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 text-xs font-bold">
                              <span className="text-slate-900 dark:text-white">{isAr ? 'الإجمالي المستحق' : 'Total Payable'}</span>
                              <span className="font-mono text-[#4A9F72]">
                                {fareBreakdown.isFree
                                  ? isAr ? 'مجاني (تصريح/ليلي)' : 'AED 0.00 (Free)'
                                  : `AED ${fareBreakdown.total.toFixed(2)}`}
                              </span>
                            </div>
                          </div>

                          {/* Payment Method Chips */}
                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            {PAYMENT_OPTIONS.map((pm) => (
                              <button
                                key={pm}
                                type="button"
                                onClick={() => setPaymentMethod(pm)}
                                className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer border ${
                                  paymentMethod === pm
                                    ? 'bg-[#EAF5EF] dark:bg-emerald-950/60 border-[#4A9F72] text-[#3B8B61] dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <CreditCard className="w-3 h-3" />
                                <span>{pm}</span>
                              </button>
                            ))}
                          </div>

                          {/* Clickable Secure In-App Payment Link */}
                          <div className="rounded-2xl bg-slate-900 dark:bg-slate-950 text-white p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[10px] text-emerald-300 font-mono">
                              <span className="inline-flex items-center gap-1 truncate">
                                <Lock className="w-3 h-3 shrink-0" />
                                <span className="truncate">{checkoutSlug}</span>
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </div>
                            <button
                              type="button"
                              disabled={paying}
                              onClick={handleExecuteSealedCheckout}
                              className="w-full min-h-[44px] rounded-xl bg-[#4A9F72] hover:bg-[#3B8B61] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                            >
                              <ShieldCheck className="w-4 h-4 shrink-0" />
                              <span>
                                {paying
                                  ? isAr ? 'جارٍ تنفيذ الدفع الآمن...' : 'Authorizing Sealed Payment...'
                                  : isAr
                                    ? `اضغط للدفع الآن · ${fareBreakdown.total.toFixed(2)} د.إ`
                                    : `Tap Payment Link · Pay AED ${fareBreakdown.total.toFixed(2)}`}
                              </span>
                            </button>
                          </div>

                          {payError && (
                            <div className="text-[11px] text-rose-600 font-semibold">{payError}</div>
                          )}
                        </div>
                      )}

                      {/* Payment Confirmed Receipt & QR Link */}
                      {msg.kind === 'payment_receipt' && msg.receipt && msg.ticket && (
                        <div className="rounded-2xl bg-[#EAF5EF] dark:bg-emerald-950/50 border border-[#4A9F72]/50 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#3B8B61] dark:text-emerald-300">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>{isAr ? 'تم تأكيد التذكرة والدفع' : 'Payment Confirmed & Ticket Issued'}</span>
                            </div>
                            <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                              {msg.receipt.referenceCode}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300">
                            {msg.ticket.plate} · {msg.ticket.zoneName} ({msg.ticket.bayCode || 'AUTO'}) · AED{' '}
                            {msg.receipt.totalAed.toFixed(2)}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onOpenQrTicket(msg.ticket!);
                                onClose();
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#4A9F72] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>{isAr ? 'عرض تذكرة QR' : 'Open QR Ticket'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onFocusOnMap(msg.ticket!.zoneId, msg.ticket!.bayCode || 'AUTO');
                                onClose();
                              }}
                              className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Navigation className="w-3.5 h-3.5 text-[#4A9F72]" />
                              <span>{isAr ? 'الخريطة' : 'Map'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {thinking && (
                <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#4A9F72] animate-pulse" />
                  <span>{isAr ? 'جارٍ تحليل أقرب المواقف على الجهاز...' : 'Matching nearest bays locally...'}</span>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Quick Suggestion Prompts + Offline Input Composer */}
            <div className="bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 px-3.5 pt-2.5 pb-3.5 shrink-0 space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { label: isAr ? 'أقرب موقف لي' : 'Nearest to me', query: isAr ? 'أقرب موقف لي' : 'Nearest parking to me' },
                  { label: isAr ? 'حالة تذاكري' : 'My Tickets', query: isAr ? 'حالة تذاكري' : 'What is my parking ticket status?' },
                  { label: isAr ? 'حالة طلب السحب' : 'Towing Status', query: isAr ? 'حالة طلب السحب' : 'What is my towing request status?' },
                  { label: isAr ? 'احجز أقرب موقف' : 'Book Nearest', query: isAr ? 'احجز أقرب موقف الآن' : 'Book nearest parking now' },
                  { label: isAr ? 'شحن EV' : 'EV Chargers', query: isAr ? 'موقف شحن كهربائي EV' : 'Find EV charger bay' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleSendQuery(chip.query)}
                    className="min-h-[32px] px-2.5 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer hover:bg-[#EAF5EF] hover:text-[#3B8B61]"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendQuery(inputText);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اسأل المساعد المحلي (مثلاً: موقف شحن في الريم ساعتين)...'
                      : 'Ask sealed AI (e.g. EV near Corniche 2 hours)...'
                  }
                  className="flex-1 min-h-[44px] px-3.5 rounded-2xl bg-[#F7F9F8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4A9F72]"
                />
                <button
                  type="submit"
                  aria-label={isAr ? 'إرسال' : 'Send'}
                  className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#4A9F72] hover:bg-[#3B8B61] text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <Send className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
                </button>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
