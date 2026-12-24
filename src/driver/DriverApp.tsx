import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bot,
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  ExternalLink,
  Globe,
  Heart,
  History,
  Home,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Moon,
  ParkingSquare,
  Pencil,
  PlayCircle,
  Plus,
  QrCode,
  Radar,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Ticket,
  TicketCheck,
  Trash2,
  User,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type {
  DriverBootstrapPayload,
  DriverReceipt,
  DriverVehicle,
  InspectionCase,
  ParkingZone,
} from '../types/parkingHub';
import { getShortProcedureBadge } from '../data/abuDhabiViolations2017';
import { UaeLicensePlate } from '../components/UaePlateAndDossier';
import {
  PlatePhotoScanner,
  mapEmirateCodeToDriverName,
  type PlateScanResult,
} from '../components/PlatePhotoScanner';
import { ResilientImage } from '../components/StatusText';
import { ICON_PMS_PNG, SaaedLogo } from '../components/BrandLogos';
import { PortalNotificationsBell, type ClientPortalNotification } from '../components/PortalNotificationsBell';
import {
  AnprPlateScanIcon,
  ColorSwatchIcon,
  EvBoltBadgeIcon,
  EvidenceLensIcon,
  NavAccountIcon,
  NavHomeIcon,
  NavParkIcon,
  NavTicketIcon,
  NavVehicleIcon,
  ParkingPrecinctIcon,
  PodAccessibleIcon,
  SwitchDriverIcon,
} from './DriverIcons';
import {
  ActivitiesSummaryAndHistory,
  SmartServicesAndManageSection,
  WalletModernExtras,
} from './DriverModernServices';
import {
  bookParkingSession,
  deleteDriverVehicle,
  disputeCitationFine,
  driverApiUrl,
  extendParkingSession,
  fetchDriverState,
  payCitationFine,
  purchaseDriverPermit,
  resubmitDriverPermit,
  sendCustomerSmsOtp,
  stopParkingSession,
  toggleDriverPermitAutoRenew,
  topUpDriverWallet,
  updateDriverAuth,
  upsertDriverVehicle,
  verifyCustomerSmsOtp,
} from './driverApi';
import {
  formatDistance,
  getZoneCoords,
  haversineMeters,
  ParkingMapLocator,
  YandexMiniZoneMap,
} from './ParkingMapLocator';
import { ParkingTicketCard, TicketQrModal, type ParkingTicketData } from './ParkingTicketCard';
import {
  enableCustomerPushNotifications,
  getCustomerPushState,
  showCustomerBackgroundNotification,
  triggerTestCustomerPush,
  type CustomerPushState,
} from './pushNotifications';
import { SealedParkingAgent } from './SealedParkingAgent';
import {
  PaymentMethodIcon,
  SimulatedPaymentGatewayOverlay,
  type SimulatedGatewayState,
} from './PaymentMethodWidgets';
import { Icon3DAiSparkOrb, Icon3DParkingPin, Icon3DWalletCard } from '../components/Rich3DIcons';
import { OfflineIndicator, PWAInstallButton } from './usePWAInstall';
import {
  CustomerEcosystemSheets,
  CustomerSmartDock,
  type CustomerSheetKey,
  type SavedCarPin,
} from './CustomerSmartEcosystem';
import { CustomerTowingOrderBanner } from './CustomerTowingOrderBanner';
import { MotoristParityHub, type ParityHubTab } from './MotoristParityHub';
import { PinNearbyParkingsModal } from './PinNearbyParkingsModal';
import { SaaedCinematicIntro } from './SaaedCinematicIntro';
import { WalkthroughScene } from './WalkthroughScene';
import {
  Icon3DNavAccount,
  Icon3DNavBookings,
  Icon3DNavHome,
  Icon3DNavPark,
  Icon3DNavVehicles,
  Icon3DWallet,
} from './Customer3DIcons';
import {
  aerialPlazaMap,
  anprCameraFeedA,
  anprCameraFeedB,
  carEvStudio,
  carSedanStudio,
  carSuvStudio,
  heroParkingBanner,
  operatorAvatar,
  resolveMediaUrl,
  walkthroughCoupePng,
  walkthroughEvCrossoverPng,
  walkthroughRoadsterPng,
} from '../assets/media';

type DriverTab = 'home' | 'book' | 'activity' | 'vehicles' | 'account';
type ActivitySubTab = 'ongoing' | 'history' | 'fines';

const PAYMENT_METHODS: DriverReceipt['paymentMethod'][] = [
  'Apple Pay',
  'Google Pay',
  'ParkPay Wallet',
  'Visa •• 4821',
  'SMS Parking',
];

const EMIRATES: DriverVehicle['emirate'][] = [
  'Abu Dhabi',
  'Dubai',
  'Sharjah',
  'Ajman',
  'Umm Al Quwain',
  'Ras Al Khaimah',
  'Fujairah',
];

const ZONE_THUMBNAILS: Record<string, string> = {
  PZ_A1: aerialPlazaMap,
  PZ_B2: heroParkingBanner,
  PZ_C3: anprCameraFeedA,
  PZ_D4: anprCameraFeedB,
  PZ_R1: heroParkingBanner,
  PZ_R2: aerialPlazaMap,
  PZ_R3: anprCameraFeedB,
  PZ_Y1: aerialPlazaMap,
  PZ_Y2: heroParkingBanner,
  PZ_Y3: anprCameraFeedA,
};

const DRIVER_AVATAR_URL = operatorAvatar;

const INITIAL_FALLBACK_DATA: DriverBootstrapPayload = {
  updatedAt: new Date().toISOString(),
  driver: {
    id: 'DRV-UAE-8841',
    fullName: 'Khalid Al Mansoori',
    fullNameAr: 'خالد المنصوري',
    phone: '+971 50 482 9104',
    email: 'khalid.m@abudhabi.ae',
    uaePassVerified: true,
    walletBalanceAed: 345.5,
    smsAlertsEnabled: true,
    autoRenewEnabled: false,
  },
  vehicles: [],
  receipts: [],
  parkingAreas: [
    {
      id: 'PA-01',
      code: 'CORNICHE',
      name: 'Corniche District',
      nameAr: 'منطقة الكورنيش',
      district: 'Abu Dhabi Corniche',
      lat: 24.4968,
      lng: 54.3562,
    },
  ],
  zones: [
    {
      id: 'PZ_A1',
      code: 'PZ_A1',
      areaId: 'PA-01',
      areaName: 'Corniche District',
      name: 'Corniche Promenade',
      category: 'Standard',
      tariffPeakAed: 6,
      tariffOffPeakAed: 3,
      maxDurationHours: 4,
      gracePeriodMinutes: 10,
      bounds: { x: 148, y: 112, w: 58, h: 245 },
      lat: 24.4968,
      lng: 54.3562,
      address: 'Corniche Road West, Al Bateen, Abu Dhabi',
    },
    {
      id: 'PZ_B2',
      code: 'PZ_B2',
      areaId: 'PA-01',
      areaName: 'Corniche District',
      name: 'Business Bay Plaza',
      category: 'Premium',
      tariffPeakAed: 10,
      tariffOffPeakAed: 5,
      maxDurationHours: 2,
      gracePeriodMinutes: 10,
      bounds: { x: 310, y: 112, w: 58, h: 245 },
      lat: 24.4922,
      lng: 54.3665,
      address: 'Hamdan Bin Mohammed St, Al Danah, Abu Dhabi',
    },
  ],
  spaces: [],
  cases: [],
  paymentsPermits: [],
  activeConfig: {
    id: 'cfg_default',
    name: 'Default System Config',
    description: 'Fallback config',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
    defaultAdminLanguage: 'en',
    zoneConfigs: {},
    fines: {
      nonPaymentAed: 150,
      overstayAed: 100,
      podMisuseAed: 1000,
      evNonChargingAed: 500,
      restrictedZoneAed: 200,
      repeatOffenderMultiplier: 2,
      earlyPaymentDiscountPct: 25,
    },
    enforcement: {
      initialGraceMin: 10,
      systemRecheckMin: 5,
      robotReinspectMin: 10,
      anprConfidenceThresholdPct: 90,
      autoDispatchRobotOnUnpaid: true,
      autoConfirmRestrictedZone: true,
      speedPatrolMps: 3.5,
      batteryReturnThresholdPct: 20,
    },
    operations: {
      peakStartHour: 8,
      peakEndHour: 22,
      vatPct: 5,
      serviceFeeAed: 2,
      targetOccupancyCeilingPct: 85,
      dynamicGuidanceEnabled: true,
      nightFreeParking: true,
    },
  },
};

function getVehicleStudioPhoto(variant: 'sedan' | 'suv' | 'ev'): string {
  if (variant === 'ev') return carEvStudio;
  if (variant === 'suv') return carSuvStudio;
  return carSedanStudio;
}

function StudioCarPhoto({
  variant = 'sedan',
  alt = 'UAE Vehicle',
  className = '',
}: {
  variant?: 'sedan' | 'suv' | 'ev';
  alt?: string;
  className?: string;
}) {
  return (
    <div className={`relative w-full overflow-hidden bg-white dark:bg-slate-900 ${className}`}>
      <img
        src={getVehicleStudioPhoto(variant)}
        alt={alt}
        className="w-full h-full object-cover object-center"
        referrerPolicy="no-referrer"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white via-white/40 to-transparent dark:from-slate-900 dark:via-slate-900/40" />
    </div>
  );
}

function getWalkthroughVehicleImage(variant: 'coupe' | 'ev_crossover' | 'roadster'): string {
  if (variant === 'ev_crossover') return walkthroughEvCrossoverPng;
  if (variant === 'roadster') return walkthroughRoadsterPng;
  return walkthroughCoupePng;
}

function WalkthroughCarVisual({
  variant,
  alt,
}: {
  variant: 'coupe' | 'ev_crossover' | 'roadster';
  alt: string;
}) {
  return (
    <div className="relative w-full h-40 sm:h-52 flex items-center justify-center px-6 bg-transparent">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-3/4 h-4 rounded-full bg-slate-900/15 dark:bg-emerald-400/15 blur-md"
      />
      <img
        src={getWalkthroughVehicleImage(variant)}
        alt={alt}
        className="relative z-10 max-h-full max-w-full w-auto h-auto object-contain drop-shadow-[0_12px_18px_rgba(15,23,42,0.16)]"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${checked ? 'bg-[#0054A6]' : 'bg-slate-300 dark:bg-slate-700'
        }`}
    >
      <div
        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${checked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
          }`}
      />
    </button>
  );
}

function readStoredPref(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export interface DriverAppEmbeddedSession {
  user?: {
    id?: string;
    fullName?: string;
    fullNameAr?: string;
    email?: string;
  };
  initialLang?: 'en' | 'ar';
  onSignOut?: () => void;
}

export interface DriverAppProps {
  embeddedSession?: DriverAppEmbeddedSession;
}

export function DriverApp({ embeddedSession }: DriverAppProps = {}) {
  const [lang, setLang] = useState<'en' | 'ar'>(() =>
    embeddedSession?.initialLang
      ? embeddedSession.initialLang
      : readStoredPref('saaed_driver_lang', 'en') === 'ar'
        ? 'ar'
        : 'en'
  );
  const [darkMode, setDarkMode] = useState(() => readStoredPref('saaed_driver_dark', '0') === '1');
  const [signedIn, setSignedIn] = useState(
    () => Boolean(embeddedSession) || readStoredPref('saaed_driver_signed_in', '0') === '1'
  );
  const [activeDriverId, setActiveDriverId] = useState<string>(() => {
    const embeddedId = embeddedSession?.user?.id || embeddedSession?.user?.email;
    if (embeddedId) return embeddedId;
    return readStoredPref('saaed_driver_id', 'DRV-UAE-8841');
  });

  useEffect(() => {
    const embeddedId = embeddedSession?.user?.id || embeddedSession?.user?.email;
    if (embeddedId && embeddedId !== activeDriverId) {
      setActiveDriverId(embeddedId);
    }
  }, [embeddedSession?.user?.id, embeddedSession?.user?.email]);

  useEffect(() => {
    try {
      window.localStorage.setItem('saaed_driver_id', activeDriverId);
    } catch {
      // ignore storage errors
    }
  }, [activeDriverId]);
  const [loginPhone, setLoginPhone] = useState('50 482 9104');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [otpSentMaskedPhone, setOtpSentMaskedPhone] = useState<string | null>(null);
  const [liveSmsBannerCode, setLiveSmsBannerCode] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const [walkthroughDir, setWalkthroughDir] = useState<1 | -1>(1);
  const [activeTab, setActiveTab] = useState<DriverTab>('home');
  const [activitySubTab, setActivitySubTab] = useState<ActivitySubTab>('ongoing');
  const [activeQrTicket, setActiveQrTicket] = useState<ParkingTicketData | null>(null);
  const [showLeftDrawer, setShowLeftDrawer] = useState(false);
  const [activeCustomerSheet, setActiveCustomerSheet] = useState<CustomerSheetKey>(null);
  const [savedCarPin, setSavedCarPin] = useState<SavedCarPin | null>(() => {
    try {
      const raw = window.localStorage.getItem('saaed_customer_saved_car_v1');
      return raw ? (JSON.parse(raw) as SavedCarPin) : null;
    } catch {
      return null;
    }
  });
  const [activeRoadsideReq, setActiveRoadsideReq] = useState<{
    id: string;
    service: string;
    plate: string;
    zoneName: string;
    status: 'Dispatched' | 'En Route';
    etaMin: number;
    createdAt: string;
  } | null>(null);
  const [showAiAgent, setShowAiAgent] = useState(false);
  const [showMyRequestsModal, setShowMyRequestsModal] = useState(false);
  const [showParityHub, setShowParityHub] = useState(false);
  const [parityHubTab, setParityHubTab] = useState<ParityHubTab>('autopay');
  const [showPinNearbyModal, setShowPinNearbyModal] = useState(false);
  const [myRequestsTowing, setMyRequestsTowing] = useState<any[]>([]);
  const [myRequestsLoading, setMyRequestsLoading] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const [favoriteZones, setFavoriteZones] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('saaed_driver_fav_zones');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // ignore storage restrictions
    }
    return ['PZ_A1'];
  });
  const [favoriteAreas, setFavoriteAreas] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('saaed_driver_fav_areas');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // ignore storage restrictions
    }
    return [];
  });
  const [bookAreaQuery, setBookAreaQuery] = useState('');
  const walkthroughTouchStartXRef = useRef(0);

  const [data, setData] = useState<DriverBootstrapPayload>(INITIAL_FALLBACK_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Booking Flow State
  const [selectedAreaId, setSelectedAreaId] = useState<string>('ALL');
  const [homeZoneSelected, setHomeZoneSelected] = useState(false);
  const [selectedPlate, setSelectedPlate] = useState('AD 5 12345');
  const [customPlateMode, setCustomPlateMode] = useState(false);
  const [customPlateInput, setCustomPlateInput] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState('PZ_A1');
  const [selectedBayId, setSelectedBayId] = useState<string>('AUTO');
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [tariffMode, setTariffMode] = useState<'peak' | 'off_peak'>('peak');
  const [bookingMode, setBookingMode] = useState<'now' | 'advance'>('now');
  const [advanceDelayMin, setAdvanceDelayMin] = useState<number>(30);
  const [paymentMethod, setPaymentMethod] = useState<DriverReceipt['paymentMethod']>('Apple Pay');
  const [cardNumberInput, setCardNumberInput] = useState('4111 1111 1111 1111');
  const [cardOtpInput, setCardOtpInput] = useState('123456');

  // Fines Lookup, Dispute & Payment Modal State
  const [finePlateQuery, setFinePlateQuery] = useState('');
  const [payingCase, setPayingCase] = useState<InspectionCase | null>(null);
  const [extendConfirmDraft, setExtendConfirmDraft] = useState<{
    plate: string;
    addMinutes: number;
    zoneName: string;
    zoneCode: string;
    subtotalAed: number;
    vatAed: number;
    totalAed: number;
    newValidUntil: string;
  } | null>(null);
  const [extendPaymentMethod, setExtendPaymentMethod] =
    useState<DriverReceipt['paymentMethod']>('ParkPay Wallet');
  const [pushState, setPushState] = useState<CustomerPushState>('prompt');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushBannerDismissed, setPushBannerDismissed] = useState(false);
  const lastSeenNoticeIdRef = useRef<string | null>(null);

  useEffect(() => {
    void getCustomerPushState().then((st) => setPushState(st));
  }, []);

  // Re-sync push subscription plates silently when already granted
  useEffect(() => {
    if (!signedIn || !data || pushState !== 'subscribed') return;
    void enableCustomerPushNotifications({
      driverId: data.driver.id,
      plates: data.vehicles.map((v) => v.plate),
    });
  }, [signedIn, data?.driver?.id, data?.vehicles?.length, pushState]);

  // Background OS notification fallback whenever a new notice arrives while app is minimized/hidden
  useEffect(() => {
    const latest = data?.notices?.[0];
    if (!latest) return;
    if (lastSeenNoticeIdRef.current && lastSeenNoticeIdRef.current !== latest.id) {
      if (typeof document !== 'undefined' && document.hidden && pushState === 'subscribed') {
        void showCustomerBackgroundNotification(latest.title, latest.body, '/customer');
      }
    }
    lastSeenNoticeIdRef.current = latest.id;
  }, [data?.notices, pushState]);

  const handleEnablePush = async () => {
    if (!data) return;
    setPushBusy(true);
    try {
      const res = await enableCustomerPushNotifications({
        driverId: data.driver.id,
        plates: data.vehicles.map((v) => v.plate),
      });
      if (res.ok) {
        setPushState('subscribed');
        setToast({
          kind: 'success',
          text: isAr
            ? 'تم تفعيل الإشعارات الفورية بنجاح! ستصلك تنبيهات التذاكر حتى عند إغلاق التطبيق.'
            : 'Push notifications enabled! You will receive ticket & parking alerts even when minimized or closed.',
        });
        await triggerTestCustomerPush(data.driver.id, isAr);
      } else {
        setPushState(Notification.permission === 'denied' ? 'denied' : 'prompt');
        setToast({
          kind: 'error',
          text: res.error || (isAr ? 'تعذر تفعيل الإشعارات' : 'Unable to enable push notifications'),
        });
      }
    } finally {
      setPushBusy(false);
    }
  };
  const [scannedQrPass, setScannedQrPass] = useState<{
    referenceCode: string;
    plate: string;
    status: 'active' | 'expired' | 'unknown';
    areaName?: string | null;
    areaNameAr?: string | null;
    zoneId: string;
    zoneCode: string;
    zoneName: string;
    zoneNameAr?: string | null;
    bayCode: string;
    lat?: number;
    lng?: number;
    validUntil?: string | null;
    durationMinutes?: number | null;
    amountAed?: number | null;
    paymentMethod?: string | null;
    createdAt?: string | null;
  } | null>(null);

  // Detect scanned Parking Pass QR code URL (?qrTicket=... or ?plate=...&zone=...) and open rich popup immediately
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const qrRef = sp.get('qrTicket') || sp.get('ticket') || '';
    const qrPlate = sp.get('plate') || '';
    const qrZone = sp.get('zone') || '';
    if (!qrRef && !(qrPlate && qrZone)) return;

    const qrBay = sp.get('bay') || 'AUTO';
    const qrValidUntil = sp.get('validUntil') || null;
    const qrAmountRaw = sp.get('amount');
    const qrAmount = qrAmountRaw && Number.isFinite(Number(qrAmountRaw)) ? Number(qrAmountRaw) : null;
    const qrMethod = sp.get('method') || null;
    const initialExpired = qrValidUntil ? new Date(qrValidUntil).getTime() <= Date.now() : false;

    setScannedQrPass({
      referenceCode: qrRef || 'PKP-PASS',
      plate: qrPlate || '—',
      status: qrValidUntil ? (initialExpired ? 'expired' : 'active') : 'unknown',
      zoneId: qrZone || '—',
      zoneCode: qrZone || '—',
      zoneName: qrZone || 'Parking Zone',
      bayCode: qrBay,
      validUntil: qrValidUntil,
      amountAed: qrAmount,
      paymentMethod: qrMethod,
    });

    const lookupParams = new URLSearchParams();
    if (qrRef) lookupParams.set('ref', qrRef);
    if (qrPlate) lookupParams.set('plate', qrPlate);
    if (qrZone) lookupParams.set('zone', qrZone);
    if (qrBay) lookupParams.set('bay', qrBay);
    if (qrValidUntil) lookupParams.set('validUntil', qrValidUntil);
    if (qrMethod) lookupParams.set('method', qrMethod);

    fetch(`/api/public/parking-pass?${lookupParams.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (payload?.pass) {
          setScannedQrPass((prev) => ({
            ...(prev || {}),
            ...payload.pass,
            amountAed: payload.pass.amountAed ?? prev?.amountAed ?? null,
            paymentMethod: payload.pass.paymentMethod ?? prev?.paymentMethod ?? null,
          }));
        }
      })
      .catch(() => {
        // keep URL-embedded fallback details
      });
  }, []);

  const dismissScannedQrPass = () => {
    setScannedQrPass(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      ['qrTicket', 'ticket', 'plate', 'zone', 'bay', 'validUntil', 'amount', 'method'].forEach((k) =>
        url.searchParams.delete(k)
      );
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };
  const [disputingCase, setDisputingCase] = useState<InspectionCase | null>(null);
  const [disputeReason, setDisputeReason] = useState('Active ParkPay / SMS parking ticket covered this period');
  const [disputeAttachments, setDisputeAttachments] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [inspectedCase, setInspectedCase] = useState<InspectionCase | null>(null);
  const [finePaymentMethod, setFinePaymentMethod] = useState<DriverReceipt['paymentMethod']>('Apple Pay');
  const [simGateway, setSimGateway] = useState<SimulatedGatewayState | null>(null);
  const finePayKeyRef = useRef<{ caseId: string; key: string } | null>(null);

  // Permits & Vehicles UI State
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [editingVehicleMode, setEditingVehicleMode] = useState(false);
  const [focusedVehicleId, setFocusedVehicleId] = useState<string | null>(null);
  const [showCardsSheet, setShowCardsSheet] = useState(false);
  const [showPermitsModal, setShowPermitsModal] = useState(false);
  const [permitTypeInput, setPermitTypeInput] = useState<'Resident Permit' | 'All Zones Permit' | 'Villa Parking' | 'EV Pass' | 'POD Permit'>('Resident Permit');
  const [villaResidencyInput, setVillaResidencyInput] = useState<'citizen' | 'resident'>('citizen');
  const [permitZoneInput, setPermitZoneInput] = useState<string>('ALL');
  const [permitDaysInput, setPermitDaysInput] = useState<number>(30);
  const [permitAttachments, setPermitAttachments] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [resubmitDraft, setResubmitDraft] = useState<{
    permitId: string;
    referenceId?: string;
    note: string;
    attachments: Array<{ name: string; dataUrl: string }>;
  } | null>(null);
  const [newEmirate, setNewEmirate] = useState<DriverVehicle['emirate']>('Abu Dhabi');
  const [newCode, setNewCode] = useState('5');
  const [newNumber, setNewNumber] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newVehicleType, setNewVehicleType] = useState('Sedan');
  const [newColor, setNewColor] = useState('White');
  const [newCategory, setNewCategory] = useState<DriverVehicle['category']>('Standard');

  const isAr = lang === 'ar';

  useEffect(() => {
    try {
      window.localStorage.setItem('saaed_driver_lang', lang);
      window.localStorage.setItem('saaed_driver_dark', darkMode ? '1' : '0');
      window.localStorage.setItem('saaed_driver_signed_in', signedIn ? '1' : '0');
      window.localStorage.setItem('saaed_driver_id', activeDriverId);
      window.localStorage.setItem('saaed_driver_fav_zones', JSON.stringify(favoriteZones));
      window.localStorage.setItem('saaed_driver_fav_areas', JSON.stringify(favoriteAreas));
    } catch {
      // ignore storage restrictions
    }
  }, [lang, darkMode, signedIn, activeDriverId, favoriteZones, favoriteAreas]);

  useEffect(() => {
    if (embeddedSession) {
      setSignedIn(true);
    }
  }, [embeddedSession]);

  useEffect(() => {
    if (!signedIn) {
      setWalkthroughStep(0);
    }
  }, [signedIn]);

  const handleDriverSignOut = useCallback(() => {
    setShowLeftDrawer(false);
    if (embeddedSession?.onSignOut) {
      embeddedSession.onSignOut();
      return;
    }
    setSignedIn(false);
  }, [embeddedSession]);

  useEffect(() => {
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [isAr, lang]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadDriverData = useCallback(
    async (overrideDriverId?: string, opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const targetId = overrideDriverId || activeDriverId;
        const payload = await fetchDriverState(targetId);
        setData(payload);
        setError(null);
        setSelectedPlate((prev) => {
          if (prev && payload.vehicles.some((v) => v.plate === prev)) return prev;
          return payload.vehicles.find((v) => v.isDefault)?.plate || payload.vehicles[0]?.plate || '';
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reach ParkHub API');
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [activeDriverId]
  );

  useEffect(() => {
    void loadDriverData(activeDriverId);
    const es = new EventSource(driverApiUrl('/api/driver/stream'));
    let refreshTimer: number | null = null;
    es.onmessage = () => {
      if (refreshTimer !== null) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void loadDriverData(activeDriverId, { silent: true });
      }, 400);
    };
    return () => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      es.close();
    };
  }, [loadDriverData, activeDriverId]);

  const myPlatesSet = useMemo(() => {
    return new Set((data?.vehicles || []).map((v) => v.plate.toUpperCase()));
  }, [data]);

  const activeParkingSessions = useMemo(() => {
    if (!data) return [];
    return data.paymentsPermits.filter(
      (p) =>
        p.status === 'active' &&
        p.type === 'Active Session' &&
        new Date(p.validUntil).getTime() > nowMs &&
        myPlatesSet.has(p.plate.toUpperCase())
    );
  }, [data, myPlatesSet, nowMs]);

  const expiredParkingSessions = useMemo(() => {
    if (!data) return [];
    const activePlates = new Set(activeParkingSessions.map((s) => s.plate.toUpperCase()));
    const twelveHoursMs = 12 * 3600_000;
    const seen = new Set<string>();
    return data.paymentsPermits.filter((p) => {
      if (p.type !== 'Active Session') return false;
      const plateUpper = p.plate.toUpperCase();
      if (!myPlatesSet.has(plateUpper)) return false;
      if (activePlates.has(plateUpper)) return false;
      if (p.checkedOutAt) return false;
      const untilMs = new Date(p.validUntil).getTime();
      const isExpiredNow = p.status === 'expired' || untilMs <= nowMs;
      if (!isExpiredNow) return false;
      const stillParked = data.spaces.some(
        (s) => s.status !== 'free' && s.plate && s.plate.toUpperCase() === plateUpper
      );
      const recentlyExpired = Number.isFinite(untilMs) && nowMs - untilMs <= twelveHoursMs;
      if (!stillParked && !recentlyExpired) return false;
      if (seen.has(plateUpper)) return false;
      seen.add(plateUpper);
      return true;
    });
  }, [data, myPlatesSet, activeParkingSessions, nowMs]);

  const displayedParkingSessions = useMemo(
    () => [...activeParkingSessions, ...expiredParkingSessions],
    [activeParkingSessions, expiredParkingSessions]
  );

  const myUnpaidCases = useMemo(() => {
    if (!data) return [];
    return data.cases.filter((c) => {
      const isSettled = c.settlementStatus && c.settlementStatus !== 'unpaid';
      const isDismissed = c.stage === 'rejected';
      return !isSettled && !isDismissed && myPlatesSet.has(c.plate.toUpperCase());
    });
  }, [data, myPlatesSet]);

  const filteredFines = useMemo(() => {
    if (!data) return [];
    const query = finePlateQuery.trim().toUpperCase();
    return data.cases.filter((c) => {
      if (c.stage === 'rejected') return false;
      if (query) {
        return c.plate.toUpperCase().includes(query) || c.id.toUpperCase().includes(query);
      }
      return myPlatesSet.has(c.plate.toUpperCase()) || !c.settlementStatus || c.settlementStatus === 'unpaid';
    });
  }, [data, finePlateQuery, myPlatesSet]);

  const parkingAreas = useMemo(() => {
    const base =
      data?.parkingAreas && data.parkingAreas.length > 0
        ? [...data.parkingAreas]
        : (() => {
            const seen = new Map<string, { id: string; code: string; name: string; nameAr?: string }>();
            for (const z of data?.zones || []) {
              const aId = z.areaId || 'PA-01';
              if (!seen.has(aId)) {
                seen.set(aId, {
                  id: aId,
                  code: aId,
                  name: z.areaName || 'Abu Dhabi District',
                  nameAr: z.areaName || 'أبوظبي',
                });
              }
            }
            return Array.from(seen.values());
          })();
    return base.sort((a, b) => {
      const aFav = favoriteAreas.includes(a.id) ? 1 : 0;
      const bFav = favoriteAreas.includes(b.id) ? 1 : 0;
      return bFav - aFav;
    });
  }, [data?.parkingAreas, data?.zones, favoriteAreas]);

  const toggleFavoriteArea = useCallback(
    (areaId: string) => {
      const target = parkingAreas.find((a) => a.id === areaId);
      const label = target ? (isAr && target.nameAr ? target.nameAr : target.name) : areaId;
      setFavoriteAreas((prev) => {
        const exists = prev.includes(areaId);
        const next = exists ? prev.filter((id) => id !== areaId) : [...prev, areaId];
        setToast({
          kind: 'success',
          text: exists
            ? isAr ? `تمت إزالة ${label} من المفضلة` : `Removed ${label} from Favorites`
            : isAr ? `تم حفظ ${label} في المفضلة` : `Saved ${label} to Favorites`,
        });
        return next;
      });
    },
    [parkingAreas, isAr]
  );

  const toggleFavoriteZone = useCallback(
    (zoneId: string) => {
      const target = data?.zones.find((z) => z.id === zoneId);
      const label = target?.name || zoneId;
      setFavoriteZones((prev) => {
        const exists = prev.includes(zoneId);
        const next = exists ? prev.filter((id) => id !== zoneId) : [...prev, zoneId];
        setToast({
          kind: 'success',
          text: exists
            ? isAr ? `تمت إزالة ${label} من المفضلة` : `Removed ${label} from Favorites`
            : isAr ? `تم حفظ ${label} في المفضلة` : `Saved ${label} to Favorites`,
        });
        return next;
      });
    },
    [data?.zones, isAr]
  );

  const totalFavoritesCount = useMemo(() => {
    const validAreas = favoriteAreas.filter((id) => parkingAreas.some((a) => a.id === id)).length;
    const validZones = favoriteZones.filter((id) => (data?.zones || []).some((z) => z.id === id)).length;
    return validAreas + validZones;
  }, [favoriteAreas, favoriteZones, parkingAreas, data?.zones]);

  const filteredZones = useMemo(() => {
    const allZones = data?.zones || [];
    if (selectedAreaId === 'ALL') return allZones;
    if (selectedAreaId === 'FAV') {
      return allZones.filter(
        (z) => favoriteAreas.includes(z.areaId || 'PA-01') || favoriteZones.includes(z.id)
      );
    }
    const matched = allZones.filter((z) => (z.areaId || 'PA-01') === selectedAreaId);
    return matched.length > 0 ? matched : allZones;
  }, [data?.zones, selectedAreaId, favoriteAreas, favoriteZones]);

  const bookFilteredZones = useMemo(() => {
    const raw = bookAreaQuery.trim().toLowerCase();
    const tokens = raw.split(/\s+/).filter(Boolean);
    const base = filteredZones.filter((z) => {
      if (tokens.length === 0) return true;
      const area = parkingAreas.find((a) => a.id === (z.areaId || 'PA-01'));
      const hay = `${z.name} ${z.code} ${z.address || ''} ${z.category} ${z.areaName || ''} ${area?.name || ''} ${area?.nameAr || ''}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
    return [...base].sort((a, b) => {
      const aFav = favoriteZones.includes(a.id) || favoriteAreas.includes(a.areaId || 'PA-01') ? 1 : 0;
      const bFav = favoriteZones.includes(b.id) || favoriteAreas.includes(b.areaId || 'PA-01') ? 1 : 0;
      return bFav - aFav;
    });
  }, [filteredZones, bookAreaQuery, parkingAreas, favoriteZones, favoriteAreas]);

  useEffect(() => {
    if (filteredZones.length > 0 && !filteredZones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(filteredZones[0].id);
      setSelectedBayId('AUTO');
    }
  }, [filteredZones, selectedZoneId]);

  const selectedZone: ParkingZone | undefined = useMemo(
    () => data?.zones.find((z) => z.id === selectedZoneId) || filteredZones[0] || data?.zones[0],
    [data?.zones, filteredZones, selectedZoneId]
  );

  // Clamp selected duration when switching to a zone with a lower maxDurationHours limit
  useEffect(() => {
    if (!selectedZone) return;
    const maxMins = selectedZone.maxDurationHours * 60;
    if (durationMinutes > maxMins) {
      setDurationMinutes(maxMins);
    }
  }, [selectedZone, durationMinutes]);

  const freeBaysInSelectedZone = useMemo(() => {
    if (!data || !selectedZone) return [];
    return data.spaces.filter((s) => s.zoneId === selectedZone.id && s.status === 'free' && s.type !== 'Restricted');
  }, [data, selectedZone]);

  // Vehicles detected on-street by RMS patrol robots or ANPR without an active paid session yet
  const detectedUnpaidBays = useMemo(() => {
    if (!data) return [];
    const activeSessionPlates = new Set(activeParkingSessions.map((s) => s.plate.toUpperCase()));
    return data.spaces.filter(
      (s) =>
        s.status !== 'free' &&
        s.plate &&
        myPlatesSet.has(s.plate.toUpperCase()) &&
        !activeSessionPlates.has(s.plate.toUpperCase()) &&
        (s.paymentStatus === 'unpaid' || s.paymentStatus === 'grace_period')
    );
  }, [data, myPlatesSet, activeParkingSessions]);

  const liveNetworkSummary = useMemo(() => {
    const visibleZoneIds = new Set(filteredZones.map((z) => z.id));
    const visibleSpaces = (data?.spaces || []).filter((s) => visibleZoneIds.has(s.zoneId));
    const freeTotal = visibleSpaces.filter((s) => s.status === 'free' && s.type !== 'Restricted').length;
    const evFree = visibleSpaces.filter((s) => s.status === 'free' && s.type === 'EV').length;
    const podFree = visibleSpaces.filter((s) => s.status === 'free' && s.type === 'POD').length;
    return { total: visibleSpaces.length, freeTotal, evFree, podFree, zoneCount: filteredZones.length };
  }, [filteredZones, data?.spaces]);

  const activeSelectedVehicle = useMemo(
    () => data?.vehicles.find((v) => v.plate === selectedPlate) || data?.vehicles[0],
    [data?.vehicles, selectedPlate]
  );

  const focusedVehicle = useMemo(
    () => data?.vehicles.find((v) => v.id === focusedVehicleId) || data?.vehicles[0],
    [data?.vehicles, focusedVehicleId]
  );

  const currentPlateToBook = customPlateMode ? customPlateInput.trim().toUpperCase() : selectedPlate;

  const activePlateSession = useMemo(() => {
    if (!currentPlateToBook) return undefined;
    return activeParkingSessions.find((s) => s.plate.toUpperCase() === currentPlateToBook);
  }, [activeParkingSessions, currentPlateToBook]);

  const expiringSoonSessions = useMemo(() => {
    return activeParkingSessions.filter((s) => {
      const rem = new Date(s.validUntil).getTime() - nowMs;
      return rem > 0 && rem <= 15 * 60_000;
    });
  }, [activeParkingSessions, nowMs]);

  const myActivePermits = useMemo(() => {
    if (!data) return [];
    return data.paymentsPermits.filter(
      (p) =>
        p.status === 'active' &&
        p.type !== 'Active Session' &&
        myPlatesSet.has(p.plate.toUpperCase()) &&
        new Date(p.validUntil).getTime() > nowMs
    );
  }, [data, myPlatesSet, nowMs]);

  const myPermitRequests = useMemo(() => {
    if (!data) return [];
    return data.paymentsPermits.filter(
      (p) =>
        (p.status === 'pending_review' || p.status === 'returned' || p.status === 'rejected') &&
        p.type !== 'Active Session' &&
        myPlatesSet.has(p.plate.toUpperCase())
    );
  }, [data, myPlatesSet]);

  const lastParkedZone = useMemo(() => {
    if (!data?.receipts?.length || !data?.zones?.length) return undefined;
    const recent = data.receipts.find(
      (r) => r.kind === 'parking_booking' && r.zoneId && data.zones.some((z) => z.id === r.zoneId)
    );
    if (!recent?.zoneId) return undefined;
    return data.zones.find((z) => z.id === recent.zoneId);
  }, [data?.receipts, data?.zones]);

  const handleApplyScannedVehicle = useCallback(
    (scan: PlateScanResult) => {
      if (scan.emirateCode && scan.emirateCode !== 'OTHER') {
        setNewEmirate(mapEmirateCodeToDriverName(scan.emirateCode));
      }
      if (scan.plateCode) setNewCode(scan.plateCode);
      if (scan.plateNumber) setNewNumber(scan.plateNumber);
      if (scan.vehicleMakeModel && scan.vehicleMakeModel.toLowerCase() !== 'unknown') {
        setNewModel(scan.vehicleMakeModel);
      }
      if (scan.vehicleColor && scan.vehicleColor.toLowerCase() !== 'unknown') {
        setNewColor(scan.vehicleColor);
      }
      const bodyRaw = `${scan.vehicleBodyType || ''} ${scan.vehicleMakeModel || ''}`.toLowerCase();
      if (bodyRaw.includes('ev') || bodyRaw.includes('electric') || bodyRaw.includes('tesla')) {
        setNewVehicleType('EV Crossover');
        setNewCategory('EV');
      } else if (bodyRaw.includes('suv') || bodyRaw.includes('4x4') || bodyRaw.includes('patrol') || bodyRaw.includes('cruiser')) {
        setNewVehicleType('Luxury SUV');
      } else if (bodyRaw.includes('van') || bodyRaw.includes('truck') || bodyRaw.includes('pickup')) {
        setNewVehicleType('Commercial Van');
      } else if (bodyRaw.includes('sedan') || bodyRaw.includes('coupe')) {
        setNewVehicleType('Sedan');
      }
      setToast({
        kind: 'success',
        text: isAr
          ? `تمت قراءة اللوحة تلقائياً: ${scan.formattedPlate}`
          : `Plate auto-filled from photo: ${scan.formattedPlate}`,
      });
    },
    [isAr]
  );

  const activePlatePermit = useMemo(() => {
    if (!currentPlateToBook || !selectedZone) return undefined;
    return data.paymentsPermits.find(
      (p) =>
        p.status === 'active' &&
        p.type !== 'Active Session' &&
        p.plate.toUpperCase() === currentPlateToBook &&
        (p.zoneId === selectedZone.id || p.zoneId === 'ALL') &&
        new Date(p.validUntil).getTime() > nowMs
    );
  }, [data.paymentsPermits, currentPlateToBook, selectedZone, nowMs]);

  const nightFreeActive = useMemo(() => {
    if (!data?.activeConfig.operations.nightFreeParking) return false;
    const targetTimeMs = bookingMode === 'advance' ? nowMs + advanceDelayMin * 60_000 : nowMs;
    const hr = new Date(targetTimeMs).getHours();
    const { peakStartHour, peakEndHour } = data.activeConfig.operations;
    return hr >= peakEndHour || hr < peakStartHour;
  }, [data?.activeConfig.operations, bookingMode, advanceDelayMin, nowMs]);

  const bookingFare = useMemo(() => {
    if (!selectedZone || !data) {
      return { hourlyRate: 6, subtotal: 6, vat: 0.3, serviceFee: 0, total: 6.3, waived: false };
    }
    if (activePlatePermit || nightFreeActive) {
      return { hourlyRate: 0, subtotal: 0, vat: 0, serviceFee: 0, total: 0, waived: true };
    }
    const hourlyRate = tariffMode === 'off_peak' ? selectedZone.tariffOffPeakAed : selectedZone.tariffPeakAed;
    const subtotal = Math.round(((hourlyRate * durationMinutes) / 60) * 100) / 100;
    const vatPct = data.activeConfig.operations.vatPct || 5;
    const serviceFee = data.activeConfig.operations.serviceFeeAed || 0;
    const vat = Math.round(subtotal * (vatPct / 100) * 100) / 100;
    const total = Math.round((subtotal + vat + serviceFee) * 100) / 100;
    return { hourlyRate, subtotal, vat, serviceFee, total, waived: false };
  }, [selectedZone, data, tariffMode, durationMinutes, activePlatePermit, nightFreeActive]);

  const earlyDiscountPct = data?.activeConfig.fines.earlyPaymentDiscountPct || 0;

  const bayCompatibilityWarning = useMemo(() => {
    if (selectedBayId === 'AUTO') return null;
    const bay = freeBaysInSelectedZone.find((b) => b.id === selectedBayId);
    if (!bay) return null;
    const vehicleCategory = customPlateMode ? 'Standard' : activeSelectedVehicle?.category || 'Standard';
    if (bay.type === 'POD' && vehicleCategory !== 'POD') {
      return isAr
        ? `موقف ${bay.code} مخصص لأصحاب الهمم (POD) — الوقوف بدون تصريح يعرضك لغرامة ${data.activeConfig.fines.podMisuseAed} د.إ.`
        : `Bay ${bay.code} is reserved for People of Determination (POD). Non-permit parking triggers an AED ${data.activeConfig.fines.podMisuseAed} fine.`;
    }
    if (bay.type === 'EV' && vehicleCategory !== 'EV') {
      return isAr
        ? `موقف ${bay.code} مخصص لشحن المركبات الكهربائية (EV) — الوقوف دون شحن يعرضك لغرامة ${data.activeConfig.fines.evNonChargingAed} د.إ.`
        : `Bay ${bay.code} is EV Charging only. Non-EV / non-charging occupancy incurs an AED ${data.activeConfig.fines.evNonChargingAed} fine.`;
    }
    return null;
  }, [selectedBayId, freeBaysInSelectedZone, customPlateMode, activeSelectedVehicle?.category, isAr, data.activeConfig.fines]);

  const handleSwitchDriver = async (nextDriverId: string) => {
    setBusy(true);
    try {
      setActiveDriverId(nextDriverId);
      const res = await updateDriverAuth({ mode: 'switch_driver', driverId: nextDriverId });
      setData(res.driver);
      const defaultPlate =
        res.driver.vehicles.find((v) => v.isDefault)?.plate || res.driver.vehicles[0]?.plate || '';
      if (defaultPlate) setSelectedPlate(defaultPlate);
      setToast({
        kind: 'success',
        text: isAr
          ? `تم التبديل إلى حساب ${res.driver.driver.fullNameAr}`
          : `Switched account: ${res.driver.driver.fullName}`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to switch driver' });
    } finally {
      setBusy(false);
    }
  };

  const handleBookParking = async () => {
    if (!data?.vehicles || data.vehicles.length === 0) {
      setToast({
        kind: 'error',
        text: isAr
          ? 'يجب إضافة مركبة واحدة على الأقل في ملفك الشخصي قبل الحجز'
          : 'You must have at least one vehicle in your profile before parking.',
      });
      setActiveTab('vehicles');
      return;
    }
    const plateToBook = customPlateMode ? customPlateInput.trim().toUpperCase() : selectedPlate;
    if (!plateToBook) {
      setToast({
        kind: 'error',
        text: isAr ? 'يرجى اختيار مركبة من ملفك الشخصي أولاً' : 'Please select at least one vehicle from your profile first.',
      });
      setActiveTab('vehicles');
      return;
    }

    const scheduledStartAt =
      bookingMode === 'advance' ? new Date(Date.now() + advanceDelayMin * 60_000).toISOString() : undefined;

    setBusy(true);
    const authCode = `UAE-${String(Date.now()).slice(-6)}`;
    try {
      setSimGateway({
        stage: 'connecting',
        amountAed: bookingFare.total,
        method: paymentMethod,
        label: plateToBook,
        authCode,
      });
      await new Promise((r) => setTimeout(r, 420));
      setSimGateway((prev) => (prev ? { ...prev, stage: 'authorizing' } : null));
      const isCardMethod = paymentMethod.toLowerCase().includes('visa') || paymentMethod.toLowerCase().includes('card');
      const res = await bookParkingSession({
        driverId: activeDriverId,
        plate: plateToBook,
        zoneId: selectedZoneId,
        spaceId: undefined,
        durationMinutes,
        tariffMode,
        bookingMode,
        scheduledStartAt,
        paymentMethod,
        cardNumber: isCardMethod ? cardNumberInput : undefined,
        otpCode: isCardMethod ? cardOtpInput : undefined,
      });
      setSimGateway({
        stage: 'approved',
        amountAed: res.receipt.totalAed,
        method: paymentMethod,
        label: res.receipt.referenceCode,
        authCode: res.receipt.referenceCode,
      });
      await new Promise((r) => setTimeout(r, 650));
      setSimGateway(null);
      setData(res.driverState);
      setSelectedBayId('AUTO');
      setActivitySubTab('ongoing');
      setActiveTab('home');
      setToast({
        kind: 'success',
        text: isAr
          ? `${bookingMode === 'advance' ? 'تم الحجز المسبق' : 'تم تأكيد الوقوف'} (${res.receipt.referenceCode}) · ${res.receipt.totalAed.toFixed(2)} د.إ`
          : `${bookingMode === 'advance' ? 'Bay reserved in advance' : 'Parking started'} (${res.receipt.referenceCode}) · AED ${res.receipt.totalAed.toFixed(2)}`,
      });
    } catch (err) {
      setSimGateway(null);
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Booking failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExtendSession = (plate: string, addMinutes: number) => {
    const cleanPlate = plate.trim().toUpperCase();
    const sessionMatch =
      data?.paymentsPermits.find(
        (p) => p.plate.toUpperCase() === cleanPlate && p.type === 'Active Session' && p.status === 'active'
      ) ||
      data?.paymentsPermits.find(
        (p) => p.plate.toUpperCase() === cleanPlate && p.type === 'Active Session' && p.status === 'expired'
      ) ||
      data?.paymentsPermits.find((p) => p.plate.toUpperCase() === cleanPlate);
    const targetZone =
      data?.zones.find((z) => z.id === sessionMatch?.zoneId) || data?.zones[0];
    const mins = Math.max(30, Math.min(240, Number(addMinutes) || 60));
    const hourlyRate = targetZone?.tariffPeakAed ?? 6;
    const vatPct = data?.activeConfig?.operations?.vatPct ?? 5;
    const subtotalAed = Math.round(((hourlyRate * mins) / 60) * 100) / 100;
    const vatAed = Math.round(subtotalAed * (vatPct / 100) * 100) / 100;
    const totalAed = Math.round((subtotalAed + vatAed) * 100) / 100;
    const baseMs = Math.max(
      Date.now(),
      sessionMatch?.validUntil ? new Date(sessionMatch.validUntil).getTime() : Date.now()
    );
    const newValidUntil = new Date(baseMs + mins * 60_000).toISOString();
    const walletBal = data?.driver?.walletBalanceAed ?? 0;

    setExtendPaymentMethod(walletBal >= totalAed ? 'ParkPay Wallet' : 'Apple Pay');
    setExtendConfirmDraft({
      plate: cleanPlate,
      addMinutes: mins,
      zoneName: targetZone?.name || sessionMatch?.zoneId || 'Parking Zone',
      zoneCode: targetZone?.code || sessionMatch?.zoneId || 'ZONE',
      subtotalAed,
      vatAed,
      totalAed,
      newValidUntil,
    });
  };

  const handleConfirmExtendSession = async () => {
    if (!extendConfirmDraft) return;
    const { plate, addMinutes, totalAed } = extendConfirmDraft;
    const walletBal = data?.driver?.walletBalanceAed ?? 0;
    if (extendPaymentMethod === 'ParkPay Wallet' && walletBal < totalAed) {
      setToast({
        kind: 'error',
        text: isAr
          ? 'رصيد محفظة ParkPay غير كافٍ. يرجى اختيار وسيلة دفع أخرى.'
          : 'Insufficient ParkPay Wallet balance. Please choose another payment method.',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await extendParkingSession({
        driverId: activeDriverId,
        plate,
        addMinutes,
        paymentMethod: extendPaymentMethod,
      });
      setData(res.driverState);
      setExtendConfirmDraft(null);
      setToast({
        kind: 'success',
        text: isAr
          ? `تم تمديد التذكرة +${addMinutes} دقيقة (${res.receipt.plate}) · خصم ${res.receipt.totalAed.toFixed(2)} د.إ عبر ${extendPaymentMethod}`
          : `Extended +${addMinutes}m for ${res.receipt.plate} · AED ${res.receipt.totalAed.toFixed(2)} via ${extendPaymentMethod}`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Extension failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleStopSession = async (plate: string) => {
    setBusy(true);
    try {
      const res: any = await stopParkingSession({ driverId: activeDriverId, plate });
      setData(res.driverState);
      setToast({
        kind: 'success',
        text: res.enforcementHeld
          ? isAr
            ? `تم إنهاء التذكرة للمركبة ${plate} (يبقى الموقف قيد التحقق الميداني حتى إغلاقه)`
            : `Ended paid ticket for ${plate} (bay remains under active enforcement review until cleared)`
          : isAr
            ? `تم إنهاء الجلسة وتحرير الموقف للمركبة ${plate} ومزامنته مع المنظومة`
            : `Checked out ${plate} · Bay released & synced across all portals`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to stop session' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPayFine = async () => {
    if (!payingCase) return;
    setBusy(true);
    const fineDue = Math.round((payingCase.fineAed || 150) * (1 - earlyDiscountPct / 100));
    const authCode = `FIN-${String(Date.now()).slice(-6)}`;
    try {
      setSimGateway({
        stage: 'connecting',
        amountAed: fineDue,
        method: finePaymentMethod,
        label: payingCase.id,
        authCode,
      });
      await new Promise((r) => setTimeout(r, 420));
      setSimGateway((prev) => (prev ? { ...prev, stage: 'authorizing' } : null));
      const isCardFine =
        finePaymentMethod.toLowerCase().includes('visa') || finePaymentMethod.toLowerCase().includes('card');
      if (!finePayKeyRef.current || finePayKeyRef.current.caseId !== payingCase.id) {
        const rand = typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        finePayKeyRef.current = { caseId: payingCase.id, key: `pay-${payingCase.id}-${rand}` };
      }
      const res = await payCitationFine({
        driverId: activeDriverId,
        caseId: payingCase.id,
        paymentMethod: finePaymentMethod,
        cardNumber: isCardFine ? cardNumberInput : undefined,
        otpCode: isCardFine ? cardOtpInput : undefined,
        idempotencyKey: finePayKeyRef.current.key,
      });
      finePayKeyRef.current = null;
      setSimGateway({
        stage: 'approved',
        amountAed: res.receipt.totalAed,
        method: finePaymentMethod,
        label: res.receipt.referenceCode,
        authCode: res.receipt.referenceCode,
      });
      await new Promise((r) => setTimeout(r, 650));
      setSimGateway(null);
      setData(res.driverState);
      setPayingCase(null);
      setToast({
        kind: 'success',
        text: isAr
          ? `تم سداد المخالفة ${res.receipt.referenceCode} بمبلغ ${res.receipt.totalAed.toFixed(2)} د.إ${res.idempotentReplay ? ' (مؤكد مسبقاً)' : ''}`
          : `Citation settled (${res.receipt.referenceCode}) · AED ${res.receipt.totalAed.toFixed(2)}${res.idempotentReplay ? ' (already processed)' : ''}`,
      });
    } catch (err) {
      setSimGateway(null);
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Payment failed' });
    } finally {
      setBusy(false);
    }
  };

  const readFilesAsAttachments = async (
    fileList: FileList | null,
    existing: Array<{ name: string; dataUrl: string }>
  ): Promise<Array<{ name: string; dataUrl: string }>> => {
    if (!fileList || fileList.length === 0) return existing;
    const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']);
    const next = [...existing];
    for (const file of Array.from(fileList)) {
      if (next.length >= 3) break;
      if (!allowed.has(file.type.toLowerCase())) {
        setToast({
          kind: 'error',
          text: isAr ? 'يرجى إرفاق صور JPG/PNG/WEBP أو ملف PDF فقط' : 'Only JPG, PNG, WEBP, or PDF files are supported',
        });
        continue;
      }
      if (file.size > 2.5 * 1024 * 1024) {
        setToast({
          kind: 'error',
          text: isAr ? 'الحد الأقصى لحجم الملف 2.5 ميجابايت' : 'Each attachment must be under 2.5 MB',
        });
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      next.push({ name: file.name, dataUrl });
    }
    return next.slice(0, 3);
  };

  const handleSubmitDispute = async () => {
    if (!disputingCase) return;
    setBusy(true);
    try {
      const res = await disputeCitationFine({
        driverId: activeDriverId,
        caseId: disputingCase.id,
        reason: disputeReason,
        attachments: disputeAttachments,
      });
      setData(res.driverState);
      setDisputingCase(null);
      setDisputeAttachments([]);
      const refTag = res.appealRef ? ` (${res.appealRef})` : '';
      setToast({
        kind: 'success',
        text: isAr
          ? `تم إرسال الاعتراض${refTag} على المخالفة ${disputingCase.id} لمركز العمليات`
          : `Appeal submitted${refTag} for ${disputingCase.id} — operator review queued`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to submit dispute' });
    } finally {
      setBusy(false);
    }
  };

  const handlePurchasePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPlate = selectedPlate || data.vehicles[0]?.plate;
    if (!targetPlate) return;
    if (permitTypeInput === 'Villa Parking' && villaResidencyInput === 'resident' && permitAttachments.length === 0) {
      setToast({
        kind: 'error',
        text: isAr
          ? 'يرجى إرفاق إثبات عقد الإيجار (توثيق) لتصريح موقف الفيلا للمقيمين.'
          : 'Please attach your Rent Contract proof (Tawtheeq) for Resident Villa Parking.',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await purchaseDriverPermit({
        driverId: activeDriverId,
        plate: targetPlate,
        permitType: permitTypeInput,
        applicantResidency: permitTypeInput === 'Villa Parking' ? villaResidencyInput : undefined,
        zoneId: permitZoneInput,
        days: permitDaysInput,
        paymentMethod,
        attachments: permitAttachments,
      });
      setData(res.driverState);
      setPermitAttachments([]);
      const refLabel = res.permit?.referenceId || res.receipt.referenceCode;
      setToast({
        kind: 'success',
        text: isAr
          ? `تم إرسال طلب ${permitTypeInput} للمراجعة (${refLabel}) للمركبة ${targetPlate}`
          : `${permitTypeInput} request submitted for review (${refLabel}) · Pending approval`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to submit permit request' });
    } finally {
      setBusy(false);
    }
  };

  const handleResubmitPermit = async () => {
    if (!resubmitDraft) return;
    setBusy(true);
    try {
      const res = await resubmitDriverPermit({
        driverId: activeDriverId,
        permitId: resubmitDraft.permitId,
        note: resubmitDraft.note.trim() || undefined,
        attachments: resubmitDraft.attachments,
      });
      setData(res.driverState);
      const refLabel = res.permit?.referenceId || resubmitDraft.referenceId || resubmitDraft.permitId;
      setResubmitDraft(null);
      setToast({
        kind: 'success',
        text: isAr
          ? `تمت إعادة إرسال طلب التصريح (${refLabel}) للمراجعة`
          : `Permit request (${refLabel}) resubmitted for Operations review`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to resubmit permit' });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePermitAutoRenew = async (plate: string, permitType: string, nextVal: boolean) => {
    setBusy(true);
    try {
      const res = await toggleDriverPermitAutoRenew({
        driverId: activeDriverId,
        plate,
        permitType,
        autoRenew: nextVal,
      });
      setData(res.driverState);
      setToast({
        kind: 'success',
        text: isAr
          ? `تم ${nextVal ? 'تفعيل' : 'إيقاف'} التجديد التلقائي للتصريح (${plate})`
          : `Auto-renew ${nextVal ? 'enabled' : 'disabled'} for ${plate}`,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to update auto-renew',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNumber.trim()) return;
    setBusy(true);
    try {
      const res = await upsertDriverVehicle({
        driverId: activeDriverId,
        emirate: newEmirate,
        plateCode: newCode || '1',
        plateNumber: newNumber.trim(),
        model: newModel.trim() || 'Passenger Vehicle',
        vehicleType: newVehicleType.trim() || 'Sedan',
        color: newColor.trim() || 'White',
        category: newCategory,
        isDefault: false,
      });
      setData(res.driverState);
      setFocusedVehicleId(res.vehicle.id);
      setNewNumber('');
      setNewModel('');
      setShowAddVehicle(false);
      setToast({
        kind: 'success',
        text: isAr ? `تمت إضافة المركبة ${res.vehicle.plate}` : `Vehicle ${res.vehicle.plate} added to garage`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to save vehicle' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVehicle = async (plate: string) => {
    if (!data || data.vehicles.length <= 1) {
      setToast({
        kind: 'error',
        text: isAr
          ? 'يجب الاحتفاظ بمركبة واحدة على الأقل في ملفك الشخصي'
          : 'At least one vehicle is mandatory in your profile.',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await deleteDriverVehicle(plate, activeDriverId);
      setData(res.driverState);
      setToast({
        kind: 'success',
        text: isAr ? `تمت إزالة المركبة ${plate}` : `Removed ${plate} from your garage`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefaultVehicle = async (v: DriverVehicle) => {
    setBusy(true);
    try {
      const res = await upsertDriverVehicle({
        driverId: activeDriverId,
        emirate: v.emirate,
        plateCode: v.plateCode,
        plateNumber: v.plateNumber,
        model: v.model,
        vehicleType: v.vehicleType,
        color: v.color,
        category: v.category,
        isDefault: true,
      });
      setData(res.driverState);
      setSelectedPlate(res.vehicle.plate);
      setToast({
        kind: 'success',
        text: isAr
          ? `تم تعيين ${res.vehicle.plate} كمركبة افتراضية`
          : `${res.vehicle.plate} set as default UAE plate`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Unable to set default vehicle' });
    } finally {
      setBusy(false);
    }
  };

  const handleWalletTopUp = async (amountAed: number) => {
    setBusy(true);
    try {
      const res = await topUpDriverWallet({
        driverId: activeDriverId,
        amountAed,
        paymentMethod: 'Apple Pay',
      });
      setData(res.driverState);
      setToast({
        kind: 'success',
        text: isAr
          ? `تم شحن المحفظة بمبلغ ${amountAed} د.إ`
          : `Wallet topped up +AED ${amountAed.toFixed(2)}`,
      });
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'Top-up failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreference = async (key: 'smsAlertsEnabled' | 'autoRenewEnabled', val: boolean) => {
    try {
      const res = await updateDriverAuth({
        mode: 'preferences',
        driverId: activeDriverId,
        [key]: val,
      });
      setData(res.driver);
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setOtpCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [otpCooldownSec]);

  // ===================== FULL-SCREEN WALKTHROUGH (ADMIN LOGIN BG + SLIDING NEUTRAL REAL CARS) & DUAL LOGIN =====================
  if (!signedIn) {
    const walkthroughSlides = [
      {
        titleLine1En: 'Effortless Smart Parking,',
        titleLine2En: 'Every Time You Arrive',
        titleLine1Ar: 'مواقف ذكية بكل سهولة،',
        titleLine2Ar: 'لحظة وصولك لأي وجهة',
        descEn:
          'Discover live parking availability across the city, tap the blue P sign, and start your session in seconds.',
        descAr:
          'استكشف المواقف المتاحة حولك مباشرة على الخريطة الحية، اضغط على علامة P الزرقاء وابدأ وقوفك في ثوانٍ.',
        carImg: '/assets/cars/neutral-sedan.webp?v=2',
        bgImg: heroParkingBanner,
        isDaylightBg: true,
        carLabelEn: 'Smart Executive EV',
        carLabelAr: 'سيدان كهربائية ذكية',
      },
      {
        titleLine1En: 'Cashless ParkPay Wallet',
        titleLine2En: '& Instant Digital Permits',
        titleLine1Ar: 'محفظة بارك باي الرقمية',
        titleLine2Ar: 'وتصاريح فورية بلا معاملات',
        descEn:
          'Link your vehicles once, enable Auto Top-Up, and manage residential permits, exemptions, and Family Safety Zone.',
        descAr:
          'اربط مركباتك مرة واحدة، فعّل التعبئة التلقائية، وأدر التصاريح السكنية ونطاق أمان العائلة بكل سلاسة.',
        carImg: '/assets/cars/neutral-suv.webp?v=2',
        bgImg: '/assets/walkthrough-bg-downtown.webp?v=1',
        isDaylightBg: false,
        carLabelEn: 'Family Smart SUV',
        carLabelAr: 'مركبة عائلية ذكية',
        kickerEn: 'Wallet · Permits',
        kickerAr: 'المحفظة · التصاريح',
      },
      {
        titleLine1En: '24/7 Roadside Care &',
        titleLine2En: 'Complete Peace of Mind',
        titleLine1Ar: 'مساعدة فورية على الطريق',
        titleLine2Ar: 'وراحة بال على مدار الساعة',
        descEn:
          'Pin your parked car location, request roadside assistance anytime, and track receipts or citations in one tap.',
        descAr:
          'احفظ موقع مركبتك بدقة، اطلب مساعدة الطريق في أي وقت، وتابع إيصالاتك ومخالفاتك بضغطة واحدة.',
        carImg: '/assets/cars/neutral-coupe.webp?v=2',
        bgImg: '/assets/walkthrough-bg-marina.webp?v=1',
        isDaylightBg: false,
        carLabelEn: 'Grand Tourer Coupe',
        carLabelAr: 'كوبيه كهربائية حديثة',
        kickerEn: 'Pin · Roadside Care',
        kickerAr: 'الموقع · مساعدة الطريق',
      },
    ];

    const goToSlide = (nextIdx: number) => {
      setWalkthroughDir(nextIdx >= walkthroughStep ? 1 : -1);
      setWalkthroughStep(nextIdx);
    };

    const handleTouchStart = (e: React.TouchEvent | React.MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input')) return;
      walkthroughTouchStartXRef.current = 'touches' in e ? e.touches[0].clientX : e.clientX;
    };
    const handleTouchEnd = (e: React.TouchEvent | React.MouseEvent) => {
      if (!walkthroughTouchStartXRef.current) return;
      const touchEndX = 'changedTouches' in e ? e.changedTouches[0].clientX : e.clientX;
      const diff = touchEndX - walkthroughTouchStartXRef.current;
      walkthroughTouchStartXRef.current = 0;
      if (Math.abs(diff) > 44) {
        if (diff > 0 && walkthroughStep > 0) {
          goToSlide(walkthroughStep - 1);
        } else if (diff < 0 && walkthroughStep < 2) {
          goToSlide(walkthroughStep + 1);
        } else if (diff < 0 && walkthroughStep === 2) {
          goToSlide(3);
        }
      }
    };

    const handleRequestSmsOtp = async (e?: React.FormEvent) => {
      e?.preventDefault();
      const rawPhone = loginPhone.trim();
      if (rawPhone.replace(/[^\d]/g, '').length < 7) {
        setLoginError(
          isAr ? 'يرجى إدخال رقم هاتف متحرك إماراتي صحيح' : 'Please enter a valid UAE mobile number (e.g. 50 482 9104)'
        );
        return;
      }
      setOtpBusy(true);
      setLoginError(null);
      try {
        const res = await sendCustomerSmsOtp({
          phone: rawPhone.startsWith('+') || rawPhone.startsWith('0') ? rawPhone : `+971${rawPhone}`,
          driverId: activeDriverId,
        });
        setOtpSentMaskedPhone(res.maskedPhone);
        setLiveSmsBannerCode(res.smsCode);
        setLoginOtp('');
        setOtpCooldownSec(45);
      } catch (err) {
        setLoginError(err instanceof Error ? err.message : 'Unable to send SMS OTP');
      } finally {
        setOtpBusy(false);
      }
    };

    const handleVerifySmsOtpLogin = async (e?: React.FormEvent) => {
      e?.preventDefault();
      const cleanCode = loginOtp.trim();
      if (cleanCode.length < 4) {
        setLoginError(isAr ? 'يرجى إدخال رمز التحقق المرسل عبر الرسالة النصية' : 'Please enter the 6-digit SMS verification code');
        return;
      }
      setOtpBusy(true);
      setLoginError(null);
      try {
        const rawPhone = loginPhone.trim();
        const res = await verifyCustomerSmsOtp({
          phone: rawPhone.startsWith('+') || rawPhone.startsWith('0') ? rawPhone : `+971${rawPhone}`,
          otp: cleanCode,
          driverId: activeDriverId,
        });
        setData(res.driver);
        setLiveSmsBannerCode(null);
        setOtpSentMaskedPhone(null);
        setSignedIn(true);
        loadDriverData(activeDriverId);
      } catch (err) {
        setLoginError(err instanceof Error ? err.message : 'Invalid verification code');
      } finally {
        setOtpBusy(false);
      }
    };

    // Full-Screen Animated Backdrop (Combines Main Login Smart Parking Hero BG + Downtown & Marina Street-Parking BGs)
    const activeBgSrc =
      walkthroughStep < 3
        ? walkthroughSlides[walkthroughStep].bgImg
        : heroParkingBanner;
    const isDaylightHeroBg =
      walkthroughStep < 3 ? walkthroughSlides[walkthroughStep].isDaylightBg : true;

    const renderAdminHeroBackdrop = () => (
      <div
        className={`fixed inset-0 z-0 pointer-events-none select-none overflow-hidden transition-colors duration-700 ${
          darkMode ? 'bg-[#07111F]' : 'bg-[#ECF2F9]'
        }`}
      >
        {/* Subtle ambient architectural radial wash behind the faded skyline */}
        <div
          aria-hidden="true"
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            background: darkMode
              ? 'radial-gradient(circle at 22% 18%, rgba(2,132,199,0.22) 0%, transparent 48%), radial-gradient(circle at 80% 78%, rgba(16,185,129,0.12) 0%, transparent 50%)'
              : 'radial-gradient(circle at 20% 18%, rgba(2,132,199,0.16) 0%, transparent 50%), radial-gradient(circle at 82% 82%, rgba(0,84,166,0.12) 0%, transparent 52%)',
          }}
        />

        {/* Main Smart Parking Spot background photograph kept clearly visible with gentle edge fading */}
        <div
          className="absolute inset-0"
          style={{
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,1) 14%, rgba(0,0,0,1) 82%, rgba(0,0,0,0.4) 100%), linear-gradient(to right, rgba(0,0,0,0.5) 0%, rgba(0,0,0,1) 10%, rgba(0,0,0,1) 90%, rgba(0,0,0,0.5) 100%)',
            WebkitMaskComposite: 'source-in',
            maskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,1) 14%, rgba(0,0,0,1) 82%, rgba(0,0,0,0.4) 100%), linear-gradient(to right, rgba(0,0,0,0.5) 0%, rgba(0,0,0,1) 10%, rgba(0,0,0,1) 90%, rgba(0,0,0,0.5) 100%)',
            maskComposite: 'intersect',
          }}
        >
          <AnimatePresence mode="sync">
            <motion.img
              key={activeBgSrc}
              src={activeBgSrc}
              alt="UAE Smart Street Parking Bay"
              referrerPolicy="no-referrer"
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{
                opacity: darkMode ? 0.5 : isDaylightHeroBg ? 0.68 : 0.56,
                scale: 1.01,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          </AnimatePresence>
        </div>

        {/* Light vertical veil for crisp text readability while keeping the main parking spot visible */}
        <div
          aria-hidden="true"
          className="absolute inset-0 transition-all duration-700"
          style={{
            background: darkMode
              ? 'linear-gradient(180deg, rgba(7,17,31,0.52) 0%, rgba(7,17,31,0.16) 46%, rgba(7,17,31,0.68) 100%)'
              : 'linear-gradient(180deg, rgba(236,242,249,0.52) 0%, rgba(236,242,249,0.12) 48%, rgba(236,242,249,0.62) 100%)',
          }}
        />
      </div>
    );

    if (walkthroughStep < 3) {
      const slide = walkthroughSlides[walkthroughStep];
      const slideOffset = (isAr ? -1 : 1) * walkthroughDir * 72;
      const slideKicker =
        walkthroughStep === 0
          ? isAr
            ? 'اكتشاف مباشر · إرشاد ذكي'
            : 'Live Discovery · Smart Guidance'
          : walkthroughStep === 1
            ? isAr
              ? 'المحفظة الرقمية · التصاريح'
              : 'ParkPay Wallet · Digital Permits'
            : isAr
              ? 'الموقع المحفوظ · مساعدة الطريق'
              : 'Location Pin · Roadside Care';

      return (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleTouchStart}
          onMouseUp={handleTouchEnd}
          className="relative min-h-[100dvh] w-full overflow-hidden flex flex-col justify-between text-slate-900 dark:text-white select-none"
        >
          {renderAdminHeroBackdrop()}

          {/* Minimal Top Bar: SAAED Lockup + Theme / Language / Skip */}
          <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-3 shrink-0">
            <div className="flex flex-col items-start select-none pointer-events-none">
              <SaaedLogo className="h-7 sm:h-8 drop-shadow-[0_3px_7px_rgba(100,116,139,0.2)] dark:drop-shadow-[0_3px_8px_rgba(0,0,0,0.38)]" />
              <span className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#0054A6] dark:text-sky-300">
                {isAr ? 'المواقف الذكية' : 'Smart Parking'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                aria-label="Toggle theme"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
                className="min-h-[40px] px-3 rounded-xl bg-white/80 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
              >
                {isAr ? 'EN' : 'العربية'}
              </button>
              <button
                type="button"
                onClick={() => goToSlide(3)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
              >
                {isAr ? 'تخطي' : 'Skip'}
              </button>
            </div>
          </header>

          {/* Main Responsive Editorial Stage: Balanced 2-column on desktop, thumb-friendly stack on mobile */}
          <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-2 flex flex-col lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 justify-center min-h-0">
            {/* Architectural Smart Parking Visual Scene */}
            <div className="lg:col-span-6 lg:order-2 flex flex-col items-center justify-center">
              <AnimatePresence mode="wait" custom={slideOffset}>
                <motion.div
                  key={`scene-${walkthroughStep}`}
                  custom={slideOffset}
                  initial={{ opacity: 0, x: slideOffset, scale: 0.94, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: -slideOffset, scale: 0.95, filter: 'blur(4px)' }}
                  transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full"
                >
                  <WalkthroughScene step={walkthroughStep} isAr={isAr} darkMode={darkMode} />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Editorial Copy + Progress Controls (Integrated cleanly into desktop column; anchored below on mobile) */}
            <div className="lg:col-span-6 lg:order-1 mt-2 lg:mt-0 w-full max-w-lg mx-auto lg:mx-0">
              <div className="rounded-[28px] bg-white/84 dark:bg-slate-900/82 backdrop-blur-2xl border border-white/90 dark:border-slate-700/75 shadow-[0_20px_50px_rgba(11,34,57,0.12)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.4)] p-5 sm:p-7 space-y-5 text-center lg:text-start">
                {/* Clean Unboxed Step Index + Animated Segmented Progress Bar */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 flex items-center gap-1.5" role="tablist" aria-label="Intro steps">
                    {walkthroughSlides.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        role="tab"
                        aria-selected={walkthroughStep === idx}
                        onClick={() => goToSlide(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className="relative h-1.5 flex-1 rounded-full bg-slate-200/90 dark:bg-slate-700/80 overflow-hidden cursor-pointer"
                      >
                        <motion.span
                          initial={false}
                          animate={{
                            scaleX: idx < walkthroughStep ? 1 : idx === walkthroughStep ? 1 : 0,
                            opacity: idx <= walkthroughStep ? 1 : 0,
                          }}
                          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                          style={{ transformOrigin: isAr ? 'right center' : 'left center' }}
                          className="absolute inset-0 bg-gradient-to-r from-[#0054A6] to-[#0284C7] dark:from-sky-400 dark:to-sky-300 rounded-full"
                        />
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    0{walkthroughStep + 1} / 03
                  </span>
                </div>

                <AnimatePresence mode="wait" custom={slideOffset}>
                  <motion.div
                    key={`text-${walkthroughStep}`}
                    initial={{ opacity: 0, x: slideOffset * 0.4, y: 6 }}
                    animate={{ opacity: 1, x: 0, y: 0 }}
                    exit={{ opacity: 0, x: -slideOffset * 0.35, y: -6 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-2.5"
                  >
                    <p className="text-[11.5px] font-semibold text-[#0054A6] dark:text-sky-300 tracking-wide">
                      {slideKicker}
                    </p>
                    <h1 className="text-[22px] sm:text-[28px] lg:text-[32px] font-extrabold tracking-tight text-[#0F2942] dark:text-white leading-[1.18] [text-wrap:balance]">
                      <span className="block">{isAr ? slide.titleLine1Ar : slide.titleLine1En}</span>
                      <span className="block bg-gradient-to-r from-[#0054A6] to-[#0284C7] dark:from-sky-300 dark:to-sky-400 bg-clip-text text-transparent">
                        {isAr ? slide.titleLine2Ar : slide.titleLine2En}
                      </span>
                    </h1>
                    <p className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto lg:mx-0">
                      {isAr ? slide.descAr : slide.descEn}
                    </p>
                  </motion.div>
                </AnimatePresence>

                {/* Primary Thumb-Zone Navigation Controls */}
                <div className="flex items-center gap-2.5 pt-1">
                  {walkthroughStep > 0 && (
                    <button
                      type="button"
                      onClick={() => goToSlide(Math.max(0, walkthroughStep - 1))}
                      aria-label={isAr ? 'السابق' : 'Previous'}
                      className="min-w-[50px] min-h-[50px] rounded-2xl bg-slate-100/90 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <ChevronLeft className={`w-5 h-5 ${isAr ? 'rotate-180' : ''}`} />
                    </button>
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (walkthroughStep < 2) {
                        goToSlide(walkthroughStep + 1);
                      } else {
                        goToSlide(3);
                      }
                    }}
                    className="flex-1 min-h-[50px] px-5 rounded-2xl bg-[#0054A6] hover:bg-[#004488] dark:bg-sky-500 dark:hover:bg-sky-400 text-white font-bold text-sm cursor-pointer ring-1 ring-inset ring-white/15 shadow-[0_10px_24px_-8px_rgba(0,84,166,0.45)] flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <span>
                      {walkthroughStep < 2
                        ? isAr
                          ? 'التالي'
                          : 'Next'
                        : isAr
                          ? 'ابدأ وتسجيل الدخول'
                          : 'Get Started & Sign In'}
                    </span>
                    <ChevronRight className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
                  </motion.button>
                </div>
              </div>
            </div>
          </main>

          <footer className="relative z-10 w-full max-w-5xl mx-auto px-4 pb-4 sm:pb-6 pt-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
            {isAr
              ? 'اسحب للتنقل · منظومة ساعد للمواقف الذكية'
              : 'Swipe to explore · SAAED Smart Parking Ecosystem'}
          </footer>

          {/* Scanned QR Parking Pass Verification Popup (opened when anyone scans a booking QR code) */}
      <AnimatePresence>
        {scannedQrPass && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            onClick={dismissScannedQrPass}
          >
            <motion.div
              initial={{ y: '100%', opacity: 0.5 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.5 }}
              transition={{ type: 'spring', damping: 30, stiffness: 320, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-[28px] bg-white dark:bg-slate-900 border-0 shadow-[0_24px_64px_-12px_rgba(7,22,42,0.45)] overflow-hidden"
            >
              {/* Status Header */}
              <div
                className={`px-5 py-4 text-white flex items-center justify-between gap-3 bg-gradient-to-r ${
                  scannedQrPass.status === 'expired'
                    ? 'from-rose-600 via-red-600 to-rose-700'
                    : 'from-emerald-600 via-teal-600 to-[#0054A6]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/85">
                      {isAr ? 'تذكرة موقف ساعد الرقمية' : 'SAAED DIGITAL PARKING PASS'}
                    </div>
                    <h3 className="text-base font-extrabold truncate">
                      {scannedQrPass.status === 'expired'
                        ? isAr ? 'تذكرة منتهية الصلاحية' : 'Parking Ticket Expired'
                        : isAr ? 'تذكرة موقف سارية ومدفوعة' : 'Valid & Paid Parking Pass'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissScannedQrPass}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Plate + Ref Strip */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                  <UaeLicensePlate plate={scannedQrPass.plate} size="md" />
                  <div className="text-end min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'رقم المرجع' : 'PASS REF'}
                    </div>
                    <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {scannedQrPass.referenceCode}
                    </div>
                  </div>
                </div>

                {/* Detailed Parking Info Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'المنطقة' : 'Zone'}
                    </div>
                    <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white truncate">
                      {scannedQrPass.zoneCode}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {isAr ? scannedQrPass.zoneNameAr || scannedQrPass.zoneName : scannedQrPass.zoneName}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'رقم الموقف' : 'Bay / Slot'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-[#0054A6] dark:text-sky-400">
                      {scannedQrPass.bayCode}
                    </div>
                    {scannedQrPass.areaName && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {isAr ? scannedQrPass.areaNameAr || scannedQrPass.areaName : scannedQrPass.areaName}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'سارية حتى' : 'Valid Until'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-slate-900 dark:text-white">
                      {scannedQrPass.validUntil
                        ? new Date(scannedQrPass.validUntil).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {scannedQrPass.validUntil
                        ? new Date(scannedQrPass.validUntil).toLocaleDateString(isAr ? 'ar-AE' : 'en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : ''}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'الرسوم المدفوعة' : 'Paid Amount'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                      {typeof scannedQrPass.amountAed === 'number'
                        ? `AED ${scannedQrPass.amountAed.toFixed(2)}`
                        : 'Paid'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {scannedQrPass.paymentMethod || (isAr ? 'دفع إلكتروني' : 'Digital Payment')}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${scannedQrPass.lat ?? 24.4945},${scannedQrPass.lng ?? 54.3695}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[46px] rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'الملاحة للموقف' : 'Navigate (Maps)'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={dismissScannedQrPass}
                    className="min-h-[46px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isAr ? 'إغلاق' : 'Done'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <OfflineIndicator lang={lang} />
        </div>
      );
    }

    // ===================== FULL-SCREEN CUSTOMER LOGIN (UAE PASS + PHONE NUMBER & SMS OTP) =====================
    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto flex flex-col justify-between text-slate-900 dark:text-white"
      >
        {renderAdminHeroBackdrop()}

        {/* Live Native iOS/Android SMS OTP Notification Banner (When Customer Requests SMS OTP) */}
        <AnimatePresence>
          {liveSmsBannerCode && (
            <motion.div
              initial={{ opacity: 0, y: -48, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -36, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="fixed top-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-50"
            >
              <div className="rounded-2xl bg-slate-950/95 text-white border border-sky-400/35 shadow-2xl px-4 py-3 backdrop-blur-xl flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{isAr ? 'رسالة نصية SMS · الآن' : 'SMS MESSAGE · SAAED · NOW'}</span>
                  </div>
                  <div className="text-xs text-slate-100 mt-0.5">
                    {isAr ? 'رمز التحقق الخاص بك في ساعد:' : 'Your SAAED Customer App code is'}{' '}
                    <span className="font-mono text-sm font-black text-emerald-300 tracking-wider">
                      {liveSmsBannerCode}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLoginOtp(liveSmsBannerCode)}
                  className="px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-sky-600 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  {isAr ? 'تعبئة الرمز' : 'Auto-Fill'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Bar */}
        <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setLoginError(null);
              goToSlide(0);
            }}
            className="h-9 px-3.5 rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl border border-white/90 dark:border-slate-700/80 text-xs font-extrabold text-[#0F2942] dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
            <span>{isAr ? 'الجولة التعريفية' : 'Walkthrough'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="h-9 w-9 rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl border border-white/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shadow-2xs"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
              className="h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/80 backdrop-blur-xl border border-white/90 dark:border-slate-700/80 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer shadow-2xs"
            >
              {isAr ? 'EN' : 'العربية'}
            </button>
          </div>
        </header>

        {/* Center Dual Sign-In Frosted Glass Card */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-3">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md rounded-[30px] bg-white/88 dark:bg-slate-900/88 backdrop-blur-2xl border border-white/95 dark:border-slate-700/80 shadow-[0_24px_60px_rgba(11,34,57,0.22)] p-5 sm:p-6 space-y-4"
          >
            {/* Centered SAAED Logo (Same as Customer App Header) + Smart Parking Slogan */}
            <div className="text-center space-y-2">
              <div className="flex flex-col items-center justify-center select-none pointer-events-none">
                <SaaedLogo className="h-9 sm:h-10 drop-shadow-[0_3px_8px_rgba(15,41,66,0.18)] dark:drop-shadow-[0_3px_10px_rgba(0,0,0,0.4)]" />
                <span className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-[#0054A6] dark:text-sky-300">
                  {isAr ? 'المواقف الذكية' : 'Smart Parking'}
                </span>
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F2942] dark:text-white">
                  {isAr ? 'تسجيل دخول المتعاملين' : 'Customer Sign In'}
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {isAr
                    ? 'سجل الدخول عبر الهوية الرقمية أو رقم الهاتف المتحرك (SMS OTP)'
                    : 'Sign in with UAE PASS or your UAE mobile number via SMS OTP'}
                </p>
              </div>
            </div>

            {/* 1. Official Emerald UAE PASS Button (Proportioned Lockup & 12px Standard Radius) */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.006 }}
              whileTap={{ scale: 0.985 }}
              disabled={otpBusy}
              onClick={async () => {
                setLoginError(null);
                await updateDriverAuth({ mode: 'uae_pass', driverId: activeDriverId, phone: loginPhone }).catch(() => null);
                setSignedIn(true);
                loadDriverData(activeDriverId);
              }}
              aria-label={isAr ? 'تسجيل الدخول بالهوية الرقمية' : 'Sign in with UAE PASS'}
              className="relative w-full h-[48px] rounded-[12px] overflow-hidden bg-[#00A86B] ring-1 ring-inset ring-white/15 shadow-[0_6px_18px_-8px_rgba(0,168,107,0.45)] hover:brightness-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]/70 focus-visible:ring-offset-2 cursor-pointer transition-all disabled:opacity-50"
            >
              {/* Pure-green background edge sampled directly from the attachment so ICC/Display-P3 color matches seamlessly */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-no-repeat"
                style={{
                  backgroundImage:
                    'url(/assets/aistudio/Screenshot_2026-12-21_at_11.39.58_PM_2bd9290b.png)',
                  backgroundSize: '100% 600%',
                  backgroundPosition: 'top center',
                }}
              />
              {/* Properly proportioned UAE PASS / الهوية الرقمية lockup (~24px mark height inside 48px button) */}
              <img
                src="/assets/aistudio/Screenshot_2026-12-21_at_11.39.58_PM_2bd9290b.png"
                alt={isAr ? 'الهوية الرقمية UAE PASS' : 'UAE PASS Digital Identity'}
                draggable={false}
                className="pointer-events-none select-none absolute left-1/2 top-1/2 h-[56px] w-auto max-w-none"
                style={{ transform: 'translate(-46.7%, -58.9%)' }}
              />
            </motion.button>

            {/* Clean OR Divider */}
            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-slate-200 dark:border-slate-700/80" />
              <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                {isAr ? 'أو عبر رقم الهاتف (SMS)' : 'or mobile SMS OTP'}
              </span>
              <div className="flex-1 border-t border-slate-200 dark:border-slate-700/80" />
            </div>

            {/* 2. Secondary Option: Mobile Phone Number + SMS OTP Flow */}
            {!otpSentMaskedPhone ? (
              <form onSubmit={handleRequestSmsOtp} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'رقم الهاتف المتحرك' : 'UAE Mobile Number'}
                  </label>
                  <div className="flex items-center gap-2" dir="ltr">
                    <span className="h-[46px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-extrabold text-[#0F2942] dark:text-white inline-flex items-center gap-1.5 shrink-0">
                      <span>🇦🇪</span>
                      <span>+971</span>
                    </span>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={loginPhone}
                      onChange={(e) => {
                        setLoginPhone(e.target.value);
                        setLoginError(null);
                      }}
                      placeholder="50 482 9104"
                      className="flex-1 h-[46px] px-3.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                </div>

                {loginError && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {loginError}
                  </div>
                )}

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={otpBusy}
                  className="w-full min-h-[48px] rounded-[14px] bg-[#0B2239] hover:bg-[#103152] dark:bg-white dark:hover:bg-slate-100 text-white dark:text-[#0B2239] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer ring-1 ring-inset ring-white/10 shadow-[0_8px_20px_-8px_rgba(11,34,57,0.4)] transition-colors disabled:opacity-50"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>
                    {otpBusy
                      ? isAr
                        ? 'جارٍ إرسال رمز التحقق...'
                        : 'Sending SMS Code...'
                      : isAr
                        ? 'إرسال رمز التحقق عبر SMS'
                        : 'Send SMS Verification Code'}
                  </span>
                </motion.button>
              </form>
            ) : (
              <form onSubmit={handleVerifySmsOtpLogin} className="space-y-3">
                <div className="rounded-xl bg-[#E8F2FC]/80 dark:bg-sky-950/40 border border-[#0054A6]/20 dark:border-sky-400/20 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 dark:text-sky-100 font-semibold truncate">
                    {isAr ? `أُرسل الرمز إلى ${otpSentMaskedPhone}` : `SMS sent to ${otpSentMaskedPhone}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSentMaskedPhone(null);
                      setLiveSmsBannerCode(null);
                      setLoginError(null);
                    }}
                    className="text-[11px] font-extrabold text-[#0054A6] dark:text-sky-300 underline shrink-0 cursor-pointer"
                  >
                    {isAr ? 'تغيير الرقم' : 'Change'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'رمز التحقق (6 أرقام)' : 'Enter 6-Digit SMS OTP'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    dir="ltr"
                    value={loginOtp}
                    onChange={(e) => {
                      setLoginOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6));
                      setLoginError(null);
                    }}
                    placeholder="• • • • • •"
                    className="w-full h-[50px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center text-xl font-mono font-black tracking-[0.38em] text-[#0F2942] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                  />
                </div>

                {loginError && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {loginError}
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
                  <span>{isAr ? 'لم يصلك الرمز؟' : "Didn't receive SMS?"}</span>
                  <button
                    type="button"
                    disabled={otpCooldownSec > 0 || otpBusy}
                    onClick={() => void handleRequestSmsOtp()}
                    className="font-extrabold text-[#0054A6] dark:text-sky-300 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {otpCooldownSec > 0
                      ? isAr
                        ? `إعادة الإرسال (${otpCooldownSec}ث)`
                        : `Resend in ${otpCooldownSec}s`
                      : isAr
                        ? 'إعادة إرسال الرمز'
                        : 'Resend SMS OTP'}
                  </button>
                </div>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={otpBusy || loginOtp.length < 4}
                  className="w-full min-h-[50px] rounded-[14px] bg-[#0054A6] hover:bg-[#004488] dark:bg-sky-500 dark:hover:bg-sky-400 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ring-1 ring-inset ring-white/15 shadow-[0_10px_24px_-8px_rgba(0,84,166,0.45)] transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {otpBusy
                      ? isAr
                        ? 'جارٍ التحقق والدخول...'
                        : 'Verifying OTP...'
                      : isAr
                        ? 'تأكيد الرمز وتسجيل الدخول'
                        : 'Verify OTP & Sign In'}
                  </span>
                </motion.button>
              </form>
            )}

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>{isAr ? 'منظومة ساعد للمواقف الذكية' : 'SAAED Smart Parking Ecosystem'}</span>
              <PWAInstallButton lang={lang} compact />
            </div>
          </motion.div>
        </main>

        {/* Scanned QR Parking Pass Verification Popup (opened when anyone scans a booking QR code) */}
      <AnimatePresence>
        {scannedQrPass && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            onClick={dismissScannedQrPass}
          >
            <motion.div
              initial={{ y: '100%', opacity: 0.5 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.5 }}
              transition={{ type: 'spring', damping: 30, stiffness: 320, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-[28px] bg-white dark:bg-slate-900 border-0 shadow-[0_24px_64px_-12px_rgba(7,22,42,0.45)] overflow-hidden"
            >
              {/* Status Header */}
              <div
                className={`px-5 py-4 text-white flex items-center justify-between gap-3 bg-gradient-to-r ${
                  scannedQrPass.status === 'expired'
                    ? 'from-rose-600 via-red-600 to-rose-700'
                    : 'from-emerald-600 via-teal-600 to-[#0054A6]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/85">
                      {isAr ? 'تذكرة موقف ساعد الرقمية' : 'SAAED DIGITAL PARKING PASS'}
                    </div>
                    <h3 className="text-base font-extrabold truncate">
                      {scannedQrPass.status === 'expired'
                        ? isAr ? 'تذكرة منتهية الصلاحية' : 'Parking Ticket Expired'
                        : isAr ? 'تذكرة موقف سارية ومدفوعة' : 'Valid & Paid Parking Pass'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissScannedQrPass}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Plate + Ref Strip */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                  <UaeLicensePlate plate={scannedQrPass.plate} size="md" />
                  <div className="text-end min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'رقم المرجع' : 'PASS REF'}
                    </div>
                    <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {scannedQrPass.referenceCode}
                    </div>
                  </div>
                </div>

                {/* Detailed Parking Info Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'المنطقة' : 'Zone'}
                    </div>
                    <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white truncate">
                      {scannedQrPass.zoneCode}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {isAr ? scannedQrPass.zoneNameAr || scannedQrPass.zoneName : scannedQrPass.zoneName}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'رقم الموقف' : 'Bay / Slot'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-[#0054A6] dark:text-sky-400">
                      {scannedQrPass.bayCode}
                    </div>
                    {scannedQrPass.areaName && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {isAr ? scannedQrPass.areaNameAr || scannedQrPass.areaName : scannedQrPass.areaName}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'سارية حتى' : 'Valid Until'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-slate-900 dark:text-white">
                      {scannedQrPass.validUntil
                        ? new Date(scannedQrPass.validUntil).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {scannedQrPass.validUntil
                        ? new Date(scannedQrPass.validUntil).toLocaleDateString(isAr ? 'ar-AE' : 'en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : ''}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'الرسوم المدفوعة' : 'Paid Amount'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                      {typeof scannedQrPass.amountAed === 'number'
                        ? `AED ${scannedQrPass.amountAed.toFixed(2)}`
                        : 'Paid'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {scannedQrPass.paymentMethod || (isAr ? 'دفع إلكتروني' : 'Digital Payment')}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${scannedQrPass.lat ?? 24.4945},${scannedQrPass.lng ?? 54.3695}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[46px] rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'الملاحة للموقف' : 'Navigate (Maps)'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={dismissScannedQrPass}
                    className="min-h-[46px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isAr ? 'إغلاق' : 'Done'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <OfflineIndicator lang={lang} />
      </div>
    );
  }

  const navTabs: Array<{
    id: DriverTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
      { id: 'home', label: isAr ? 'الرئيسية' : 'Home', icon: Icon3DNavHome },
      { id: 'book', label: isAr ? 'دفع' : 'Pay', icon: Icon3DNavPark },
      {
        id: 'activity',
        label: isAr ? 'حجوزاتي' : 'Bookings',
        icon: Icon3DNavBookings,
        badge: myUnpaidCases.length > 0 ? myUnpaidCases.length : undefined,
      },
      { id: 'vehicles', label: isAr ? 'مركباتي' : 'Vehicles', icon: Icon3DNavVehicles },
      { id: 'account', label: isAr ? 'الحساب' : 'Account', icon: Icon3DNavAccount },
    ];

  const headerTitle = (() => {
    switch (activeTab) {
      case 'home':
        return isAr ? 'تطبيق المتعاملين' : 'Customer App';
      case 'book':
        return isAr ? 'دفع رسوم الموقف' : 'Pay for Parking';
      case 'activity':
        return isAr ? 'الأنشطة والمخالفات' : 'Activities & Fines';
      case 'vehicles':
        return isAr ? 'مركباتي' : 'My Vehicles';
      case 'account':
        return isAr ? 'المحفظة والحساب' : 'Wallet & Account';
    }
  })();

  return (
    <div
      className={`relative min-h-[100dvh] bg-[#F2F6FC] dark:bg-[#070D19] text-slate-900 dark:text-slate-100 overflow-x-clip ${activeTab === 'book' ? 'pb-44 lg:pb-24' : 'pb-28 lg:pb-10'
        }`}
    >
      {/* Subtle Architectural Abstract Background Layer Behind Components */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Soft Atmospheric Mesh Washes */}
        <div className="absolute -top-32 -start-24 w-[480px] h-[480px] rounded-full bg-sky-300/28 dark:bg-sky-500/14 blur-[110px]" />
        <div className="absolute top-[28%] -end-32 w-[460px] h-[460px] rounded-full bg-[#0054A6]/15 dark:bg-[#0054A6]/22 blur-[125px]" />
        <div className="absolute bottom-[-120px] start-[14%] w-[520px] h-[340px] rounded-full bg-blue-300/24 dark:bg-indigo-800/18 blur-[120px]" />

        {/* Flowing Abstract Geometric Ribbons */}
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full opacity-[0.65] dark:opacity-[0.38]"
        >
          <defs>
            <linearGradient id="cust-bg-ribbon-a" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0054A6" stopOpacity="0.11" />
              <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0054A6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="cust-bg-ribbon-b" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.10" />
              <stop offset="55%" stopColor="#0B2239" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M-120,180 C240,60 480,320 820,210 C1120,115 1300,240 1560,150 L1560,0 L-120,0 Z"
            fill="url(#cust-bg-ribbon-a)"
          />
          <path
            d="M-100,620 C220,480 510,720 860,590 C1160,480 1320,610 1560,520 L1560,920 L-100,920 Z"
            fill="url(#cust-bg-ribbon-b)"
          />
          <path
            d="M-80,410 C320,290 610,510 1010,370 C1230,295 1380,350 1540,290"
            fill="none"
            stroke="#0054A6"
            strokeOpacity="0.08"
            strokeWidth="1.6"
          />
          <path
            d="M-80,434 C340,318 630,536 1020,398 C1240,324 1390,378 1540,318"
            fill="none"
            stroke="#0EA5E9"
            strokeOpacity="0.09"
            strokeWidth="1.2"
          />
          <circle cx="1180" cy="180" r="170" fill="none" stroke="#0054A6" strokeOpacity="0.06" strokeWidth="1.2" />
          <circle cx="1180" cy="180" r="245" fill="none" stroke="#38BDF8" strokeOpacity="0.06" strokeWidth="1" />
          <circle cx="190" cy="740" r="150" fill="none" stroke="#0054A6" strokeOpacity="0.055" strokeWidth="1.2" />
        </svg>

        {/* Fine Radial-Masked Architectural Dot Grid */}
        <div
          className="absolute inset-0 opacity-[0.34] dark:opacity-[0.16]"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(0,84,166,0.22) 1px, transparent 0)',
            backgroundSize: '26px 26px',
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 45%, #000 35%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 85% 75% at 50% 45%, #000 35%, transparent 100%)',
          }}
        />
      </div>

      {/* Fixed Glass Top App Bar with Crisp Downward Shadow & Elevated Logo Depth */}
      <header className="fixed top-0 inset-x-0 z-40 h-[68px] bg-white/95 dark:bg-[#0A1324]/92 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800/80 px-3 sm:px-5 shadow-[0_10px_28px_-8px_rgba(11,34,57,0.14),0_2px_8px_-2px_rgba(0,84,166,0.07)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55)]">
        <div className="max-w-6xl mx-auto h-full grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left: Clean Modern Menu / Back Controls */}
          <div className="flex items-center gap-1.5 justify-start min-w-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setShowLeftDrawer(true)}
              className="w-10 h-10 rounded-2xl bg-[#EEF4FB] hover:bg-[#E1ECFA] dark:bg-slate-800/90 dark:hover:bg-slate-800 text-[#0B2239] dark:text-sky-300 border border-[#0054A6]/12 dark:border-slate-700 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              title={isAr ? 'فتح القائمة والملف الشخصي' : 'Open Menu & Profile'}
              aria-label={isAr ? 'فتح القائمة والملف الشخصي' : 'Open Menu & Profile'}
            >
              <Menu className="w-5 h-5" />
            </motion.button>
            {activeTab !== 'home' && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => setActiveTab('home')}
                className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Back to Home"
              >
                <ArrowLeft className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
              </motion.button>
            )}
          </div>

          {/* Center: Larger SAAED Logo with Subtle Light-Grey Transparent Shadow & Smart Parking Slogan */}
          <div className="flex flex-col items-center justify-center min-w-0">
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-5 -inset-y-1.5 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(100,116,139,0.10)_0%,rgba(148,163,184,0.04)_52%,transparent_76%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(203,213,225,0.10)_0%,rgba(148,163,184,0.04)_52%,transparent_76%)] blur-[4px]"
              />
              <SaaedLogo className="relative z-10 h-7 sm:h-8 drop-shadow-[0_3px_7px_rgba(100,116,139,0.18)] dark:drop-shadow-[0_3px_8px_rgba(0,0,0,0.32)]" />
            </div>
            <span className="relative z-10 text-[9.5px] sm:text-[10px] font-semibold tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400 leading-none mt-1 whitespace-nowrap">
              {isAr ? 'مواقف ذكية' : 'Smart Parking'}
            </span>
          </div>

          {/* Right: Clean Compact Notification + Theme Controls */}
          <div className="flex items-center gap-1.5 justify-end shrink-0">
            <PortalNotificationsBell
              lang={lang}
              viewerRole="driver"
              driverId={data.driver.id}
              variant="driver"
              onSelectNotification={(n: ClientPortalNotification) => {
                if (n.category === 'citation' || n.category === 'appeal') {
                  setActiveTab('activity');
                  setActivitySubTab('fines');
                } else {
                  setActiveTab('activity');
                  setActivitySubTab('ongoing');
                }
              }}
            />

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setDarkMode((d) => !d)}
              className="w-9 h-9 rounded-xl bg-[#EEF4FB] dark:bg-slate-800 text-[#0B2239] dark:text-slate-200 border border-[#0054A6]/12 dark:border-slate-700 inline-flex items-center justify-center cursor-pointer"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </motion.button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-[76px] inset-x-4 sm:inset-x-auto sm:end-6 z-50 sm:max-w-sm"
          >
            <div
              className={`rounded-2xl px-4 py-3 shadow-lg text-xs font-semibold flex items-center gap-2.5 ${toast.kind === 'success'
                ? 'bg-[#0054A6] text-white'
                : 'bg-rose-600 text-white'
                }`}
            >
              {toast.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="flex-1">{toast.text}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Responsive App Container (Offset Below Fixed Header) */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 pt-[84px] sm:pt-[92px] lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 items-start">
        {/* Desktop Navigation Rail */}
        <aside className="hidden lg:flex flex-col gap-1.5 sticky top-[92px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 rounded-3xl p-3 shadow-[0_12px_30px_-14px_rgba(11,34,57,0.12)]">
          <div className="px-3 py-3 border-b border-slate-100 dark:border-slate-800 mb-1 flex items-center gap-3">
            <img
              src={DRIVER_AVATAR_URL}
              alt={data.driver.fullName}
              className="w-10 h-10 rounded-full object-cover border border-slate-200"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {isAr ? data.driver.fullNameAr : data.driver.fullName}
              </div>
              <div className="text-xs text-slate-500 font-mono truncate">{data.driver.phone}</div>
            </div>
          </div>

          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[46px] px-3 py-2 rounded-2xl text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${active
                  ? 'text-[#0054A6] dark:text-sky-300 font-extrabold'
                  : 'text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                  }`}
              >
                {active && (
                  <motion.span
                    layoutId="customer-desktop-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-2xl bg-[#EBF4FF] dark:bg-sky-500/18 ring-1 ring-[#0054A6]/20 dark:ring-sky-400/25 shadow-2xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  <Icon
                    className={`w-7 h-7 shrink-0 transition-transform ${active ? 'scale-105' : 'opacity-85'}`}
                  />
                  <span className="whitespace-nowrap">{tab.label}</span>
                </span>
                {tab.badge && (
                  <span className="relative z-10 min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-bold flex items-center justify-center bg-rose-600 text-white">
                    {tab.badge}
                  </span>
                )}
              </motion.button>
            );
          })}

          <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            {!embeddedSession && (
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-2xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
              >
                <span>{isAr ? 'بوابة المشغل' : 'Operator Portal'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={handleDriverSignOut}
              className="w-full min-h-[40px] px-3.5 py-2 rounded-2xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isAr ? 'تسجيل الخروج' : 'Log Out'}</span>
            </button>
          </div>
        </aside>

        {/* Active View Content */}
        <div className="space-y-4 min-w-0">
          {loading && !data ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              {isAr ? 'جارٍ تحميل البيانات...' : 'Syncing live parking availability...'}
            </div>
          ) : error && !data ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 p-6 space-y-3 text-center">
              <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
              <div className="text-sm font-bold">{error}</div>
              <button
                type="button"
                onClick={() => loadDriverData()}
                className="min-h-[44px] px-5 rounded-xl bg-[#0054A6] text-white text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'إعادة المحاولة' : 'Retry Sync'}
              </button>
            </div>
          ) : null}

          <AnimatePresence mode="wait">
            {/* ===================== TAB 1: HOME (MAP-FIRST PARKING SPOT) ===================== */}
            {activeTab === 'home' && (
              <motion.div
                key="tab-home"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4 relative z-10"
              >
                {/* Priority Actionable Alerts (shown only when driver action is needed — zero duplicates) */}
                {(expiringSoonSessions.length > 0 || myUnpaidCases.length > 0) && (
                  <div className="space-y-2.5">
                    {expiringSoonSessions.map((expSession) => {
                      const remMin = Math.max(
                        1,
                        Math.ceil((new Date(expSession.validUntil).getTime() - nowMs) / 60_000)
                      );
                      return (
                        <div
                          key={`exp-${expSession.plate}`}
                          className="bg-amber-50 dark:bg-amber-950/40 rounded-2xl border border-amber-300/80 dark:border-amber-800/70 px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-amber-950 dark:text-amber-100 tabular-nums">
                                {isAr
                                  ? `تنتهي تذكرة ${expSession.plate} خلال ${remMin} د`
                                  : `${expSession.plate} expires in ${remMin} min`}
                              </div>
                              <div className="text-[11px] text-amber-800/85 dark:text-amber-300/90 truncate">
                                {isAr
                                  ? 'جدّد التذكرة لتجنب مخالفة انتهاء الوقت.'
                                  : 'Extend now to avoid an overstay citation.'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleExtendSession(expSession.plate, 30)}
                            className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            {isAr ? 'تمديد +30د' : 'Extend +30m'}
                          </button>
                        </div>
                      );
                    })}

                    {myUnpaidCases.length > 0 && (
                      <div className="bg-rose-50 dark:bg-rose-950/40 rounded-2xl border border-rose-200 dark:border-rose-900/60 px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                              {isAr
                                ? `${myUnpaidCases.length} مخالفة غير مسددة`
                                : `${myUnpaidCases.length} Unpaid ${myUnpaidCases.length === 1 ? 'Citation' : 'Citations'}`}
                            </div>
                            <div className="text-[11px] text-rose-700 dark:text-rose-300 truncate">
                              {myUnpaidCases[0].plate} · {myUnpaidCases[0].violationType}
                              {earlyDiscountPct > 0
                                ? isAr
                                  ? ` · خصم ${earlyDiscountPct}%`
                                  : ` · ${earlyDiscountPct}% early discount`
                                : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setFinePlateQuery(myUnpaidCases[0].plate);
                            setActivitySubTab('fines');
                            setActiveTab('activity');
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isAr ? 'سداد الآن' : 'Pay Now'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Background Push Notifications Opt-In Banner (works even when app is minimized or closed) */}
                {pushState === 'prompt' && !pushBannerDismissed && (
                  <div className="mb-3 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0054A6]/10 via-sky-500/10 to-teal-500/10 border border-[#0054A6]/25 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-[#0054A6] text-white flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {isAr ? 'تفعيل إشعارات التذاكر الفورية' : 'Enable Background Ticket Alerts'}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          {isAr
                            ? 'تابع تذاكرك وتنبيهات الانتهاء حتى عند إغلاق التطبيق'
                            : 'Get live booking, expiry & permit alerts even when minimized or closed'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleEnablePush()}
                        className="min-h-[34px] px-3 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {pushBusy
                          ? isAr ? 'جاري التفعيل...' : 'Enabling...'
                          : isAr ? 'تفعيل الآن' : 'Enable Alerts'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPushBannerDismissed(true)}
                        className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
                        aria-label="Dismiss"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Balanced 2-Column Desktop / Natural Mobile Flow */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
                  {/* Primary Column: Active Ticket · District Filter · Map · Nearby Spots */}
                  <div className="lg:col-span-7 xl:col-span-8 space-y-4 min-w-0">
                    {/* Active & Expired Perforated QR Parking Tickets — Mobile Touch Swiper (2+ tickets) / Desktop 2-Col Grid */}
                    {displayedParkingSessions.length > 0 && (
                      <div className="space-y-1.5">
                        {displayedParkingSessions.length >= 2 && (
                          <div className="flex sm:hidden items-center justify-between px-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <span>{isAr ? `التذاكر النشطة (${displayedParkingSessions.length})` : `Open Tickets (${displayedParkingSessions.length})`}</span>
                            <span>{isAr ? 'اسحب للتنقل ←' : 'Swipe →'}</span>
                          </div>
                        )}
                        <div
                          className={
                            displayedParkingSessions.length >= 2
                              ? 'flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-3 pb-2 no-scrollbar sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 sm:items-stretch'
                              : 'grid grid-cols-1 gap-3'
                          }
                        >
                        {displayedParkingSessions.map((session) => {
                      const zone = data.zones.find((z) => z.id === session.zoneId);
                      const parkedBay = data.spaces.find(
                        (s) => s.plate && s.plate.toUpperCase() === session.plate.toUpperCase()
                      );
                      const matchedReceipt = data.receipts.find(
                        (r) =>
                          (r.kind === 'parking_booking' || r.kind === 'parking_extension') &&
                          r.plate?.toUpperCase() === session.plate.toUpperCase()
                      );
                      const ticketData: ParkingTicketData = {
                        referenceCode:
                          matchedReceipt?.referenceCode || `TCK-${session.plate.replace(/\s+/g, '')}`,
                        plate: session.plate,
                        zoneId: session.zoneId,
                        zoneName: zone?.name,
                        zoneAddress: zone?.address,
                        bayCode: parkedBay?.code,
                        validUntil: session.validUntil,
                        startsAt: matchedReceipt?.startsAt,
                        bookingMode: matchedReceipt?.bookingMode,
                        amountAed:
                          typeof session.totalPaidAed === 'number'
                            ? session.totalPaidAed
                            : matchedReceipt?.totalAed,
                      };

                      return (
                        <div
                          key={session.plate}
                          className={
                            displayedParkingSessions.length >= 2
                              ? 'w-[88%] shrink-0 snap-center sm:w-auto sm:shrink'
                              : ''
                          }
                        >
                        <ParkingTicketCard
                          ticket={ticketData}
                          zone={zone}
                          nowMs={nowMs}
                          isAr={isAr}
                          busy={busy}
                          notchBgClass="bg-[#F3F6FA] dark:bg-[#0B1120]"
                          onExtend30m={() => handleExtendSession(session.plate, 30)}
                          onExtend60m={() => handleExtendSession(session.plate, 60)}
                          onCheckout={() => handleStopSession(session.plate)}
                          onOpenQrModal={setActiveQrTicket}
                        />
                        </div>
                      );
                    })}
                      </div>
                      </div>
                    )}

                    {/* District & Favorites Switcher positioned right above the map */}
                    {parkingAreas.length > 0 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAreaId('ALL');
                            setHomeZoneSelected(false);
                          }}
                          className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            selectedAreaId === 'ALL'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                              : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#0054A6]/40'
                          }`}
                        >
                          <ParkingPrecinctIcon className="w-3.5 h-3.5" />
                          <span>{isAr ? 'كل المناطق' : 'All Areas'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAreaId('FAV');
                            setHomeZoneSelected(false);
                          }}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            selectedAreaId === 'FAV'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-rose-400/60'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${selectedAreaId === 'FAV' ? 'fill-white text-white' : totalFavoritesCount > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
                          <span>{isAr ? 'المفضلة' : 'Favorites'}</span>
                          {totalFavoritesCount > 0 && (
                            <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${selectedAreaId === 'FAV' ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300'}`}>
                              {totalFavoritesCount}
                            </span>
                          )}
                        </button>
                        {parkingAreas.map((area) => {
                          const active = selectedAreaId === area.id;
                          const areaFav = favoriteAreas.includes(area.id);
                          return (
                            <div
                              key={area.id}
                              className={`min-h-[36px] rounded-xl whitespace-nowrap shrink-0 inline-flex items-center transition-colors ${
                                active
                                  ? 'bg-[#0054A6] text-white shadow-xs'
                                  : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#0054A6]/40'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAreaId(area.id);
                                  const areaZones = (data?.zones || []).filter(
                                    (z) => (z.areaId || 'PA-01') === area.id
                                  );
                                  if (areaZones.length > 0) {
                                    setSelectedZoneId(areaZones[0].id);
                                    setSelectedBayId('AUTO');
                                    setHomeZoneSelected(true);
                                  }
                                }}
                                className="h-[36px] ps-3.5 pe-1.5 text-xs font-semibold cursor-pointer"
                              >
                                {isAr && area.nameAr ? area.nameAr : area.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleFavoriteArea(area.id)}
                                aria-label={areaFav ? 'Remove area from favorites' : 'Save area as favorite'}
                                className="h-[36px] w-8 pe-1 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 transition-transform ${
                                    areaFav
                                      ? active ? 'fill-white text-white' : 'fill-rose-500 text-rose-500'
                                      : active ? 'text-white/75 hover:text-white' : 'text-slate-300 hover:text-rose-500'
                                  }`}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Expandable & Collapsible Interactive Parking Map */}
                    <ParkingMapLocator
                      compact
                      collapsible
                      showBookingBar={homeZoneSelected}
                      onClearSelection={() => setHomeZoneSelected(false)}
                      zones={filteredZones.length > 0 ? filteredZones : data.zones}
                      allZones={data.zones}
                      parkingAreas={parkingAreas}
                      favoriteAreaIds={favoriteAreas}
                      favoriteZoneIds={favoriteZones}
                      onToggleFavoriteArea={toggleFavoriteArea}
                      onToggleFavoriteZone={toggleFavoriteZone}
                      onSelectArea={(aId) => {
                        setSelectedAreaId(aId);
                        setHomeZoneSelected(true);
                      }}
                      spaces={data.spaces}
                      selectedZoneId={selectedZoneId}
                      selectedBayId={selectedBayId}
                      activeVehicle={activeSelectedVehicle}
                      isAr={isAr}
                      onSelectRecommendation={(zId, bId) => {
                        setSelectedZoneId(zId);
                        setSelectedBayId(bId);
                        setHomeZoneSelected(true);
                      }}
                      onConfirmToBook={(zId, bId) => {
                        if (!data.vehicles || data.vehicles.length === 0) {
                          setToast({
                            kind: 'error',
                            text: isAr
                              ? 'يرجى إضافة مركبة واحدة على الأقل في ملفك أولاً'
                              : 'Please add at least one vehicle to your profile first.',
                          });
                          setActiveTab('vehicles');
                          return;
                        }
                        setSelectedZoneId(zId);
                        setSelectedBayId(bId);
                        setActiveTab('book');
                      }}
                    />

                    {/* Streamlined Nearby Parking Spots Carousel */}
                    <section className="space-y-2.5 pt-0.5">
                      <div className="flex items-center justify-between px-0.5">
                        <h2 className="text-[14px] font-bold text-slate-900 dark:text-white tracking-tight">
                          {selectedAreaId === 'FAV'
                            ? isAr ? 'المناطق والمواقف المفضلة' : 'Saved Favorites'
                            : isAr ? 'المناطق القريبة' : 'Nearby Parking'}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('book')}
                          className="text-xs font-semibold text-[#0054A6] dark:text-sky-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>{isAr ? 'عرض الكل' : 'See All'}</span>
                          <ChevronRight className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
                        </button>
                      </div>

                      {filteredZones.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 p-5 text-center space-y-2">
                          <Heart className="w-5 h-5 text-slate-300 mx-auto" />
                          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {isAr
                              ? 'اضغط على أيقونة القلب لحفظ أي منطقة مواقف في المفضلة'
                              : 'Tap the heart on any parking area or zone to save it here'}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedAreaId('ALL')}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 cursor-pointer"
                          >
                            {isAr ? 'عرض كل المناطق' : 'Browse All Areas'}
                          </button>
                        </div>
                      ) : (
                      <div className="flex gap-3 overflow-x-auto pb-1.5 snap-x snap-mandatory no-scrollbar">
                        {filteredZones.map((zone) => {
                          const zSpaces = data.spaces.filter((s) => s.zoneId === zone.id);
                          const freeCount = zSpaces.filter(
                            (s) => s.status === 'free' && s.type !== 'Restricted'
                          ).length;
                          const thumb = ZONE_THUMBNAILS[zone.id] || ZONE_THUMBNAILS.PZ_A1;
                          const distM = haversineMeters({ lat: 24.4948, lng: 54.3602 }, getZoneCoords(zone));
                          const etaMin = Math.max(2, Math.round(distM / 420));
                          const distLabel = formatDistance(distM, isAr);
                          const isFav = favoriteZones.includes(zone.id);
                          return (
                            <div
                              key={zone.id}
                              onClick={() => {
                                setSelectedZoneId(zone.id);
                                setSelectedBayId('AUTO');
                                setActiveTab('book');
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedZoneId(zone.id);
                                  setSelectedBayId('AUTO');
                                  setActiveTab('book');
                                }
                              }}
                              className="snap-start shrink-0 w-[220px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-[#0054A6]/50 p-2 text-start transition-colors cursor-pointer group"
                            >
                              <div className="relative h-26 w-full rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <img
                                  src={thumb}
                                  alt={zone.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                  referrerPolicy="no-referrer"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFavoriteZone(zone.id);
                                  }}
                                  aria-label={isAr ? 'إضافة للمفضلة' : 'Favorite zone'}
                                  className="absolute top-2 end-2 w-8 h-8 rounded-full bg-white/92 dark:bg-slate-900/90 text-slate-600 flex items-center justify-center shadow-xs cursor-pointer"
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 ${
                                      isFav ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                                    }`}
                                  />
                                </button>
                              </div>

                              <div className="px-1 pt-2.5 pb-1 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[12px] font-bold text-slate-900 dark:text-white truncate">
                                    {zone.name}
                                  </span>
                                  <span className="text-[11.5px] font-mono font-bold text-[#0054A6] dark:text-sky-400 shrink-0 tabular-nums">
                                    {zone.tariffPeakAed} AED/h
                                  </span>
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  <span className="flex items-center gap-1 truncate">
                                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span>
                                      {distLabel} · {etaMin} {isAr ? 'د' : 'min'}
                                    </span>
                                  </span>
                                  <span className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                                    <NavVehicleIcon className="w-3.5 h-3.5" />
                                    <span>
                                      {freeCount}/{zSpaces.length}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      )}
                    </section>
                  </div>

                  {/* Secondary Column: Compact Wallet Summary · Quick Actions · Services & Manage */}
                  <div className="lg:col-span-5 xl:col-span-4 space-y-4 min-w-0 lg:sticky lg:top-20">
                    {/* Compact Smart Wallet Card (replaces oversized faux card) */}
                    <section className="relative overflow-hidden rounded-[22px] bg-[#0B2239] dark:bg-[#0F1F35] text-white p-4 ring-1 ring-inset ring-white/10 shadow-[0_14px_30px_-10px_rgba(11,34,57,0.34)]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-14 -end-14 w-36 h-36 rounded-full bg-sky-400/12 blur-2xl"
                      />

                      <div className="relative space-y-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon3DWallet className="w-11 h-11 shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.22)]" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-sky-100/85">
                                {isAr ? 'رصيد محفظة بارك باي' : 'ParkPay Balance'}
                              </div>
                              <div className="text-xl font-extrabold font-mono tabular-nums tracking-tight leading-tight mt-0.5">
                                {data.driver.walletBalanceAed.toFixed(2)}{' '}
                                <span className="text-xs font-bold text-sky-200">AED</span>
                              </div>
                            </div>
                          </div>
                          <div className="text-end leading-tight shrink-0">
                            <div className="text-[10.5px] font-medium text-sky-100/80">
                              {isAr ? 'المركبة الحالية' : 'Active Plate'}
                            </div>
                            <div className="text-xs font-mono font-extrabold text-white mt-0.5">
                              {selectedPlate}
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                          <div className="text-[11px] text-sky-100/90 font-medium tabular-nums truncate">
                            {activeParkingSessions.length} {isAr ? 'نشط' : 'active'} ·{' '}
                            {myActivePermits.length} {isAr ? 'تصاريح' : 'permits'}
                            {myUnpaidCases.length > 0 && (
                              <>
                                {' '}
                                ·{' '}
                                <span className="text-rose-200 font-bold">
                                  {myUnpaidCases.length} {isAr ? 'مخالفات' : 'fines'}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              disabled={busy}
                              onClick={() => handleWalletTopUp(50)}
                              className="min-h-[36px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Wallet className="w-3.5 h-3.5 text-sky-200" />
                              <span className="tabular-nums">{isAr ? '+50' : '+50 AED'}</span>
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => setActiveTab('book')}
                              className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-sky-50 text-[#0B2239] text-[11.5px] font-extrabold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5 text-[#0054A6]" />
                              <span>{isAr ? 'احجز' : 'Quick Park'}</span>
                            </motion.button>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Live Towing Order Tracking Banner (Visible until Towing Vehicle finishes job) */}
                    <CustomerTowingOrderBanner
                      driverId={data.driver.id}
                      isAr={isAr}
                      onOpenFullTracker={() => setActiveCustomerSheet('roadside')}
                    />

                    {/* Compact Quick Actions Hub (Find My Car · Family · Roadside · Permits · Cases · Hamad AI) */}
                    <CustomerSmartDock
                      isAr={isAr}
                      savedCar={savedCarPin}
                      activePermitsCount={myActivePermits.length}
                      activeRoadside={activeRoadsideReq}
                      onOpenSheet={(sheet) => setActiveCustomerSheet(sheet)}
                      onOpenAi={() => setShowAiAgent(true)}
                    />

                    {/* Deduplicated Services & Manage Grouped List */}
                    <SmartServicesAndManageSection
                      compact
                      data={data}
                      isAr={isAr}
                      onFindAvailableParking={() => {
                        const bestZone =
                          filteredZones.find((z) =>
                            data.spaces.some(
                              (s) => s.zoneId === z.id && s.status === 'free' && s.type !== 'Restricted'
                            )
                          ) || filteredZones[0];
                        if (bestZone) {
                          setSelectedZoneId(bestZone.id);
                          setSelectedBayId('AUTO');
                        }
                        setActiveTab('book');
                      }}
                      onOpenAiAssistant={() => setShowAiAgent(true)}
                      onOpenPermitsModal={() => setShowPermitsModal(true)}
                      onRefreshState={(next) => {
                        if (next) setData(next);
                        else loadDriverData(activeDriverId);
                      }}
                      onToast={setToast}
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* ===================== TAB 2: BOOKING (CONCEPT SHEET) ===================== */}
            {activeTab === 'book' && (
              <motion.div
                key="tab-book"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.9fr] gap-4 items-start"
              >
                <div className="space-y-4">
                  {/* Top Compact Yandex Maps Zone Preview Banner */}
                  <YandexMiniZoneMap zone={selectedZone} isAr={isAr} />

                  {/* Booking Mode & Live Zone/Time Slot Summary Card */}
                  <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                          {isAr ? 'حجز موقف المركبة' : 'Booking Your Car Parking'}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {bookingMode === 'advance'
                            ? isAr
                              ? 'حجز مسبق محمي للمناطق المزدحمة'
                              : 'Protected advance bay hold before arrival'
                            : isAr
                              ? 'تفعيل فوري لتذكرة الموقف'
                              : 'Instant digital parking activation'}
                        </p>
                      </div>
                      <div className="inline-flex rounded-xl bg-[#F4F6F5] dark:bg-slate-800 p-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setBookingMode('now')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${bookingMode === 'now'
                            ? 'bg-[#0054A6] text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                            }`}
                        >
                          {isAr ? 'الآن' : 'Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBookingMode('advance')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors ${bookingMode === 'advance'
                            ? 'bg-[#0054A6] text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                            }`}
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>{isAr ? 'مسبق' : 'Advance'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Advance Booking Arrival Window Picker */}
                    {bookingMode === 'advance' && (
                      <div className="rounded-2xl bg-[#E8F2FC]/60 dark:bg-emerald-950/25 border border-[#0054A6]/30 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#004488] dark:text-emerald-300">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>{isAr ? 'موعد الوصول المتوقع' : 'Scheduled Arrival Window'}</span>
                          </span>
                          <span className="font-mono text-[11px]">
                            {new Date(nowMs + advanceDelayMin * 60_000).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[30, 60, 120, 240].map((delay) => {
                            const active = advanceDelayMin === delay;
                            return (
                              <button
                                key={delay}
                                type="button"
                                onClick={() => setAdvanceDelayMin(delay)}
                                className={`min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer transition-colors ${active
                                  ? 'bg-[#0054A6] text-white shadow-2xs'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700'
                                  }`}
                              >
                                {delay < 60
                                  ? isAr ? `بعد ${delay}د` : `In ${delay}m`
                                  : isAr ? `بعد ${delay / 60}س` : `In ${delay / 60}h`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Reference-Matched Soft Zone & Time Slot Summary Box */}
                    {(() => {
                      const startOffsetMs = bookingMode === 'advance' ? advanceDelayMin * 60_000 : 0;
                      const startDt = new Date(nowMs + startOffsetMs);
                      const endDt = new Date(nowMs + startOffsetMs + durationMinutes * 60_000);
                      const fmtTime = (d: Date) =>
                        d.toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                      return (
                        <div className="rounded-2xl bg-[#F6F8F7] dark:bg-slate-800/60 p-4 flex items-center justify-between gap-3">
                          <div className="space-y-3 min-w-0 flex-1">
                            <div>
                              <div className="text-[11px] text-slate-400 font-medium">
                                {selectedZone?.areaName ? `${selectedZone.areaName} · ` : ''}{isAr ? 'المنطقة المختارة' : 'Zone'}
                              </div>
                              <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                                {selectedZone?.code} · {selectedZone?.name}
                              </div>
                            </div>

                            <div className="flex items-end justify-between gap-2">
                              <div>
                                <div className="text-[11px] text-slate-400 font-medium">
                                  {bookingMode === 'advance'
                                    ? isAr ? 'فترة الحجز المسبق' : 'Reserved Window'
                                    : isAr ? 'الفترة الزمنية' : 'Time Slot'}
                                </div>
                                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
                                  {fmtTime(startDt)} – {fmtTime(endDt)}
                                </div>
                              </div>
                              <div className="text-sm font-bold font-mono tabular-nums text-[#0054A6]">
                                AED {bookingFare.total.toFixed(2)}
                              </div>
                            </div>
                          </div>

                          <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-[#E5EDE8] dark:bg-slate-700 shrink-0 border border-white dark:border-slate-600 shadow-2xs">
                            <img
                              src={ZONE_THUMBNAILS[selectedZone?.id || 'PZ_A1'] || ZONE_THUMBNAILS.PZ_A1}
                              alt={selectedZone?.name || 'Parking Zone'}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute bottom-1 end-1 w-6 h-6 rounded-full bg-[#0054A6] text-white flex items-center justify-center shadow-md border border-white">
                              <MapPin className="w-3 h-3" />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Smart Business Awareness Banners (Active Ticket / Permit / Night-Free) */}
                    {activePlateSession && (
                      <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/70 p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 text-xs">
                          <div className="font-bold text-sky-900 dark:text-sky-200">
                            {isAr ? `المركبة ${activePlateSession.plate} لديها حجز نشط` : `${activePlateSession.plate} already has an active session`}
                          </div>
                          <div className="text-[11px] text-sky-700 dark:text-sky-300 truncate">
                            {isAr ? 'يمكنك تمديد التذكرة الحالية مباشرة أو حجز موقف آخر.' : 'Extend your current ticket in 1 tap instead of opening a new bay.'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleExtendSession(activePlateSession.plate, 60)}
                          className="min-h-[38px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isAr ? 'تمديد +1س' : 'Extend +1h'}
                        </button>
                      </div>
                    )}

                    {(activePlatePermit || nightFreeActive) && (
                      <div className="rounded-2xl bg-[#E8F2FC]/70 dark:bg-emerald-950/30 border border-[#0054A6]/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#0B3C6D] dark:text-emerald-300">
                        <ShieldCheck className="w-4 h-4 shrink-0 text-[#0054A6]" />
                        <span>
                          {activePlatePermit
                            ? isAr
                              ? `هذه المركبة مشمولة بتصريح (${activePlatePermit.type}) ساري المفعول حتى ${new Date(activePlatePermit.validUntil).toLocaleDateString()}.`
                              : `Active ${activePlatePermit.type} covers ${currentPlateToBook} until ${new Date(activePlatePermit.validUntil).toLocaleDateString()}.`
                            : isAr
                              ? `فترة الوقوف الليلي المجاني سارية (${data.activeConfig.operations.peakEndHour}:00 – ${data.activeConfig.operations.peakStartHour}:00). الحجز يحفظ الموقف رقمياً.`
                              : `Night Free Parking window (${data.activeConfig.operations.peakEndHour}:00–${data.activeConfig.operations.peakStartHour}:00) is active — no fee required.`}
                        </span>
                      </div>
                    )}

                    {/* Smart Parking Area Search + Area & Favorites Filter */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={bookAreaQuery}
                          onChange={(e) => setBookAreaQuery(e.target.value)}
                          placeholder={
                            isAr
                              ? 'ابحث عن منطقة مواقف أو كود أو عنوان...'
                              : 'Smart search by parking area, zone, or code...'
                          }
                          className="w-full h-10 ps-9 pe-9 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                        {bookAreaQuery && (
                          <button
                            type="button"
                            onClick={() => setBookAreaQuery('')}
                            aria-label="Clear search"
                            className="absolute end-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {parkingAreas.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                          <button
                            type="button"
                            onClick={() => setSelectedAreaId('ALL')}
                            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                              selectedAreaId === 'ALL'
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                                : 'bg-[#F4F6F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {isAr ? 'كل المناطق' : 'All Areas'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedAreaId('FAV')}
                            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                              selectedAreaId === 'FAV'
                                ? 'bg-rose-600 text-white'
                                : 'bg-[#F4F6F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Heart className={`w-3 h-3 ${selectedAreaId === 'FAV' ? 'fill-white text-white' : totalFavoritesCount > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
                            <span>{isAr ? 'المفضلة' : 'Favorites'}</span>
                          </button>
                          {parkingAreas.map((area) => {
                            const active = selectedAreaId === area.id;
                            const areaFav = favoriteAreas.includes(area.id);
                            return (
                              <div
                                key={area.id}
                                className={`min-h-[34px] rounded-xl whitespace-nowrap shrink-0 inline-flex items-center ${
                                  active
                                    ? 'bg-[#0054A6] text-white'
                                    : 'bg-[#F4F6F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedAreaId(area.id)}
                                  className="h-[34px] ps-3 pe-1 text-[11px] font-semibold cursor-pointer"
                                >
                                  {isAr && area.nameAr ? area.nameAr : area.name}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleFavoriteArea(area.id)}
                                  aria-label={areaFav ? 'Remove area from favorites' : 'Save area as favorite'}
                                  className="h-[34px] w-7 pe-1 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Heart
                                    className={`w-3 h-3 ${
                                      areaFav
                                        ? active ? 'fill-white text-white' : 'fill-rose-500 text-rose-500'
                                        : active ? 'text-white/75' : 'text-slate-400 hover:text-rose-500'
                                    }`}
                                  />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {bookFilteredZones.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-center space-y-2">
                        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {selectedAreaId === 'FAV' && !bookAreaQuery.trim()
                            ? isAr ? 'لا توجد مناطق مفضلة محفوظة بعد' : 'No favorite parking areas saved yet'
                            : isAr ? 'لا توجد مناطق مواقف مطابقة للبحث' : 'No parking areas match your search'}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAreaId('ALL');
                            setBookAreaQuery('');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 cursor-pointer"
                        >
                          {isAr ? 'عرض جميع المناطق' : 'Show All Areas'}
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {bookFilteredZones.map((zone) => {
                          const active = selectedZoneId === zone.id;
                          const zFav = favoriteZones.includes(zone.id);
                          const freeCount = data.spaces.filter(
                            (s) => s.zoneId === zone.id && s.status === 'free' && s.type !== 'Restricted'
                          ).length;
                          const rate = tariffMode === 'off_peak' ? zone.tariffOffPeakAed : zone.tariffPeakAed;
                          return (
                            <div
                              key={zone.id}
                              onClick={() => {
                                setSelectedZoneId(zone.id);
                                setSelectedBayId('AUTO');
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedZoneId(zone.id);
                                  setSelectedBayId('AUTO');
                                }
                              }}
                              className={`p-3 rounded-2xl border text-start transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#0054A6] bg-[#E8F2FC]/60 dark:bg-emerald-950/30'
                                  : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-xs font-bold text-[#0054A6]">{zone.code}</span>
                                <div className="flex items-center gap-1">
                                  <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                                    {freeCount} {isAr ? 'شاغر' : 'free'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleFavoriteZone(zone.id);
                                    }}
                                    aria-label={zFav ? 'Remove favorite zone' : 'Save favorite zone'}
                                    className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Heart
                                      className={`w-3.5 h-3.5 ${
                                        zFav ? 'fill-rose-500 text-rose-500' : 'text-slate-300 hover:text-rose-500'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-1">
                                {zone.name}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                {rate} AED/hr · Max {zone.maxDurationHours}h
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Auto-Assigned Bay Banner (Customer selects Parking Area only — system auto-allocates optimal bay) */}
                    {(() => {
                      const evCnt = freeBaysInSelectedZone.filter((b) => b.type === 'EV').length;
                      const podCnt = freeBaysInSelectedZone.filter((b) => b.type === 'POD').length;
                      return (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-gradient-to-r from-emerald-50/90 via-sky-50/60 to-white dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 border border-emerald-200/70 dark:border-emerald-800/50">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon3DParkingPin className="w-7 h-7 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {isAr ? 'تخصيص الموقف تلقائياً' : 'Smart Auto-Assigned Bay'}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {isAr
                                    ? `يتم اختيار أفضل موقف شاغر تلقائياً (${freeBaysInSelectedZone.length} شاغر${evCnt > 0 ? ` · ${evCnt} EV` : ''}${podCnt > 0 ? ` · ${podCnt} POD` : ''})`
                                    : `Best available bay auto-assigned on checkout (${freeBaysInSelectedZone.length} free${evCnt > 0 ? ` · ${evCnt} EV` : ''}${podCnt > 0 ? ` · ${podCnt} POD` : ''})`}
                                </div>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-extrabold shrink-0">
                              {isAr ? 'تلقائي' : 'AUTO'}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Select UAE Vehicle */}
                  <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isAr ? 'اختر المركبة' : 'Select Vehicle'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setCustomPlateMode((m) => !m)}
                        className="text-xs font-semibold text-[#0054A6] cursor-pointer"
                      >
                        {customPlateMode
                          ? isAr ? 'المركبات المحفوظة' : 'Saved Vehicles'
                          : isAr ? 'لوحة زائر' : 'Visitor Plate'}
                      </button>
                    </div>

                    {customPlateMode ? (
                      <input
                        type="text"
                        value={customPlateInput}
                        onChange={(e) => setCustomPlateInput(e.target.value.toUpperCase())}
                        placeholder="e.g. DXB A 44812 or AD 5 12345"
                        className="w-full min-h-[46px] px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                      />
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {data.vehicles.map((veh) => {
                          const active = selectedPlate === veh.plate;
                          return (
                            <button
                              key={veh.id}
                              type="button"
                              onClick={() => setSelectedPlate(veh.plate)}
                              className={`p-3 rounded-2xl border text-start flex items-center justify-between gap-2 cursor-pointer transition-colors ${active
                                ? 'border-[#0054A6] bg-[#E8F2FC]/60 dark:bg-emerald-950/30'
                                : 'border-slate-200/80 dark:border-slate-800'
                                }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <UaeLicensePlate plate={veh.plate} size="sm" />
                                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  {veh.model}
                                </div>
                              </div>
                              {active && <CheckCircle2 className="w-4 h-4 text-[#0054A6] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Concept Time & Price Selector + Payment + Breakdown */}
                <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {isAr ? 'المدة والسعر' : 'Time & Price'}
                    </h3>
                    <div className="inline-flex rounded-xl bg-[#F4F6F5] dark:bg-slate-800 p-0.5">
                      <button
                        type="button"
                        onClick={() => setTariffMode('peak')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${tariffMode === 'peak' ? 'bg-white dark:bg-slate-900 shadow-2xs' : 'text-slate-500'
                          }`}
                      >
                        {isAr ? 'ذروة' : 'Peak'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTariffMode('off_peak')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${tariffMode === 'off_peak' ? 'bg-white dark:bg-slate-900 shadow-2xs' : 'text-slate-500'
                          }`}
                      >
                        {isAr ? 'عادي' : 'Off-Peak'}
                      </button>
                    </div>
                  </div>

                  {/* Adaptive Time & Price Cards (always fills row width cleanly) */}
                  <div className="flex items-stretch gap-1.5">
                    {[30, 60, 120, 180, 240]
                      .filter((m) => !selectedZone || m <= selectedZone.maxDurationHours * 60)
                      .map((mins) => {
                        const active = durationMinutes === mins;
                        const hrRate =
                          tariffMode === 'off_peak'
                            ? selectedZone?.tariffOffPeakAed || 3
                            : selectedZone?.tariffPeakAed || 6;
                        const estCost = Math.round(((hrRate * mins) / 60) * 100) / 100;
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setDurationMinutes(mins)}
                            className={`flex-1 min-w-0 min-h-[66px] px-1 py-2 rounded-2xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${active
                              ? 'bg-[#0054A6] text-white border-[#0054A6] shadow-sm'
                              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:border-[#0054A6]/50'
                              }`}
                          >
                            <span className="text-[11px] font-semibold whitespace-nowrap">
                              {mins < 60 ? `${mins}m` : `${mins / 60} ${isAr ? 'س' : mins === 60 ? 'Hr' : 'Hrs'}`}
                            </span>
                            <span
                              className={`text-xs font-mono font-bold tabular-nums whitespace-nowrap ${active ? 'text-white' : 'text-slate-900 dark:text-white'
                                }`}
                            >
                              {estCost} <span className="text-[9px]">AED</span>
                            </span>
                          </button>
                        );
                      })}
                  </div>

                  {/* Payment Method Selection */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {isAr ? 'وسيلة الدفع' : 'Payment Method'}
                    </div>
                    <div className="space-y-1.5">
                      {PAYMENT_METHODS.map((pm) => {
                        const active = paymentMethod === pm;
                        return (
                          <button
                            key={pm}
                            type="button"
                            onClick={() => setPaymentMethod(pm)}
                            className={`w-full min-h-[44px] px-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${active
                              ? 'border-[#0054A6] bg-[#E8F2FC]/60 dark:bg-emerald-950/30 text-[#004488] dark:text-emerald-300'
                              : 'border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <PaymentMethodIcon method={pm} className="w-9 h-6 shrink-0" />
                              <span>{pm}</span>
                            </span>
                            {pm === 'ParkPay Wallet' && (
                              <span className="font-mono text-[11px] tabular-nums">
                                {data.driver.walletBalanceAed.toFixed(2)} AED
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {(paymentMethod.toLowerCase().includes('visa') || paymentMethod.toLowerCase().includes('card')) && (
                      <div className="mt-2 rounded-2xl border border-[#0054A6]/35 bg-[#E8F2FC]/50 dark:bg-emerald-950/25 p-3 space-y-2">
                        <div className="text-[11px] font-bold text-[#004488] dark:text-emerald-300">
                          {isAr ? 'بيانات البطاقة ورمز التحقق 3D-Secure OTP' : 'Card & 3D-Secure OTP Verification'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" dir="ltr">
                          <input
                            type="text"
                            aria-label="Card Number"
                            value={cardNumberInput}
                            onChange={(e) => setCardNumberInput(e.target.value)}
                            placeholder="4111 1111 1111 1111"
                            className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                          <input
                            type="text"
                            aria-label="OTP Code"
                            maxLength={6}
                            value={cardOtpInput}
                            onChange={(e) => setCardOtpInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="OTP 123456"
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono text-xs text-center text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Summary Totals */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-500">
                      <span>
                        {isAr ? 'التعرفة' : 'Parking Tariff'} ({bookingFare.hourlyRate} AED/hr)
                      </span>
                      <span className="font-mono tabular-nums">{bookingFare.subtotal.toFixed(2)} AED</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>VAT ({data.activeConfig.operations.vatPct}%)</span>
                      <span className="font-mono tabular-nums">{bookingFare.vat.toFixed(2)} AED</span>
                    </div>
                    {bookingFare.serviceFee > 0 && (
                      <div className="flex justify-between text-slate-500">
                        <span>{isAr ? 'رسوم الخدمة' : 'Service Fee'}</span>
                        <span className="font-mono tabular-nums">{bookingFare.serviceFee.toFixed(2)} AED</span>
                      </div>
                    )}
                    {bookingFare.waived && (
                      <div className="flex justify-between text-[#0054A6] font-semibold">
                        <span>
                          {activePlatePermit
                            ? isAr ? `إعفاء (${activePlatePermit.type})` : `Covered (${activePlatePermit.type})`
                            : isAr ? 'وقوف ليلي مجاني' : 'Night-Free Waiver'}
                        </span>
                        <span className="font-mono">-100%</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span>{isAr ? 'الإجمالي' : 'Total Due'}</span>
                      <span className="font-mono tabular-nums text-[#0054A6]">
                        {bookingFare.waived
                          ? isAr ? '0.00 د.إ (مجاني)' : '0.00 AED (Free)'
                          : `${bookingFare.total.toFixed(2)} AED`}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ===================== TAB 3: BOOKINGS, HISTORY & CITATIONS ===================== */}
            {activeTab === 'activity' && (
              <motion.div
                key="tab-activity"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                {/* Concept 3-Segment Tabs: Ongoing | Completed/Receipts | Citations */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-1.5 grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => setActivitySubTab('ongoing')}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer transition-colors ${activitySubTab === 'ongoing'
                      ? 'bg-[#0054A6] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    {isAr ? `النشطة (${activeParkingSessions.length})` : `Ongoing (${activeParkingSessions.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivitySubTab('history')}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer transition-colors ${activitySubTab === 'history'
                      ? 'bg-[#0054A6] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    {isAr ? 'الإيصالات' : 'Receipts'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivitySubTab('fines')}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${activitySubTab === 'fines'
                      ? 'bg-[#0054A6] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    <span>{isAr ? 'المخالفات' : 'Citations'}</span>
                    {myUnpaidCases.length > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${activitySubTab === 'fines' ? 'bg-white text-[#0054A6]' : 'bg-rose-600 text-white'
                          }`}
                      >
                        {myUnpaidCases.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Subtab 1: Ongoing & Expired Bookings */}
                {activitySubTab === 'ongoing' && (
                  <div className="space-y-3">
                    {displayedParkingSessions.length === 0 ? (
                      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-3">
                        <NavParkIcon active className="w-8 h-8 text-[#0054A6] mx-auto" />
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {isAr ? 'لا توجد حجوزات جارية حالياً' : 'No Ongoing Parking Bookings'}
                        </div>
                        <p className="text-xs text-slate-500 max-w-xs mx-auto">
                          {isAr
                            ? 'ابدأ حجز موقف جديد من الخريطة أو احجز مسبقاً قبل وصولك.'
                            : 'Start a new parking booking from the map or reserve your bay in advance.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('book')}
                          className="min-h-[44px] px-5 rounded-2xl bg-[#0054A6] text-white text-xs font-semibold cursor-pointer"
                        >
                          {isAr ? 'ادفع لموقف جديد' : 'Pay'}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {displayedParkingSessions.length >= 2 && (
                          <div className="flex sm:hidden items-center justify-between px-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <span>{isAr ? `التذاكر النشطة (${displayedParkingSessions.length})` : `Open Tickets (${displayedParkingSessions.length})`}</span>
                            <span>{isAr ? 'اسحب للتنقل ←' : 'Swipe →'}</span>
                          </div>
                        )}
                        <div
                          className={
                            displayedParkingSessions.length >= 2
                              ? 'flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-3 pb-2 no-scrollbar sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 sm:items-stretch'
                              : 'grid grid-cols-1 gap-3'
                          }
                        >
                        {displayedParkingSessions.map((session) => {
                        const zone = data.zones.find((z) => z.id === session.zoneId);
                        const parkedBay = data.spaces.find(
                          (s) => s.plate && s.plate.toUpperCase() === session.plate.toUpperCase()
                        );
                        const matchedReceipt = data.receipts.find(
                          (r) =>
                            (r.kind === 'parking_booking' || r.kind === 'parking_extension') &&
                            r.plate?.toUpperCase() === session.plate.toUpperCase()
                        );
                        const ticketData: ParkingTicketData = {
                          referenceCode:
                            matchedReceipt?.referenceCode || `TCK-${session.plate.replace(/\s+/g, '')}`,
                          plate: session.plate,
                          zoneId: session.zoneId,
                          zoneName: zone?.name,
                          zoneAddress: zone?.address,
                          bayCode: parkedBay?.code,
                          validUntil: session.validUntil,
                          startsAt: matchedReceipt?.startsAt,
                          bookingMode: matchedReceipt?.bookingMode,
                          amountAed: matchedReceipt?.totalAed,
                        };

                        return (
                          <div
                            key={session.plate}
                            className={
                              displayedParkingSessions.length >= 2
                                ? 'w-[88%] shrink-0 snap-center sm:w-auto sm:shrink'
                                : ''
                            }
                          >
                          <ParkingTicketCard
                            ticket={ticketData}
                            zone={zone}
                            nowMs={nowMs}
                            isAr={isAr}
                            busy={busy}
                            notchBgClass="bg-[#F3F6FA] dark:bg-[#0B1120]"
                            onExtend30m={() => handleExtendSession(session.plate, 30)}
                            onExtend60m={() => handleExtendSession(session.plate, 60)}
                            onCheckout={() => handleStopSession(session.plate)}
                            onOpenQrModal={setActiveQrTicket}
                          />
                          </div>
                        );
                      })}
                      </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Subtab 2: Receipts & Booking History (Modern Search + Fines Summary + Date-Grouped History) */}
                {activitySubTab === 'history' && (
                  <ActivitiesSummaryAndHistory
                    receipts={data.receipts}
                    zones={data.zones}
                    unpaidCases={myUnpaidCases}
                    isAr={isAr}
                    onOpenFinesView={() => setActivitySubTab('fines')}
                  />
                )}

                {/* Subtab 3: Citations & Fines */}
                {activitySubTab === 'fines' && (
                  <div className="space-y-4">
                    {(data.notices || []).length > 0 && (
                      <div className="bg-sky-50/90 dark:bg-sky-950/30 rounded-3xl border border-sky-200/80 dark:border-sky-800/60 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-extrabold uppercase tracking-wide text-sky-900 dark:text-sky-200">
                            {isAr ? 'إشعارات المخالفات والاعتراضات' : 'Citation & Appeal Notices'}
                            {(data.unreadNoticeCount || 0) > 0 && (
                              <span className="ms-2 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] text-white">
                                {data.unreadNoticeCount} {isAr ? 'جديد' : 'new'}
                              </span>
                            )}
                          </div>
                          {(data.unreadNoticeCount || 0) > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch('/api/driver/notices/read', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ driverId: data.driver.id }),
                                });
                                await loadDriverData();
                              }}
                              className="text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                            >
                              {isAr ? 'تحديد كمقروء' : 'Mark all read'}
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {(data.notices || []).slice(0, 4).map((ntc) => {
                            const isTowingNotice = /(tow|towing|truck|recovery|roadside|ونش|سحب|TOW-)/i.test(
                              `${ntc.title || ''} ${ntc.body || ''}`
                            );
                            const isRenewNotice =
                              !isTowingNotice &&
                              /(expir|renew|extend|overstay|تنتهي|تجديد|تمديد)/i.test(
                                `${ntc.title || ''} ${ntc.body || ''} ${(ntc as any).kind || ''}`
                              );
                            const isClickable = isTowingNotice || isRenewNotice;
                            return (
                              <button
                                key={ntc.id}
                                type="button"
                                onClick={() => {
                                  if (isTowingNotice) {
                                    setShowMyRequestsModal(true);
                                    setMyRequestsLoading(true);
                                    fetch(`/api/towing/requests?driverId=${encodeURIComponent(activeDriverId)}`)
                                      .then((r) => (r.ok ? r.json() : null))
                                      .then((json) => {
                                        if (Array.isArray(json?.requests)) setMyRequestsTowing(json.requests);
                                      })
                                      .catch(() => {})
                                      .finally(() => setMyRequestsLoading(false));
                                  } else if (isRenewNotice) {
                                    setActiveTab('home');
                                    setToast({
                                      kind: 'success',
                                      text: isAr
                                        ? 'تم فتح مواقفك النشطة — اضغط تمديد لتجديد التذكرة.'
                                        : 'Opened your active ticket — tap Extend / Add Time to renew.',
                                    });
                                  }
                                }}
                                className={`w-full text-start rounded-2xl px-3 py-2 text-xs border transition-all ${
                                  isClickable ? 'cursor-pointer hover:border-[#0054A6] hover:shadow-xs' : 'cursor-default'
                                } ${ntc.readAt
                                  ? 'bg-white/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800'
                                  : isRenewNotice
                                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 shadow-2xs'
                                    : 'bg-white dark:bg-slate-900 border-sky-300 dark:border-sky-700 shadow-2xs'
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="font-bold text-slate-900 dark:text-white">{ntc.title}</div>
                                  {isTowingNotice && (
                                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 text-[9.5px] font-extrabold">
                                      {isAr ? 'عرض الحالة ←' : 'View Status →'}
                                    </span>
                                  )}
                                  {isRenewNotice && (
                                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[9.5px] font-extrabold">
                                      {isAr ? 'تجديد ←' : 'Renew →'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{ntc.body}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={finePlateQuery}
                          onChange={(e) => setFinePlateQuery(e.target.value)}
                          placeholder={isAr ? 'ابحث برقم اللوحة أو المخالفة...' : 'Search plate or CASE ID (e.g. AD 1 98765)'}
                          className="w-full min-h-[44px] ps-10 pe-10 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                        />
                        {finePlateQuery && (
                          <button
                            type="button"
                            onClick={() => setFinePlateQuery('')}
                            className="absolute end-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 cursor-pointer"
                            aria-label="Clear search"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFinePlateQuery('')}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${finePlateQuery === ''
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                          {isAr ? 'الكل' : 'All'}
                        </button>
                        {data.vehicles.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setFinePlateQuery(v.plate)}
                            className={`min-h-[34px] px-3 rounded-xl font-mono text-xs font-semibold cursor-pointer ${finePlateQuery.toUpperCase() === v.plate.toUpperCase()
                              ? 'bg-[#0054A6] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                          >
                            {v.plate}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {filteredFines.length === 0 ? (
                        <div className="md:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-2">
                          <CheckCircle2 className="w-8 h-8 text-[#0054A6] mx-auto" />
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {isAr ? 'لا توجد مخالفات مطابقة' : 'Clean Record'}
                          </div>
                          <p className="text-xs text-slate-500">
                            {isAr ? 'سجلك خالٍ من المخالفات لهذا البحث.' : 'No matching citations found.'}
                          </p>
                        </div>
                      ) : (
                        filteredFines.map((c) => {
                          const isPaid = c.settlementStatus && c.settlementStatus !== 'unpaid';
                          const baseFine = c.fineAed || 150;
                          const discountedFine = Math.round(baseFine * (1 - earlyDiscountPct / 100));
                          const zone = data.zones.find((z) => z.id === c.zoneId);

                          return (
                            <div
                              key={c.id}
                              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="space-y-1.5 min-w-0">
                                  <div className="text-[11px] text-slate-500 font-mono truncate">
                                    {c.id} · {zone?.code || c.zoneId} · Bay {c.spaceId}
                                    {c.rmsMeta ? ` · ${isAr ? 'دورية التفتيش' : 'Field Patrol'}` : ''}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{c.violationType}</h3>
                                    {c.violationCode && (
                                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#0054A6] dark:text-sky-300">
                                        {c.violationCode}
                                      </span>
                                    )}
                                  </div>
                                  {(c.towPolicy || c.addsParkingFees || c.requiresHolderRequest) && (
                                    <div className="text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
                                      {getShortProcedureBadge(
                                        {
                                          towPolicy: c.towPolicy,
                                          towDelayHours: c.towingDelayHours,
                                          addsParkingFees: c.addsParkingFees,
                                          requiresHolderRequest: c.requiresHolderRequest,
                                        },
                                        isAr
                                      )}
                                    </div>
                                  )}
                                  <UaeLicensePlate plate={c.plate} size="sm" />
                                </div>

                                {c.initialObservation.imageUrl &&
                                  !/(violation_evidence_|anpr_camera_feed_|robot_patrol_feed_|mobile_anpr_patrol_)/i.test(
                                    c.initialObservation.imageUrl
                                  ) && (
                                    <button
                                      type="button"
                                      onClick={() => setInspectedCase(c)}
                                      className="relative group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                                      aria-label={isAr ? 'معاينة الدليل' : 'Inspect evidence photo'}
                                    >
                                      <ResilientImage
                                        src={resolveMediaUrl(c.initialObservation.imageUrl)}
                                        alt={c.id}
                                        className="w-20 h-16 object-cover group-hover:scale-105 transition-transform"
                                      />
                                      <span className="absolute bottom-1 end-1 w-6 h-6 rounded-full bg-slate-900/80 text-white flex items-center justify-center">
                                        <EvidenceLensIcon className="w-3.5 h-3.5" />
                                      </span>
                                    </button>
                                  )}
                              </div>

                              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                                <div>
                                  <div className="text-[11px] text-slate-500">
                                    {isPaid
                                      ? isAr ? 'تم السداد' : 'Settled'
                                      : earlyDiscountPct > 0
                                        ? `${earlyDiscountPct}% early discount`
                                        : isAr ? 'المبلغ' : 'Amount'}
                                  </div>
                                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                                    {isPaid ? c.settledAmountAed ?? discountedFine : discountedFine} AED
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setInspectedCase(c)}
                                    className="min-h-[40px] px-3 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                                  >
                                    <EvidenceLensIcon className="w-3.5 h-3.5" />
                                    <span>{isAr ? 'الدليل' : 'Evidence'}</span>
                                  </button>

                                  {!isPaid && c.stage !== 'awaiting_review' && c.stage !== 'disputed' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDisputeReason('Active ParkPay / SMS parking ticket covered this period');
                                        setDisputingCase(c);
                                      }}
                                      className="min-h-[40px] px-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <MessageSquareWarning className="w-3.5 h-3.5" />
                                      <span>{isAr ? 'اعتراض' : 'Dispute'}</span>
                                    </button>
                                  )}

                                  {isPaid ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0054A6] px-2">
                                      <CheckCircle2 className="w-4 h-4" />
                                      <span>{isAr ? 'مدفوعة' : 'Paid'}</span>
                                    </span>
                                  ) : c.stage === 'disputed' ? (
                                    <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 dark:bg-amber-950/60 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                                      {isAr ? 'قيد مراجعة الاعتراض' : 'Under Appeal'}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setPayingCase(c)}
                                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      {isAr ? 'سداد الآن' : 'Pay Fine'}
                                    </button>
                                  )}
                                </div>
                              </div>
                              {!isPaid && (c.stage === 'disputed' || c.stage === 'awaiting_review') && (
                                <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 rounded-xl px-3 py-1.5 space-y-0.5">
                                  <div>
                                    {isAr
                                      ? 'الاعتراض قيد مراجعة مركز العمليات — السداد موقوف مؤقتاً'
                                      : 'Appeal Under Operations Review — Payment Paused'}
                                    {c.appealRef ? ` · ${c.appealRef}` : ''}
                                  </div>
                                  {c.disputeReason && (
                                    <div className="text-[10.5px] opacity-90">{c.disputeReason}</div>
                                  )}
                                  {c.appealAttachments && c.appealAttachments.length > 0 && (
                                    <div className="text-[10px] font-mono opacity-80">
                                      {isAr
                                        ? `${c.appealAttachments.length} مرفق`
                                        : `${c.appealAttachments.length} attachment(s) submitted`}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* ===================== TAB 4: MY VEHICLES (CONCEPT GARAGE & SPECS) ===================== */}
            {activeTab === 'vehicles' && (
              <motion.div
                key="tab-vehicles"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                {/* Dedicated Garage Header Row (Add Vehicle button cleanly separated above plate chips) */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {isAr ? 'مركباتي المسجلة' : 'Saved UAE Garage'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {data.vehicles.length} {isAr ? 'مركبات مرتبطة بحسابك' : 'registered vehicles'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddVehicle(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isAr ? 'إضافة مركبة' : 'Add Vehicle'}</span>
                  </button>
                </div>

                {/* Clean Horizontal Scrollable Plate Switcher (zero overlap) */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {data.vehicles.map((v) => {
                    const active = (focusedVehicle?.id || data.vehicles[0]?.id) === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setFocusedVehicleId(v.id)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-mono font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                          : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                      >
                        {v.plate}
                      </button>
                    );
                  })}
                </div>

                {/* Concept Featured Vehicle Showcase Card */}
                {focusedVehicle && (() => {
                  const matchedPermit = data.paymentsPermits.find(
                    (p) => p.plate.toUpperCase() === focusedVehicle.plate.toUpperCase() && p.status === 'active'
                  );
                  const livePayment = focusedVehicle.liveStatus;
                  const svgVariant =
                    focusedVehicle.category === 'EV' || focusedVehicle.model.toLowerCase().includes('tesla')
                      ? 'ev'
                      : (focusedVehicle.vehicleType || focusedVehicle.model).toLowerCase().includes('suv') ||
                        focusedVehicle.model.toLowerCase().includes('patrol') ||
                        focusedVehicle.model.toLowerCase().includes('cruiser')
                        ? 'suv'
                        : 'sedan';

                  return (
                    <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 overflow-hidden shadow-xs">
                      {/* Clean White Studio Car Showcase Stage */}
                      <div className="pt-4 px-5 flex items-center justify-between gap-2">
                        <UaeLicensePlate plate={focusedVehicle.plate} size="sm" />
                        <button
                          type="button"
                          onClick={() => handleDeleteVehicle(focusedVehicle.plate)}
                          className="min-w-[38px] min-h-[38px] rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                          aria-label={`Remove ${focusedVehicle.plate}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <StudioCarPhoto
                        variant={svgVariant}
                        alt={`${focusedVehicle.model} (${focusedVehicle.plate})`}
                        className="h-40 sm:h-52"
                      />

                      {/* Details, Primary Above-the-Fold Actions & 3-Column Spec Cards */}
                      <div className="px-5 pb-5 pt-2 space-y-3.5">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                              {focusedVehicle.model}
                            </h2>
                            <span
                              className={`text-xs font-semibold ${livePayment?.paymentStatus === 'unpaid' || livePayment?.paymentStatus === 'expired'
                                ? 'text-rose-600'
                                : livePayment?.paymentStatus === 'paid' || livePayment?.paymentStatus === 'permit'
                                  ? 'text-[#0054A6]'
                                  : 'text-slate-500'
                                }`}
                            >
                              {livePayment?.paymentStatus === 'expired'
                                ? isAr
                                  ? 'تذكرة منتهية'
                                  : 'Expired Ticket'
                                : livePayment?.paymentLabel ||
                                (matchedPermit
                                  ? `${matchedPermit.type} · ${matchedPermit.zoneId}`
                                  : isAr ? 'دفع عند الوقوف' : 'Pay-as-you-go')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {focusedVehicle.vehicleType || focusedVehicle.category}{' '}
                            {isAr
                              ? `مسجلة باسم ${focusedVehicle.ownerName || data.driver.fullNameAr} وجاهزة للتعرف التلقائي ANPR والدفع الفوري.`
                              : `registered to ${focusedVehicle.ownerName || data.driver.fullName} with automatic UAE ANPR & cashless parking enabled.`}
                          </p>
                        </div>

                        {(() => {
                          const vehNorm = focusedVehicle.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                          const activeVehSession = activeParkingSessions.find(
                            (s) => s.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === vehNorm
                          );
                          const expiredVehSession = expiredParkingSessions.find(
                            (s) => s.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === vehNorm
                          );
                          const unpaidVehFine = myUnpaidCases.find(
                            (c) => c.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase() === vehNorm
                          );
                          return (
                            <div className="space-y-2.5">
                              {/* Expired Ticket Alert Controls Right on Vehicle Card */}
                              {!activeVehSession && expiredVehSession && (
                                <div className="p-3 rounded-2xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/70 space-y-2">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-extrabold text-rose-700 dark:text-rose-300">
                                      {isAr ? 'تذكرة الوقوف منتهية الصلاحية' : 'Parking Ticket Expired'}
                                    </span>
                                    <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                                      {expiredVehSession.zoneId}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleExtendSession(focusedVehicle.plate, 60)}
                                      className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {isAr ? 'تجديد +1 ساعة' : 'Renew +1h'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleStopSession(focusedVehicle.plate)}
                                      className="min-h-[40px] px-3 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {isAr ? 'مغادرة الموقف' : 'Leave Bay'}
                                    </button>
                                  </div>
                                </div>
                              )}
                              {/* Live Active Session Controls Right on Vehicle Card */}
                              {activeVehSession && (
                                <div className="p-3 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                                      {isAr ? 'جلسة وقوف نشطة الآن' : 'Live Parking Session Active'}
                                    </span>
                                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                      {activeVehSession.zoneId}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleExtendSession(focusedVehicle.plate, 30)}
                                      className="min-h-[40px] px-3 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {isAr ? 'تمديد +30 دقيقة' : 'Extend +30m'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleStopSession(focusedVehicle.plate)}
                                      className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      {isAr ? 'إنهاء ومغادرة الموقف' : 'Leave & End Session'}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Unpaid Fine Quick Action on Vehicle Card */}
                              {unpaidVehFine && (
                                <div className="p-3 rounded-2xl bg-rose-50/90 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-rose-800 dark:text-rose-300 truncate">
                                      {isAr ? `مخالفة قائمة · ${unpaidVehFine.id}` : `Open Citation · ${unpaidVehFine.id}`}
                                    </div>
                                    <div className="text-[11px] font-mono font-bold text-rose-700 dark:text-rose-400">
                                      AED {unpaidVehFine.fineAed || 150} · {unpaidVehFine.violationType}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('activity')}
                                    className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shrink-0 cursor-pointer"
                                  >
                                    {isAr ? 'سداد الآن' : 'Pay Fine'}
                                  </button>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={Boolean(activeVehSession)}
                                  onClick={() => {
                                    setSelectedPlate(focusedVehicle.plate);
                                    setCustomPlateMode(false);
                                    setActiveTab('book');
                                  }}
                                  className={`flex-1 min-h-[46px] px-3 rounded-2xl font-semibold text-xs sm:text-sm shadow-xs transition-colors ${activeVehSession
                                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                    : 'bg-[#0054A6] hover:bg-[#004488] text-white cursor-pointer'
                                    }`}
                                >
                                  {activeVehSession
                                    ? isAr
                                      ? 'المركبة متوقفة حالياً'
                                      : 'Currently Parked'
                                    : isAr
                                      ? `حجز للمركبة ${focusedVehicle.plate}`
                                      : `Pay · ${focusedVehicle.plate}`}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVehicleMode(true);
                                    setNewEmirate(focusedVehicle.emirate);
                                    setNewCode(focusedVehicle.plateCode);
                                    setNewNumber(focusedVehicle.plateNumber);
                                    setNewModel(focusedVehicle.model);
                                    setNewVehicleType(focusedVehicle.vehicleType || 'Sedan');
                                    setNewColor(focusedVehicle.color);
                                    setNewCategory(focusedVehicle.category);
                                    setShowAddVehicle(true);
                                  }}
                                  className="min-h-[46px] px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F4F6F5] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#0054A6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                  aria-label={isAr ? 'تعديل المركبة' : 'Edit Vehicle'}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>{isAr ? 'تعديل' : 'Edit'}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={busy || focusedVehicle.isDefault}
                                  onClick={() => handleSetDefaultVehicle(focusedVehicle)}
                                  className={`min-h-[46px] px-3.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${focusedVehicle.isDefault
                                    ? 'bg-[#E8F2FC] dark:bg-emerald-950/40 border-[#0054A6]/40 text-[#004488] dark:text-emerald-300 cursor-default'
                                    : 'bg-[#F4F6F5] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0054A6] cursor-pointer'
                                    }`}
                                >
                                  <Star className={`w-3.5 h-3.5 ${focusedVehicle.isDefault ? 'fill-[#0054A6] text-[#0054A6]' : ''}`} />
                                  <span>
                                    {focusedVehicle.isDefault
                                      ? isAr ? 'الافتراضية' : 'Default'
                                      : isAr ? 'تعيين كافتراضية' : 'Set Default'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}

                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {isAr ? 'المواصفات' : 'Vehicle Specifications'}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div className="rounded-2xl bg-[#F4F6F5] dark:bg-slate-800/70 p-3 space-y-1.5">
                              <div className="w-8 h-8 rounded-full bg-[#0054A6] text-white flex items-center justify-center shadow-2xs">
                                {focusedVehicle.category === 'EV' ? (
                                  <EvBoltBadgeIcon className="w-4 h-4" />
                                ) : focusedVehicle.category === 'POD' ? (
                                  <PodAccessibleIcon className="w-4 h-4" />
                                ) : (
                                  <AnprPlateScanIcon className="w-4 h-4" />
                                )}
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400">{isAr ? 'الفئة' : 'Category'}</div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                                  {focusedVehicle.category}
                                </div>
                              </div>
                            </div>

                            <div className="rounded-2xl bg-[#F4F6F5] dark:bg-slate-800/70 p-3 space-y-1.5">
                              <div className="w-8 h-8 rounded-full bg-[#0054A6] text-white flex items-center justify-center shadow-2xs">
                                <ParkingPrecinctIcon className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400">{isAr ? 'الإمارة' : 'Emirate'}</div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                                  {focusedVehicle.emirate}
                                </div>
                              </div>
                            </div>

                            <div className="rounded-2xl bg-[#F4F6F5] dark:bg-slate-800/70 p-3 space-y-1.5">
                              <div className="w-8 h-8 rounded-full bg-[#0054A6] text-white flex items-center justify-center shadow-2xs">
                                <ColorSwatchIcon className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400">{isAr ? 'اللون' : 'Color'}</div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                                  {focusedVehicle.color}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            )}

            {/* ===================== TAB 5: ACCOUNT, WALLET & SETTINGS (CONCEPT SETTINGS) ===================== */}
            {activeTab === 'account' && (
              <motion.div
                key="tab-account"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                {/* Profile Header Card */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 text-center space-y-3">
                  <div className="w-20 h-20 rounded-full overflow-hidden mx-auto border-2 border-[#0054A6]/40 shadow-sm">
                    <img
                      src={DRIVER_AVATAR_URL}
                      alt={data.driver.fullName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {isAr ? data.driver.fullNameAr : data.driver.fullName}
                    </h2>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">{data.driver.email || data.driver.phone}</p>
                    <div className="text-[11px] font-semibold text-[#0054A6] mt-1 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{isAr ? 'موثق عبر الهوية الرقمية UAE PASS' : 'Verified via UAE PASS'}</span>
                    </div>
                  </div>
                </div>

                {/* Sleek ParkPay Digital Wallet Summary (replaces oversized faux EMV card) */}
                <div className="relative overflow-hidden rounded-[24px] bg-[#0B2239] dark:bg-[#0F1F35] text-white p-5 ring-1 ring-inset ring-white/10 shadow-[0_14px_30px_-10px_rgba(11,34,57,0.34)] space-y-4">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-16 -end-16 w-44 h-44 rounded-full bg-sky-400/12 blur-2xl"
                  />
                  <div className="relative flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon3DWallet className="w-12 h-12 shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.24)]" />
                      <div>
                        <div className="text-[11px] font-medium text-sky-100/85">
                          {isAr ? 'رصيد محفظة بارك باي' : 'ParkPay Wallet Balance'}
                        </div>
                        <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-white mt-0.5 leading-tight">
                          {data.driver.walletBalanceAed.toFixed(2)}{' '}
                          <span className="text-xs font-bold text-sky-200">AED</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[50, 100, 250].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={busy}
                          onClick={() => handleWalletTopUp(amt)}
                          className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white hover:text-[#0B2239] border border-white/25 text-white text-xs font-mono font-bold cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          +{amt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Modern My Wallet Features: Top-Up, Auto Top-Up, Monthly Spend & Linked Vehicles */}
                <WalletModernExtras
                  data={data}
                  isAr={isAr}
                  busy={busy}
                  onTopUp={(amt) => handleWalletTopUp(amt)}
                  onViewAllTransactions={() => {
                    setActivitySubTab('history');
                    setActiveTab('activity');
                  }}
                  onAddVehicle={() => {
                    setActiveTab('vehicles');
                    setShowAddVehicle(true);
                  }}
                  onRefreshState={(next) => {
                    if (next) setData(next);
                    else loadDriverData(activeDriverId);
                  }}
                  onToast={setToast}
                />

                {/* Concept "Content" Section */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  <div className="px-5 py-3 text-xs font-bold text-slate-400">
                    {isAr ? 'الحساب والدفع' : 'Account & Payment'}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCardsSheet((s) => !s)}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-start hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <CreditCard className="w-4 h-4 text-[#0054A6]" />
                      <span>{isAr ? 'بطاقات الدفع المسجلة' : 'My Payment Methods'}</span>
                    </span>
                    <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${showCardsSheet ? 'rotate-90' : ''}`} />
                  </button>

                  {showCardsSheet && (
                    <div className="px-5 py-3 bg-[#F3F6FA] dark:bg-slate-800/40 space-y-2">
                      {(
                        [
                          { pm: 'Visa •• 4821' as const, badge: 'VISA', sub: '•••• 4821', badgeBg: 'bg-slate-900' },
                          { pm: 'Apple Pay' as const, badge: 'PAY', sub: 'Apple Pay Express', badgeBg: 'bg-slate-700' },
                          {
                            pm: 'ParkPay Wallet' as const,
                            badge: 'WALLET',
                            sub: `${data.driver.walletBalanceAed.toFixed(2)} AED`,
                            badgeBg: 'bg-[#0054A6]',
                          },
                        ] as const
                      ).map((item) => {
                        const selected = paymentMethod === item.pm;
                        return (
                          <button
                            key={item.pm}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(item.pm);
                              setToast({
                                kind: 'success',
                                text: isAr
                                  ? `تم تعيين ${item.pm} كوسيلة دفع مفضلة`
                                  : `Default checkout set to ${item.pm}`,
                              });
                            }}
                            className={`w-full rounded-2xl bg-white dark:bg-slate-900 border p-3 flex items-center justify-between text-xs cursor-pointer transition-colors ${selected
                              ? 'border-[#0054A6] bg-[#E8F2FC]/40 dark:bg-emerald-950/25'
                              : 'border-slate-200/80 dark:border-slate-700'
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className={`px-2 py-0.5 rounded ${item.badgeBg} text-white font-mono text-[10px] font-bold`}>
                                {item.badge}
                              </span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">{item.sub}</span>
                            </div>
                            <span className={`font-semibold text-[11px] ${selected ? 'text-[#0054A6]' : 'text-slate-400'}`}>
                              {selected ? (isAr ? 'مفعّلة ✓' : 'Active ✓') : isAr ? 'اختر' : 'Select'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('vehicles')}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-start hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <NavVehicleIcon className="w-4 h-4 text-[#0054A6]" />
                      <span>
                        {isAr ? 'مركباتي' : 'My Vehicles'} ({data.vehicles.length})
                      </span>
                    </span>
                    <ChevronRight className={`w-4 h-4 text-slate-400 ${isAr ? 'rotate-180' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPermitsModal(true)}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-start hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <TicketCheck className="w-4 h-4 text-[#0054A6]" />
                      <span>
                        {isAr ? 'التصاريح والباقات الشهرية' : 'Permits & Monthly Passes'} ({myActivePermits.length})
                      </span>
                    </span>
                    <span className="text-[11px] font-bold text-[#0054A6]">
                      {isAr ? 'إدارة / شراء' : 'Manage'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextId = activeDriverId === 'DRV-UAE-8841' ? 'DRV-UAE-5120' : 'DRV-UAE-8841';
                      handleSwitchDriver(nextId);
                    }}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-start hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <SwitchDriverIcon className="w-4 h-4 text-[#0054A6]" />
                      <span>{isAr ? 'تبديل حساب العميل التجريبي' : 'Switch Demo Customer Profile'}</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{activeDriverId}</span>
                  </button>
                </div>

                {/* Concept "Preferences" Section with Live Toggle Switches */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  <div className="px-5 py-3 text-xs font-bold text-slate-400">
                    {isAr ? 'التفضيلات' : 'Preferences'}
                  </div>

                  <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <Bell className="w-4 h-4 text-slate-500" />
                      <span>{isAr ? 'تنبيهات انتهاء الوقت SMS' : 'SMS Expiry Notifications'}</span>
                    </span>
                    <ToggleSwitch
                      checked={data.driver.smsAlertsEnabled}
                      onChange={() => handleTogglePreference('smsAlertsEnabled', !data.driver.smsAlertsEnabled)}
                      label="SMS Expiry Notifications"
                    />
                  </div>

                  <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <Clock className="w-4 h-4 text-slate-500" />
                      <span>{isAr ? 'التجديد التلقائي للتذاكر' : 'Auto-Renew Active Tickets'}</span>
                    </span>
                    <ToggleSwitch
                      checked={data.driver.autoRenewEnabled}
                      onChange={() => handleTogglePreference('autoRenewEnabled', !data.driver.autoRenewEnabled)}
                      label="Auto-Renew Active Tickets"
                    />
                  </div>

                  <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <Moon className="w-4 h-4 text-slate-500" />
                      <span>{isAr ? 'الوضع الليلي' : 'Dark Appearance'}</span>
                    </span>
                    <ToggleSwitch
                      checked={darkMode}
                      onChange={() => setDarkMode((d) => !d)}
                      label="Dark Appearance"
                    />
                  </div>

                  <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <Smartphone className="w-4 h-4 text-slate-500" />
                      <span>{isAr ? 'تثبيت التطبيق (PWA)' : 'Install Native App'}</span>
                    </span>
                    <PWAInstallButton lang={lang} compact />
                  </div>

                  {!embeddedSession && (
                    <a
                      href="/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full px-5 py-3.5 flex items-center justify-between text-start hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                        <ExternalLink className="w-4 h-4 text-slate-500" />
                        <span>{isAr ? 'بوابة المشغل والعمليات' : 'Operator Control Portal'}</span>
                      </span>
                      <ChevronRight className={`w-4 h-4 text-slate-400 ${isAr ? 'rotate-180' : ''}`} />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleDriverSignOut}
                    className="w-full px-5 py-3.5 flex items-center justify-between text-start hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-rose-600">
                      <LogOut className="w-4 h-4" />
                      <span>{isAr ? 'تسجيل الخروج' : 'Log Out'}</span>
                    </span>
                    <ChevronRight className={`w-4 h-4 text-rose-400 ${isAr ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Compact Sticky Bottom Start Booking Bar (Always accessible on Booking tab) */}
      <AnimatePresence>
        {activeTab === 'book' && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            className="fixed bottom-[88px] lg:bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-100 dark:border-slate-800 px-4 py-2 shadow-lg"
          >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {selectedZone?.code} · {durationMinutes < 60 ? `${durationMinutes}m` : `${durationMinutes / 60}h`} ·{' '}
                  {customPlateMode ? customPlateInput || 'Visitor' : selectedPlate}
                  {bookingMode === 'advance' ? (isAr ? ' · مسبق' : ' · Advance') : ''}
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {bookingFare.total.toFixed(2)} AED
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleBookParking}
                className="min-h-[44px] px-5 sm:px-7 rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  {busy
                    ? isAr ? 'جارٍ التأكيد...' : 'Confirming...'
                    : bookingMode === 'advance'
                      ? isAr ? 'تأكيد الحجز المسبق' : 'Reserve Bay'
                      : isAr ? 'بدء الحجز' : 'Start Booking'}
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Native Floating Glass Bottom Navigation with Vibrant 3D Icons (Fixed) */}
      <nav
        aria-label="Customer App Navigation"
        className="lg:hidden fixed bottom-3 inset-x-3 z-40 h-[72px] rounded-[24px] bg-white/95 dark:bg-[#0D1628]/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/70 shadow-[0_12px_36px_rgba(11,34,57,0.16)] grid grid-cols-5 items-center px-1.5"
      >
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <motion.button
              key={tab.id}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setActiveTab(tab.id)}
              className={`relative h-[58px] rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${active
                ? 'text-[#0054A6] dark:text-sky-300'
                : 'text-slate-500 dark:text-slate-400'
                }`}
            >
              {active && (
                <motion.span
                  layoutId="customer-bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0 rounded-2xl bg-[#EBF4FF] dark:bg-sky-500/18 ring-1 ring-[#0054A6]/20 dark:ring-sky-400/25 shadow-2xs"
                />
              )}
              <motion.div
                animate={{ scale: active ? 1.1 : 0.96, y: active ? -1 : 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="relative z-10"
              >
                <Icon className={`w-7 h-7 ${active ? 'drop-shadow-[0_4px_8px_rgba(0,84,166,0.28)]' : 'opacity-80'}`} />
                {tab.badge && (
                  <span className="absolute -top-1 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white font-mono text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#0D1628]">
                    {tab.badge}
                  </span>
                )}
              </motion.div>
              <span className={`relative z-10 text-[10px] leading-none tracking-tight whitespace-nowrap ${active ? 'font-extrabold' : 'font-semibold'}`}>
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </nav>

      {/* Animated Bottom Sheet: Settle Citation Modal */}
      <AnimatePresence>
        {payingCase && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isAr ? 'سداد المخالفة' : 'Settle Parking Citation'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {payingCase.id} · {payingCase.plate} · Bay {payingCase.spaceId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayingCase(null)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-[#F3F6FA] dark:bg-slate-800/70 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isAr ? 'نوع المخالفة' : 'Violation'}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{payingCase.violationType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isAr ? 'الغرامة الأساسية' : 'Base Fine'}</span>
                  <span className="font-mono tabular-nums">{payingCase.fineAed || 150} AED</span>
                </div>
                {earlyDiscountPct > 0 && (
                  <div className="flex justify-between text-[#0054A6] font-semibold">
                    <span>{isAr ? 'خصم السداد المبكر' : `Early Settlement (-${earlyDiscountPct}%)`}</span>
                    <span className="font-mono tabular-nums">
                      -{Math.round(((payingCase.fineAed || 150) * earlyDiscountPct) / 100)} AED
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-slate-200 dark:border-slate-700">
                  <span>{isAr ? 'المبلغ المستحق' : 'Amount Due'}</span>
                  <span className="font-mono tabular-nums text-rose-600">
                    {Math.round((payingCase.fineAed || 150) * (1 - earlyDiscountPct / 100))} AED
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                {PAYMENT_METHODS.slice(0, 4).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setFinePaymentMethod(pm)}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${finePaymentMethod === pm
                      ? 'border-[#0054A6] bg-[#E8F2FC]/60 dark:bg-emerald-950/30 text-[#004488]'
                      : 'border-slate-200 dark:border-slate-800'
                      }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <PaymentMethodIcon method={pm} className="w-9 h-6 shrink-0" />
                      <span>{pm}</span>
                    </span>
                    {pm === 'ParkPay Wallet' && (
                      <span className="font-mono text-[11px]">{data.driver.walletBalanceAed.toFixed(2)} AED</span>
                    )}
                  </button>
                ))}
              </div>

              {(finePaymentMethod.toLowerCase().includes('visa') || finePaymentMethod.toLowerCase().includes('card')) && (
                <div className="rounded-2xl border border-[#0054A6]/35 bg-[#E8F2FC]/50 dark:bg-emerald-950/25 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-[#004488] dark:text-emerald-300">
                    {isAr ? 'بيانات البطاقة ورمز التحقق OTP' : 'Card & OTP Verification'}
                  </div>
                  <div className="grid grid-cols-3 gap-2" dir="ltr">
                    <input
                      type="text"
                      aria-label="Fine Payment Card Number"
                      value={cardNumberInput}
                      onChange={(e) => setCardNumberInput(e.target.value)}
                      placeholder="4111 1111 1111 1111"
                      className="col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                    <input
                      type="text"
                      aria-label="Fine Payment OTP Code"
                      maxLength={6}
                      value={cardOtpInput}
                      onChange={(e) => setCardOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono text-xs text-center text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmPayFine}
                className="w-full min-h-[48px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? isAr ? 'جارٍ السداد...' : 'Processing...'
                  : isAr
                    ? 'تأكيد وسداد المخالفة'
                    : `Confirm & Pay AED ${Math.round((payingCase.fineAed || 150) * (1 - earlyDiscountPct / 100))}`}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated Bottom Sheet: Add UAE Vehicle Modal */}
      <AnimatePresence>
        {showAddVehicle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.form
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              onSubmit={handleSaveVehicle}
              className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingVehicleMode
                    ? isAr ? 'تحديث بيانات المركبة' : 'Edit UAE Vehicle Specs'
                    : isAr ? 'إضافة مركبة إماراتية' : 'Add UAE Vehicle'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingVehicleMode(false);
                    setShowAddVehicle(false);
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Snap or Upload Plate Photo to Auto-Fill UAE Structure */}
              <PlatePhotoScanner
                lang={lang}
                variant="customer"
                compact
                sourceId="CUSTOMER-GARAGE-SCAN"
                onScanComplete={handleApplyScannedVehicle}
              />

              {newNumber.trim() && (
                <div className="flex items-center justify-center py-2 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                  <UaeLicensePlate
                    plate={`${newEmirate === 'Abu Dhabi'
                      ? 'AD'
                      : newEmirate === 'Dubai'
                        ? 'DXB'
                        : newEmirate === 'Sharjah'
                          ? 'SHJ'
                          : newEmirate === 'Ajman'
                            ? 'AJM'
                            : newEmirate === 'Ras Al Khaimah'
                              ? 'RAK'
                              : newEmirate === 'Fujairah'
                                ? 'FU'
                                : 'UAQ'
                      } ${newCode.trim() || '1'} ${newNumber.trim()}`}
                    size="sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'الإمارة' : 'Emirate'}
                  </label>
                  <select
                    value={newEmirate}
                    onChange={(e) => setNewEmirate(e.target.value as DriverVehicle['emirate'])}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs font-semibold"
                  >
                    {EMIRATES.map((em) => (
                      <option key={em} value={em}>
                        {em}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'الفئة' : 'Category'}
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as DriverVehicle['category'])}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="Standard">Standard</option>
                    <option value="EV">EV</option>
                    <option value="POD">POD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-[100px_1fr] gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'الرمز' : 'Code'}
                  </label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="5 / A"
                    maxLength={3}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'رقم اللوحة' : 'Plate Number'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newNumber}
                    onChange={(e) => setNewNumber(e.target.value)}
                    placeholder="77410"
                    maxLength={7}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'الموديل' : 'Model'}
                  </label>
                  <input
                    type="text"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    placeholder="Nissan Patrol"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'النوع' : 'Type'}
                  </label>
                  <select
                    value={newVehicleType}
                    onChange={(e) => setNewVehicleType(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="Sedan">Sedan</option>
                    <option value="Executive Sedan">Executive Sedan</option>
                    <option value="Luxury SUV">Luxury SUV</option>
                    <option value="Full-Size SUV">Full-Size SUV</option>
                    <option value="EV Crossover">EV Crossover</option>
                    <option value="Commercial Van">Commercial Van</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {isAr ? 'اللون' : 'Color'}
                  </label>
                  <input
                    type="text"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    placeholder="Pearl White"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {busy ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : isAr ? 'حفظ المركبة' : 'Save Vehicle'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Left-Sliding Profile & Settings Drawer (Opened via Header "P" Sign) */}
      <AnimatePresence>
        {showLeftDrawer && (
          <div className="fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setShowLeftDrawer(false)}
            />
            <motion.div
              initial={{ x: isAr ? 320 : -320, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: isAr ? 320 : -320, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative w-80 max-w-[85vw] h-full bg-white dark:bg-slate-900 shadow-2xl border-e border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between z-10 overflow-y-auto"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={DRIVER_AVATAR_URL}
                      alt={data.driver.fullName}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {isAr ? data.driver.fullNameAr : data.driver.fullName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono truncate">{data.driver.phone}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLeftDrawer(false)}
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 1-Tap Language & Theme Controls inside Left Slide Menu */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
                    className="min-h-[40px] px-3 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#0054A6]" />
                    <span>{isAr ? 'English' : 'العربية'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDarkMode((d) => !d)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5" />}
                    <span>{darkMode ? (isAr ? 'نهاري' : 'Light') : (isAr ? 'ليلي' : 'Dark')}</span>
                  </button>
                </div>

                {/* Drawer Navigation with 3D Icons */}
                <div className="space-y-1">
                  {navTabs.map((t) => {
                    const Icon = t.icon;
                    const active = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setShowLeftDrawer(false);
                          setActiveTab(t.id);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold text-start flex items-center justify-between cursor-pointer transition-colors ${active
                          ? 'bg-[#EBF4FF] dark:bg-sky-500/18 text-[#0054A6] dark:text-sky-300 ring-1 ring-[#0054A6]/18'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-6.5 h-6.5 shrink-0" />
                          <span>{t.label}</span>
                        </span>
                        {t.badge && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                            {t.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* My Requests (Towing, Roadside & Permits) inside Left Slide Menu */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLeftDrawer(false);
                      setShowPinNearbyModal(true);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#BE123C] to-[#E11D48] hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-all shadow-xs"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-rose-100" />
                      <span>{isAr ? 'حدد نقطة وابحث عن مواقف' : 'Drop Pin & Find Parking'}</span>
                    </span>
                    <ChevronRight className={`w-4 h-4 text-rose-100 ${isAr ? 'rotate-180' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowLeftDrawer(false);
                      setParityHubTab('autopay');
                      setShowParityHub(true);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#065F46] to-[#0D9488] hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-all shadow-xs"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Zap className="w-4 h-4 text-emerald-200" />
                      <span>{isAr ? 'الدفع التلقائي والخدمات الذكية' : 'AutoPay, Invoices & Schedule'}</span>
                    </span>
                    <ChevronRight className={`w-4 h-4 text-emerald-200 ${isAr ? 'rotate-180' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowLeftDrawer(false);
                      setShowMyRequestsModal(true);
                      setMyRequestsLoading(true);
                      fetch(`/api/towing/requests?driverId=${encodeURIComponent(activeDriverId)}`)
                        .then((r) => (r.ok ? r.json() : null))
                        .then((json) => {
                          if (Array.isArray(json?.requests)) setMyRequestsTowing(json.requests);
                        })
                        .catch(() => {})
                        .finally(() => setMyRequestsLoading(false));
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#0F2942] to-[#0054A6] hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-all shadow-xs"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ClipboardList className="w-4 h-4 text-sky-200" />
                      <span>{isAr ? 'طلباتي وتتبع السحب' : 'My Requests & Towing'}</span>
                    </span>
                    <ChevronRight className={`w-4 h-4 text-sky-200 ${isAr ? 'rotate-180' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowLeftDrawer(false);
                      setWalkthroughStep(0);
                      setSignedIn(false);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#E8F2FC] hover:bg-[#D7E8FA] dark:bg-sky-950/40 text-[#0054A6] dark:text-sky-300 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <PlayCircle className="w-4 h-4" />
                    <span>{isAr ? 'عرض جولة ساعد الترحيبية' : 'Watch SAAED Intro Walkthrough'}</span>
                  </button>
                </div>

                {/* Registered Payment Cards Summary */}
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-bold text-slate-500">
                    {isAr ? 'البطاقات والمحفظة' : 'Cards & Wallet'}
                  </div>
                  <div className="rounded-2xl bg-[#F3F6FA] dark:bg-slate-800/60 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between font-bold font-mono">
                      <span>{paymentMethod}</span>
                      <span className="text-[10px] text-[#0054A6]">{isAr ? 'المفعلة' : 'Active'}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{isAr ? 'الرصيد' : 'Wallet'}</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {data.driver.walletBalanceAed.toFixed(2)} AED
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={handleDriverSignOut}
                  className="w-full min-h-[46px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isAr ? 'تسجيل الخروج' : 'Log Out'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Citation Evidence Inspection Modal */}
      <AnimatePresence>
        {inspectedCase && (() => {
          const isPaid = inspectedCase.settlementStatus && inspectedCase.settlementStatus !== 'unpaid';
          const baseFine = inspectedCase.fineAed || 150;
          const discountedFine = Math.round(baseFine * (1 - earlyDiscountPct / 100));
          const zone = data.zones.find((z) => z.id === inspectedCase.zoneId);

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInspectedCase(null)}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
            >
              <motion.div
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 60, opacity: 0 }}
                transition={{ type: 'spring', damping: 28, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {inspectedCase.id} · {zone?.code || inspectedCase.zoneId} · Bay {inspectedCase.spaceId}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {inspectedCase.violationType}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCase(null)}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                    aria-label="Close evidence"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                  {inspectedCase.initialObservation.imageUrl &&
                    !/(violation_evidence_|anpr_camera_feed_|robot_patrol_feed_|mobile_anpr_patrol_)/i.test(
                      inspectedCase.initialObservation.imageUrl
                    ) ? (
                    <ResilientImage
                      src={resolveMediaUrl(inspectedCase.initialObservation.imageUrl)}
                      alt={inspectedCase.id}
                      className="w-full h-52 object-cover"
                    />
                  ) : (
                    <div className="w-full h-40 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? 'لا توجد صورة مرفقة' : 'No capture photo attached'}
                    </div>
                  )}
                  <div className="absolute bottom-2 inset-x-2 px-3 py-1.5 rounded-xl bg-slate-900/85 backdrop-blur-xs text-white text-[11px] font-mono flex items-center justify-between gap-2">
                    <span className="truncate">
                      {inspectedCase.initialObservation.sourceType} · {inspectedCase.initialObservation.sourceId}
                    </span>
                    <span className="shrink-0">{inspectedCase.initialObservation.confidence}% ANPR</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <UaeLicensePlate plate={inspectedCase.plate} size="sm" />
                  <div className="text-end text-xs">
                    <div className="text-[10px] text-slate-400">{isAr ? 'وقت الرصد' : 'Captured At'}</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {new Date(inspectedCase.initialObservation.timestamp).toLocaleString(isAr ? 'ar-AE' : 'en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F3F6FA] dark:bg-slate-800/70 p-3.5 space-y-2 text-xs">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {isAr ? 'ملخص التحقق التلقائي' : 'Automated Enforcement Audit'}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {inspectedCase.paymentCheckSummary}
                  </p>
                  {inspectedCase.repeatObservation && (
                    <div className="text-[11px] font-mono text-amber-700 dark:text-amber-300 pt-1">
                      Re-verified via {inspectedCase.repeatObservation.sourceType} ({inspectedCase.repeatObservation.sourceId})
                    </div>
                  )}
                  {(inspectedCase.rmsMeta || inspectedCase.initialObservation.facesMasked || inspectedCase.initialObservation.sha256) && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {isAr ? 'التحقق الميداني' : 'Field Patrol Verification'}
                        </span>
                        {inspectedCase.rmsMeta?.integrationClientId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{inspectedCase.rmsMeta.integrationClientId}</span>
                          </>
                        )}
                        {inspectedCase.initialObservation.facesMasked && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#004488] dark:text-emerald-400 font-semibold">
                              {isAr ? 'إخفاء الوجوه مفعل' : 'Faces Masked'}
                            </span>
                          </>
                        )}
                      </div>
                      {inspectedCase.initialObservation.sha256 && (
                        <div className="font-mono text-[10px] truncate">
                          SHA-256: {inspectedCase.initialObservation.sha256.slice(0, 24)}…
                        </div>
                      )}
                      {inspectedCase.rmsMeta?.departedAt && (
                        <div className="text-[11px] text-[#004488] dark:text-emerald-400 font-medium">
                          {isAr ? 'تم رصد مغادرة المركبة:' : 'Departure confirmed:'}{' '}
                          <span className="font-mono tabular-nums">
                            {new Date(inspectedCase.rmsMeta.departedAt).toLocaleTimeString(isAr ? 'ar-AE' : 'en-GB', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!isPaid ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = inspectedCase;
                      setInspectedCase(null);
                      setPayingCase(target);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm cursor-pointer"
                  >
                    {isAr
                      ? `سداد المخالفة · ${discountedFine} د.إ`
                      : `Proceed to Pay · AED ${discountedFine}`}
                  </button>
                ) : (
                  <div className="rounded-2xl bg-[#E8F2FC] dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-[#004488] dark:text-emerald-300 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isAr ? 'تم سداد هذه المخالفة بالكامل' : 'Citation Fully Settled'}</span>
                  </div>
                )}
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Full-Screen Enlarged Perforated Ticket QR Modal */}
      <AnimatePresence>
        {activeQrTicket && (
          <TicketQrModal
            ticket={activeQrTicket}
            zone={data.zones.find((z) => z.id === activeQrTicket.zoneId)}
            isAr={isAr}
            onClose={() => setActiveQrTicket(null)}
          />
        )}
      </AnimatePresence>

      {/* Citation Dispute / Appeal Bottom Sheet */}
      <AnimatePresence>
        {disputingCase && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDisputingCase(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isAr ? 'تقديم اعتراض على المخالفة' : 'Dispute Citation Appeal'}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {disputingCase.id} · {disputingCase.plate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDisputingCase(null)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Active ParkPay / SMS parking ticket covered this period',
                  'Valid Resident / POD / EV permit registered on plate',
                  'ANPR plate recognition mismatch with photo',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDisputeReason(preset)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-start cursor-pointer border ${disputeReason === preset
                      ? 'bg-[#E8F2FC] border-[#0054A6] text-[#004488] dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-[#F3F6FA] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
              />

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {isAr ? 'مرفقات داعمة (اختياري — حتى 3 ملفات)' : 'Supporting Attachments (optional, up to 3 files)'}
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  onChange={async (e) => {
                    const next = await readFilesAsAttachments(e.target.files, disputeAttachments);
                    setDisputeAttachments(next);
                    e.target.value = '';
                  }}
                  className="block w-full text-[11px] text-slate-600 dark:text-slate-300 file:mr-2 file:rounded-xl file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[#0054A6] cursor-pointer"
                />
                {disputeAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {disputeAttachments.map((att, idx) => (
                      <span
                        key={`${att.name}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <span className="truncate max-w-[140px]">{att.name}</span>
                        <button
                          type="button"
                          onClick={() => setDisputeAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label={`Remove ${att.name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitDispute}
                className="w-full min-h-[46px] rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? isAr ? 'جارٍ الإرسال...' : 'Submitting Appeal...'
                  : isAr ? 'إرسال الاعتراض للمراجعة' : 'Submit Appeal to Operations'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Permits & Monthly Passes Modal */}
      <AnimatePresence>
        {showPermitsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowPermitsModal(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.form
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onSubmit={handlePurchasePermit}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {isAr ? 'التصاريح والباقات الشهرية' : 'Permits & Monthly Passes'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPermitsModal(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {myActivePermits.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-500">{isAr ? 'التصاريح النشطة' : 'Active Permits'}</div>
                  {myActivePermits.map((perm, idx) => (
                    <div
                      key={`${perm.plate}-${perm.type}-${idx}`}
                      className="rounded-2xl bg-[#E8F2FC]/70 dark:bg-emerald-950/35 border border-[#0054A6]/30 p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white">{perm.type}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {perm.plate} · {perm.zoneId === 'ALL' ? 'All Zones' : perm.zoneId}
                        </div>
                        <div className="font-mono text-[10px] font-bold text-[#004488] mt-0.5">
                          {isAr ? 'ساري حتى' : 'Until'} {new Date(perm.validUntil).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                          {isAr ? 'تجديد تلقائي' : 'Auto-Renew'}
                        </span>
                        <ToggleSwitch
                          checked={Boolean(perm.autoRenew)}
                          onChange={() =>
                            handleTogglePermitAutoRenew(perm.plate, perm.type, !perm.autoRenew)
                          }
                          label={`Auto-renew ${perm.plate}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {myPermitRequests.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-500">
                    {isAr ? 'طلبات التصاريح قيد المتابعة' : 'Permit Requests & Reviews'}
                  </div>
                  {myPermitRequests.map((perm, idx) => {
                    const pid = perm.id || perm.referenceId || `${perm.plate}-${perm.type}-${idx}`;
                    const statusText =
                      perm.status === 'pending_review'
                        ? isAr ? 'قيد المراجعة' : 'Pending Review'
                        : perm.status === 'returned'
                          ? isAr ? 'معاد للاستكمال' : 'Returned'
                          : isAr ? 'مرفوض' : 'Rejected';
                    const statusCls =
                      perm.status === 'pending_review'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                        : perm.status === 'returned'
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300';
                    return (
                      <div
                        key={pid}
                        className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white">{perm.type}</div>
                            <div className="font-mono text-[10.5px] text-slate-500">
                              {perm.referenceId || perm.plate} · {perm.plate} · {perm.zoneId === 'ALL' ? 'All Zones' : perm.zoneId}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${statusCls}`}>
                            {statusText}
                          </span>
                        </div>
                        {perm.reviewNotes && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {perm.reviewNotes}
                          </div>
                        )}
                        {perm.status === 'returned' && (
                          <button
                            type="button"
                            onClick={() =>
                              setResubmitDraft({
                                permitId: perm.id || perm.referenceId || '',
                                referenceId: perm.referenceId,
                                note: '',
                                attachments: [],
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            {isAr ? 'استكمال وإعادة إرسال' : 'Complete & Resubmit'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {resubmitDraft && (
                <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 p-3 space-y-2">
                  <div className="text-xs font-bold text-sky-900 dark:text-sky-200">
                    {isAr
                      ? `إعادة إرسال الطلب ${resubmitDraft.referenceId || resubmitDraft.permitId}`
                      : `Resubmit Permit ${resubmitDraft.referenceId || resubmitDraft.permitId}`}
                  </div>
                  <input
                    type="text"
                    value={resubmitDraft.note}
                    onChange={(e) => setResubmitDraft({ ...resubmitDraft, note: e.target.value })}
                    placeholder={isAr ? 'ملاحظات إضافية...' : 'Add note for reviewer...'}
                    className="w-full px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    multiple
                    onChange={async (e) => {
                      const next = await readFilesAsAttachments(e.target.files, resubmitDraft.attachments);
                      setResubmitDraft((prev) => (prev ? { ...prev, attachments: next } : null));
                      e.target.value = '';
                    }}
                    className="block w-full text-[11px] text-slate-600 dark:text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-white dark:file:bg-slate-800 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#0054A6] cursor-pointer"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setResubmitDraft(null)}
                      className="px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResubmitPermit}
                      className="px-3 py-1.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isAr ? 'إعادة الإرسال' : 'Resubmit for Review'}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-500">
                  {isAr ? 'تقديم طلب تصريح جديد' : 'Request New Permit (Requires Approval)'}
                </div>
                {(() => {
                  const residentPermitPlates = new Set(
                    data.paymentsPermits
                      .filter(
                        (p) =>
                          p.type === 'Resident Permit' &&
                          ['active', 'pending_review', 'returned'].includes(p.status) &&
                          (p.driverId === activeDriverId ||
                            data.vehicles.some((v) => v.plate.toUpperCase() === p.plate.toUpperCase()))
                      )
                      .map((p) => p.plate.toUpperCase())
                  );
                  const residentCount = residentPermitPlates.size;
                  const residentLimitReached =
                    residentCount >= 2 && !residentPermitPlates.has(selectedPlate.toUpperCase());
                  const residentNextPrice = residentCount === 0 ? 800 : 1200;

                  const villaResidentPlates = new Set(
                    data.paymentsPermits
                      .filter(
                        (p) =>
                          (p.type === 'Villa Parking' || p.type === 'Resident Permit') &&
                          ['active', 'pending_review', 'returned'].includes(p.status) &&
                          (p.driverId === activeDriverId ||
                            data.vehicles.some((v) => v.plate.toUpperCase() === p.plate.toUpperCase()))
                      )
                      .map((p) => p.plate.toUpperCase())
                  );
                  const villaResidentCount = villaResidentPlates.size;
                  const villaResidentLimitReached =
                    villaResidencyInput === 'resident' &&
                    villaResidentCount >= 2 &&
                    !villaResidentPlates.has(selectedPlate.toUpperCase());
                  const villaResidentNextPrice = villaResidentCount === 0 ? 800 : 1200;

                  const permitOptions = [
                    {
                      t: 'Resident Permit' as const,
                      ar: 'تصريح مقيم',
                      priceLabel: residentLimitReached
                        ? isAr ? 'الحد الأقصى (سيارتان)' : 'Max 2 cars reached'
                        : residentCount === 0
                          ? isAr ? '800 د.إ (السيارة الأولى)' : '800 AED (1st Car)'
                          : isAr ? '1,200 د.إ (السيارة الثانية)' : '1,200 AED (2nd Car)',
                      subLabel: isAr ? 'السيارة 1: 800 · السيارة 2: 1,200 (حد أقصى 2)' : '1st: 800 · 2nd: 1,200 AED (Max 2)',
                      disabled: residentLimitReached,
                    },
                    {
                      t: 'All Zones Permit' as const,
                      ar: 'تصريح جميع المناطق',
                      priceLabel: isAr ? 'مجاني (يتطلب اعتماد)' : 'Free · Requires Approval',
                      subLabel: isAr ? 'يشمل جميع مناطق المواقف · يتطلب موافقة الإدارة' : 'Covers all parking zones · Admin approval required',
                      disabled: false,
                    },
                    {
                      t: 'Villa Parking' as const,
                      ar: 'موقف فيلا',
                      priceLabel:
                        villaResidencyInput === 'citizen'
                          ? isAr ? 'مجاني للمواطنين' : 'Free (UAE Citizen)'
                          : villaResidentLimitReached
                            ? isAr ? 'الحد الأقصى (سيارتان)' : 'Max 2 cars reached'
                            : villaResidentCount === 0
                              ? isAr ? '800 د.إ (السيارة 1)' : '800 AED (1st Car)'
                              : isAr ? '1,200 د.إ (السيارة 2)' : '1,200 AED (2nd Car)',
                      subLabel: isAr
                        ? 'مواطن: مجاني · مقيم: عقد إيجار (800 / 1,200)'
                        : 'Citizen: Free · Resident: Rent Contract (800/1200)',
                      disabled: false,
                    },
                    {
                      t: 'EV Pass' as const,
                      ar: 'تصريح مركبة كهربائية',
                      priceLabel: isAr ? '150 د.إ / 30 يوم' : '150 AED / 30d',
                      subLabel: isAr ? 'مواقف الشحن الكهربائي' : 'EV charging bays',
                      disabled: false,
                    },
                    {
                      t: 'POD Permit' as const,
                      ar: 'تصريح أصحاب الهمم',
                      priceLabel: isAr ? 'مجاني (معتمد)' : 'Free (Verified)',
                      subLabel: isAr ? 'مواقف أصحاب الهمم' : 'People of Determination',
                      disabled: false,
                    },
                  ];

                  return (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        {permitOptions.map((item) => (
                          <button
                            key={item.t}
                            type="button"
                            disabled={item.disabled}
                            onClick={() => {
                              setPermitTypeInput(item.t);
                              if (item.t === 'All Zones Permit') setPermitZoneInput('ALL');
                            }}
                            className={`p-2.5 rounded-2xl border text-start transition-colors ${
                              item.disabled
                                ? 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/40 opacity-60 cursor-not-allowed'
                                : permitTypeInput === item.t
                                  ? 'border-[#0054A6] bg-[#E8F2FC]/60 dark:bg-emerald-950/35 cursor-pointer'
                                  : 'border-slate-200 dark:border-slate-700 cursor-pointer'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {isAr ? item.ar : item.t}
                            </div>
                            <div
                              className={`text-[11px] font-mono font-bold mt-0.5 ${
                                item.disabled ? 'text-rose-600 dark:text-rose-400' : 'text-[#0054A6]'
                              }`}
                            >
                              {item.priceLabel}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                              {item.subLabel}
                            </div>
                          </button>
                        ))}
                      </div>
                      {permitTypeInput === 'Resident Permit' && (
                        <div
                          className={`px-3 py-2 rounded-xl border text-[11px] font-semibold ${
                            residentLimitReached
                              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                              : 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200'
                          }`}
                        >
                          {residentLimitReached
                            ? isAr
                              ? `لقد وصلت للحد الأقصى لتصاريح المقيمين (سيارتان). لا يمكن إضافة سيارة ثالثة.`
                              : `You have reached the maximum of 2 Resident Permit vehicles (${residentCount}/2).`
                            : isAr
                              ? `تصريح مقيم (${residentCount}/2 مستخدم): تكلفة هذه المركبة ${residentNextPrice.toLocaleString()} د.إ سنوياً.`
                              : `Resident Permit (${residentCount}/2 used): AED ${residentNextPrice.toLocaleString()} / year for this vehicle.`}
                        </div>
                      )}
                      {permitTypeInput === 'Villa Parking' && (
                        <div className="space-y-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            {isAr ? 'صفة مقدم الطلب (موقف فيلا)' : 'Villa Parking Applicant Status'}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setVillaResidencyInput('citizen')}
                              className={`min-h-[38px] px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                                villaResidencyInput === 'citizen'
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {isAr ? 'مواطن إماراتي (مجاني)' : 'UAE Citizen (Free)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setVillaResidencyInput('resident')}
                              className={`min-h-[38px] px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                                villaResidencyInput === 'resident'
                                  ? 'border-[#0054A6] bg-[#0054A6] text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {isAr ? 'مقيم (عقد إيجار)' : 'Resident (Rent Contract)'}
                            </button>
                          </div>
                          <div
                            className={`px-3 py-2 rounded-xl border text-[11px] font-semibold ${
                              villaResidencyInput === 'citizen'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                                : villaResidentLimitReached
                                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {villaResidencyInput === 'citizen'
                              ? isAr
                                ? 'موقف الفيلا مجاني بالكامل للمواطنين (0 د.إ).'
                                : 'Villa Parking is completely FREE (AED 0) for UAE Citizens.'
                              : villaResidentLimitReached
                                ? isAr
                                  ? 'لقد وصلت للحد الأقصى للمقيمين (سيارتان). لا يمكن إضافة سيارة ثالثة.'
                                  : `Maximum 2 vehicles reached for Resident Villa Parking (${villaResidentCount}/2).`
                                : isAr
                                  ? `للمقيمين: يرجى إرفاق عقد الإيجار الموثّق أدناه (إلزامي). التكلفة: ${villaResidentNextPrice.toLocaleString()} د.إ سنوياً (الأولى 800 · الثانية 1,200 · حد أقصى سيارتان).`
                                  : `Resident Villa Parking: Rent Contract proof attachment is required below. Fee: AED ${villaResidentNextPrice.toLocaleString()}/yr (1st car: 800 · 2nd car: 1,200 · Max 2 cars).`}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {isAr ? 'المنطقة' : 'Coverage Zone'}
                    </label>
                    <select
                      value={permitZoneInput}
                      onChange={(e) => setPermitZoneInput(e.target.value)}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs font-semibold"
                    >
                      <option value="ALL">All Abu Dhabi Zones</option>
                      {data.zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.code} · {z.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {isAr ? 'المدة' : 'Validity'}
                    </label>
                    <select
                      value={permitDaysInput}
                      onChange={(e) => setPermitDaysInput(Number(e.target.value))}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F3F6FA] dark:bg-slate-800 text-xs font-semibold"
                    >
                      <option value={30}>30 Days</option>
                      <option value={90}>90 Days</option>
                      <option value={365}>Annual (365d)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-500">
                    {isAr ? 'مستندات إثبات (اختياري — حتى 3 ملفات)' : 'Supporting Documents (optional, up to 3 files)'}
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    multiple
                    onChange={async (e) => {
                      const next = await readFilesAsAttachments(e.target.files, permitAttachments);
                      setPermitAttachments(next);
                      e.target.value = '';
                    }}
                    className="block w-full text-[11px] text-slate-600 dark:text-slate-300 file:mr-2 file:rounded-xl file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[#0054A6] cursor-pointer"
                  />
                  {permitAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {permitAttachments.map((att, idx) => (
                        <span
                          key={`${att.name}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <span className="truncate max-w-[140px]">{att.name}</span>
                          <button
                            type="button"
                            onClick={() => setPermitAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Remove ${att.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[46px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                >
                  {busy
                    ? isAr ? 'جارٍ إرسال الطلب...' : 'Submitting Request...'
                    : isAr ? `إرسال طلب للمراجعة (${selectedPlate})` : `Submit Request for Review (${selectedPlate})`}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Extend Parking Time — Payment & Wallet Deduction Confirmation Modal */}
      <AnimatePresence>
        {extendConfirmDraft && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => !busy && setExtendConfirmDraft(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#0054A6] via-sky-600 to-teal-600 text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-100">
                    {isAr ? 'تأكيد تمديد وقت الموقف' : 'CONFIRM PARKING EXTENSION'}
                  </div>
                  <h3 className="text-base font-extrabold truncate">
                    {isAr
                      ? `إضافة +${extendConfirmDraft.addMinutes} دقيقة · ${extendConfirmDraft.plate}`
                      : `Add +${extendConfirmDraft.addMinutes} min · ${extendConfirmDraft.plate}`}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setExtendConfirmDraft(null)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Summary & Fee Breakdown */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">{isAr ? 'المنطقة' : 'Parking Zone'}</span>
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {extendConfirmDraft.zoneCode} · {extendConfirmDraft.zoneName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">{isAr ? 'انتهاء جديد' : 'New Expiry Time'}</span>
                    <span className="font-mono font-bold text-[#0054A6] dark:text-sky-400">
                      {new Date(extendConfirmDraft.newValidUntil).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="border-t border-slate-200/80 dark:border-slate-700 pt-2 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      {isAr
                        ? `الرسوم + ضريبة ${data.activeConfig?.operations?.vatPct ?? 5}%`
                        : `Parking Fee + ${data.activeConfig?.operations?.vatPct ?? 5}% VAT`}
                    </span>
                    <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                      AED {extendConfirmDraft.totalAed.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isAr ? 'اختر وسيلة الدفع' : 'Select Payment Method'}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {PAYMENT_METHODS.map((pm) => {
                      const active = extendPaymentMethod === pm;
                      const isWallet = pm === 'ParkPay Wallet';
                      const walletBal = data.driver.walletBalanceAed ?? 0;
                      const insufficient = isWallet && walletBal < extendConfirmDraft.totalAed;
                      return (
                        <button
                          key={pm}
                          type="button"
                          onClick={() => setExtendPaymentMethod(pm)}
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-all cursor-pointer ${
                            active
                              ? 'border-[#0054A6] bg-sky-50/90 dark:bg-sky-950/50 ring-2 ring-[#0054A6]/20'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                active ? 'border-[#0054A6] bg-[#0054A6]' : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{pm}</span>
                          </div>
                          {isWallet && (
                            <span
                              className={`text-[11px] font-mono font-bold shrink-0 ${
                                insufficient
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              AED {walletBal.toFixed(2)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Explicit Deduction Confirmation Notice */}
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold leading-snug ${
                    extendPaymentMethod === 'ParkPay Wallet' &&
                    (data.driver.walletBalanceAed ?? 0) < extendConfirmDraft.totalAed
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-950 dark:text-sky-100'
                  }`}
                >
                  {extendPaymentMethod === 'ParkPay Wallet'
                    ? (data.driver.walletBalanceAed ?? 0) < extendConfirmDraft.totalAed
                      ? isAr
                        ? `رصيد محفظة ParkPay (${(data.driver.walletBalanceAed ?? 0).toFixed(2)} د.إ) غير كافٍ لخصم ${extendConfirmDraft.totalAed.toFixed(2)} د.إ. يرجى اختيار وسيلة دفع أخرى.`
                        : `Your ParkPay Wallet balance (AED ${(data.driver.walletBalanceAed ?? 0).toFixed(2)}) is insufficient for AED ${extendConfirmDraft.totalAed.toFixed(2)}. Please select another payment method.`
                      : isAr
                        ? `سيتم خصم مبلغ ${extendConfirmDraft.totalAed.toFixed(2)} د.إ مباشرة من محفظة ParkPay الخاصة بك (الرصيد المتبقي: ${((data.driver.walletBalanceAed ?? 0) - extendConfirmDraft.totalAed).toFixed(2)} د.إ).`
                        : `AED ${extendConfirmDraft.totalAed.toFixed(2)} will be deducted from your ParkPay Wallet (remaining balance: AED ${((data.driver.walletBalanceAed ?? 0) - extendConfirmDraft.totalAed).toFixed(2)}).`
                    : isAr
                      ? `سيتم دفع رسوم التمديد (${extendConfirmDraft.totalAed.toFixed(2)} د.إ) عبر ${extendPaymentMethod}.`
                      : `Extension fee of AED ${extendConfirmDraft.totalAed.toFixed(2)} will be charged via ${extendPaymentMethod}.`}
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setExtendConfirmDraft(null)}
                    className="min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      (extendPaymentMethod === 'ParkPay Wallet' &&
                        (data.driver.walletBalanceAed ?? 0) < extendConfirmDraft.totalAed)
                    }
                    onClick={() => void handleConfirmExtendSession()}
                    className="min-h-[46px] rounded-2xl bg-gradient-to-r from-[#0054A6] to-sky-600 hover:brightness-105 text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {busy
                      ? isAr ? 'جارٍ الدفع...' : 'Processing...'
                      : isAr
                        ? `تأكيد ودفع ${extendConfirmDraft.totalAed.toFixed(2)} د.إ`
                        : `Confirm & Pay AED ${extendConfirmDraft.totalAed.toFixed(2)}`}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Animated Mesh Circle SaaedAI Button (0 Internet Tokens · Local GPS & Live Status) */}
      {!showAiAgent && activeTab !== 'book' && !payingCase && !extendConfirmDraft && !disputingCase && !simGateway && (
        <motion.button
          type="button"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.08, y: -2 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => setShowAiAgent(true)}
          aria-label={isAr ? 'اسأل SaaedAI' : 'Ask SaaedAI'}
          title={isAr ? 'اسأل SaaedAI' : 'Ask SaaedAI'}
          className="fixed bottom-24 end-4 lg:bottom-6 lg:end-6 z-40 group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span className="relative w-12 h-12 rounded-full overflow-hidden shadow-[0_8px_22px_-4px_rgba(0,84,166,0.55)] ring-2 ring-white/80 dark:ring-slate-900/80 bg-[#0B2239]">
            {/* Animated Flowing Mesh Gradient Layers inside Circle */}
            <motion.span
              aria-hidden="true"
              animate={{ rotate: 360, scale: [1, 1.15, 1] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'linear' }}
              className="absolute -inset-2 opacity-95"
              style={{
                background:
                  'conic-gradient(from 0deg, #0054A6, #06B6D4, #10B981, #38BDF8, #0B2239, #0054A6)',
                filter: 'blur(6px)',
              }}
            />
            <motion.span
              aria-hidden="true"
              animate={{ x: [-6, 8, -4, -6], y: [4, -6, 6, 4], scale: [1, 1.2, 0.95, 1] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute top-1 left-1 w-7 h-7 rounded-full bg-cyan-300/80 mix-blend-screen"
              style={{ filter: 'blur(7px)' }}
            />
            <motion.span
              aria-hidden="true"
              animate={{ x: [6, -7, 5, 6], y: [-5, 7, -4, -5], scale: [0.95, 1.18, 1, 0.95] }}
              transition={{ duration: 6.2, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-emerald-400/80 mix-blend-screen"
              style={{ filter: 'blur(7px)' }}
            />
            {/* Crisp Glass Core + Tiny Spark */}
            <span className="absolute inset-[2px] rounded-full bg-gradient-to-br from-white/25 via-transparent to-black/20 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]" />
            </span>
          </span>
          {(data.unreadFineCount ?? 0) > 0 && (
            <span className="absolute -top-0.5 -end-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
              {data.unreadFineCount}
            </span>
          )}
          <span className="px-1.5 py-0.5 rounded-full bg-[#0B2239]/85 dark:bg-white/90 text-white dark:text-[#0B2239] text-[9px] font-extrabold tracking-tight shadow-xs backdrop-blur-xs leading-none">
            SaaedAI
          </span>
        </motion.button>
      )}

      {/* My Requests Modal (Towing, Roadside & Permit Requests — Opened from Left Menu) */}
      <AnimatePresence>
        {showMyRequestsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowMyRequestsModal(false)}
            className="fixed inset-0 z-[1200] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
          >
            <motion.div
              initial={{ y: 48, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 48, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[85dvh] rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-5 py-3.5 bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <ClipboardList className="w-5 h-5 text-sky-200" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold truncate">
                      {isAr ? 'طلباتي وتتبع الحالة' : 'My Requests & Tracking'}
                    </h2>
                    <div className="text-[10.5px] text-sky-100 truncate">
                      {isAr ? 'طلبات السحب، الدعم والتصاريح' : 'Towing, roadside & permit orders'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMyRequestsModal(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-4">
                {/* Towing & Roadside Requests */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {isAr ? 'طلبات السحب والدعم' : 'Towing & Roadside Requests'} ({myRequestsTowing.length})
                  </div>
                  {myRequestsLoading ? (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 text-center">
                      {isAr ? 'جاري التحميل...' : 'Loading requests...'}
                    </div>
                  ) : myRequestsTowing.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 text-center">
                      {isAr ? 'لا توجد طلبات سحب مسجلة حتى الآن.' : 'No towing or roadside requests yet.'}
                    </div>
                  ) : (
                    myRequestsTowing.map((req: any) => {
                      const stages = ['submitted', 'approved', 'assigned', 'arrived', 'in_action', 'closed'];
                      const idx = stages.indexOf(req.status);
                      return (
                        <div
                          key={req.id}
                          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-black text-[#0054A6] dark:text-sky-400">
                              {req.id} · {req.plate}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                req.status === 'closed'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : req.status === 'rejected'
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'bg-sky-100 text-[#0054A6] dark:bg-sky-950/60 dark:text-sky-300'
                              }`}
                            >
                              {req.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {isAr ? req.serviceLabelAr : req.serviceLabel}
                            {req.totalAed > 0 ? ` · AED ${Number(req.totalAed).toFixed(2)}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{req.pickupAddress}</div>
                          {req.status !== 'rejected' && (
                            <div className="grid grid-cols-6 gap-1 pt-0.5">
                              {stages.map((s, sIdx) => (
                                <div
                                  key={s}
                                  className={`h-1.5 rounded-full ${
                                    idx === sIdx
                                      ? 'bg-[#0054A6] animate-pulse'
                                      : idx > sIdx
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-200 dark:bg-slate-700'
                                  }`}
                                />
                              ))}
                            </div>
                          )}
                          {req.rating ? (
                            <div className="text-[10.5px] font-bold text-amber-600 dark:text-amber-400">
                              {'★'.repeat(req.rating)}{'☆'.repeat(5 - req.rating)} ({req.rating}/5)
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Parking Permit Requests */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {isAr ? 'طلبات التصاريح' : 'Permit Requests'} ({(data.paymentsPermits || []).filter((p) => p.type !== 'Active Session').length})
                  </div>
                  {(data.paymentsPermits || []).filter((p) => p.type !== 'Active Session').length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 text-center">
                      {isAr ? 'لا توجد طلبات تصاريح.' : 'No permit requests submitted yet.'}
                    </div>
                  ) : (
                    (data.paymentsPermits || [])
                      .filter((p) => p.type !== 'Active Session')
                      .slice(0, 12)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 dark:text-white truncate">{p.type}</div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">{p.plate} · {p.zoneId}</div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold capitalize ${
                              p.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : p.status === 'rejected'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {p.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Simulated UAE Payment Gateway Processing Modal */}
      <SimulatedPaymentGatewayOverlay gateway={simGateway} isAr={isAr} />

      {/* Sealed On-Device AI Parking Concierge (Floating Smart Assistant) */}
      <SealedParkingAgent
        open={showAiAgent}
        onClose={() => setShowAiAgent(false)}
        data={data}
        driverId={activeDriverId}
        activeVehicle={activeSelectedVehicle}
        defaultPlate={selectedPlate}
        defaultPaymentMethod={paymentMethod}
        isAr={isAr}
        onPaymentSuccess={(nextData, receipt) => {
          setData(nextData);
          setToast({
            kind: 'success',
            text: isAr
              ? `تم الدفع عبر المساعد الذكي (${receipt.referenceCode}) · ${receipt.totalAed.toFixed(2)} د.إ`
              : `AI Checkout Confirmed (${receipt.referenceCode}) · AED ${receipt.totalAed.toFixed(2)}`,
          });
        }}
        onOpenQrTicket={(ticket) => setActiveQrTicket(ticket)}
        onFocusOnMap={(zId, bId) => {
          setSelectedZoneId(zId);
          setSelectedBayId(bId || 'AUTO');
          setActiveTab('home');
        }}
      />

      <PinNearbyParkingsModal
        open={showPinNearbyModal}
        onClose={() => setShowPinNearbyModal(false)}
        isAr={isAr}
        zones={data?.zones || []}
        spaces={data?.spaces || []}
        onSelectZoneToPay={(zoneId) => {
          setSelectedZoneId(zoneId);
          setSelectedBayId('AUTO');
          setDurationMinutes(60);
          setActiveTab('book');
        }}
      />

      {/* Phase 1 Motorist Parity Hub (AutoPay, 5% VAT Invoices, 48h Pay-Later, Schedule, SMS/WhatsApp/QR, Discounts, UAE Pass & Family) */}
      <MotoristParityHub
        open={showParityHub}
        onClose={() => setShowParityHub(false)}
        initialTab={parityHubTab}
        lang={isAr ? 'ar' : 'en'}
        zones={data?.zones || []}
        defaultPlate={selectedPlate || 'DXB H 77201'}
        walletBalanceAed={data?.driver?.walletBalanceAed ?? 0}
        onWalletChanged={() => {
          fetch(`/api/driver/state?driverId=${encodeURIComponent(activeDriverId)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (json) setData(json);
            })
            .catch(() => {});
        }}
      />

      {/* SAAED Customer Ecosystem Native Bottom Sheets (My Family · Find My Car · Roadside · Smart Permits · Case Center) */}
      <CustomerEcosystemSheets
        openSheet={activeCustomerSheet}
        onClose={() => setActiveCustomerSheet(null)}
        isAr={isAr}
        data={data}
        selectedPlate={selectedPlate}
        selectedZone={data.zones.find((z) => z.id === selectedZoneId) || data.zones[0]}
        savedCar={savedCarPin}
        onSaveCar={setSavedCarPin}
        activeRoadside={activeRoadsideReq}
        onRoadsideRequested={setActiveRoadsideReq}
        onOpenPermitPurchase={() => setShowPermitsModal(true)}
        onToast={(kind, text) => setToast({ kind, text })}
      />

      {/* Scanned QR Parking Pass Verification Popup (opened when anyone scans a booking QR code) */}
      <AnimatePresence>
        {scannedQrPass && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            onClick={dismissScannedQrPass}
          >
            <motion.div
              initial={{ y: '100%', opacity: 0.5 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.5 }}
              transition={{ type: 'spring', damping: 30, stiffness: 320, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-[28px] bg-white dark:bg-slate-900 border-0 shadow-[0_24px_64px_-12px_rgba(7,22,42,0.45)] overflow-hidden"
            >
              {/* Status Header */}
              <div
                className={`px-5 py-4 text-white flex items-center justify-between gap-3 bg-gradient-to-r ${
                  scannedQrPass.status === 'expired'
                    ? 'from-rose-600 via-red-600 to-rose-700'
                    : 'from-emerald-600 via-teal-600 to-[#0054A6]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/85">
                      {isAr ? 'تذكرة موقف ساعد الرقمية' : 'SAAED DIGITAL PARKING PASS'}
                    </div>
                    <h3 className="text-base font-extrabold truncate">
                      {scannedQrPass.status === 'expired'
                        ? isAr ? 'تذكرة منتهية الصلاحية' : 'Parking Ticket Expired'
                        : isAr ? 'تذكرة موقف سارية ومدفوعة' : 'Valid & Paid Parking Pass'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissScannedQrPass}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Plate + Ref Strip */}
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                  <UaeLicensePlate plate={scannedQrPass.plate} size="md" />
                  <div className="text-end min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'رقم المرجع' : 'PASS REF'}
                    </div>
                    <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {scannedQrPass.referenceCode}
                    </div>
                  </div>
                </div>

                {/* Detailed Parking Info Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'المنطقة' : 'Zone'}
                    </div>
                    <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white truncate">
                      {scannedQrPass.zoneCode}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {isAr ? scannedQrPass.zoneNameAr || scannedQrPass.zoneName : scannedQrPass.zoneName}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'رقم الموقف' : 'Bay / Slot'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-[#0054A6] dark:text-sky-400">
                      {scannedQrPass.bayCode}
                    </div>
                    {scannedQrPass.areaName && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {isAr ? scannedQrPass.areaNameAr || scannedQrPass.areaName : scannedQrPass.areaName}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'سارية حتى' : 'Valid Until'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-slate-900 dark:text-white">
                      {scannedQrPass.validUntil
                        ? new Date(scannedQrPass.validUntil).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {scannedQrPass.validUntil
                        ? new Date(scannedQrPass.validUntil).toLocaleDateString(isAr ? 'ar-AE' : 'en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : ''}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {isAr ? 'الرسوم المدفوعة' : 'Paid Amount'}
                    </div>
                    <div className="mt-0.5 font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                      {typeof scannedQrPass.amountAed === 'number'
                        ? `AED ${scannedQrPass.amountAed.toFixed(2)}`
                        : 'Paid'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {scannedQrPass.paymentMethod || (isAr ? 'دفع إلكتروني' : 'Digital Payment')}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${scannedQrPass.lat ?? 24.4945},${scannedQrPass.lng ?? 54.3695}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[46px] rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'الملاحة للموقف' : 'Navigate (Maps)'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={dismissScannedQrPass}
                    className="min-h-[46px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isAr ? 'إغلاق' : 'Done'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <OfflineIndicator lang={lang} />
    </div>
  );
}
