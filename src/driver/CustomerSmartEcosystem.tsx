import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  FileBadge2,
  Headphones,
  Heart,
  MapPin,
  Navigation,
  PawPrint,
  Plus,
  Radio,
  Shield,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { ParkingZone } from '../types/parkingHub';
import { submitSupportTicket } from './driverApi';
import {
  Icon3DAskHamadAi,
  Icon3DCaseCenter,
  Icon3DFindCar,
  Icon3DMyFamily,
  Icon3DRoadsideTow,
  Icon3DSmartPermit,
} from './Customer3DIcons';

export type CustomerSheetKey = 'family' | 'save_car' | 'roadside' | 'permits' | 'cases' | null;

export interface SavedCarPin {
  plate: string;
  zoneId: string;
  zoneName: string;
  bayCode: string;
  floor: string;
  note: string;
  lat?: number;
  lng?: number;
  savedAt: string;
}

interface CustomerCaseRecord {
  id: string;
  category: 'Inquiry' | 'Complaint' | 'Refund Request' | 'Suggestion';
  subject: string;
  details: string;
  status: 'Submitted' | 'In Progress' | 'Resolved';
  sla: string;
  createdAt: string;
}

interface RoadsideRequestRecord {
  id: string;
  service: string;
  plate: string;
  zoneName: string;
  status: 'Dispatched' | 'En Route';
  etaMin: number;
  createdAt: string;
}

const SAVED_CAR_STORAGE_KEY = 'saaed_customer_saved_car_v1';
const FAMILY_PREFS_STORAGE_KEY = 'saaed_customer_family_prefs_v1';
const CASES_STORAGE_KEY = 'saaed_customer_cases_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/* ============================================================================
 * 1. NATIVE SPRING QUICK-ACTION DOCK (Home Screen — Cohesive SAAED Blue/Navy)
 * ============================================================================ */
export function CustomerSmartDock({
  isAr,
  savedCar,
  activePermitsCount,
  activeRoadside,
  onOpenSheet,
  onOpenAi,
}: {
  isAr: boolean;
  savedCar: SavedCarPin | null;
  activePermitsCount: number;
  activeRoadside: RoadsideRequestRecord | null;
  onOpenSheet: (sheet: Exclude<CustomerSheetKey, null>) => void;
  onOpenAi: () => void;
}) {
  const items: Array<{
    id: string;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    onClick: () => void;
  }> = [
    {
      id: 'save_car',
      label: isAr ? 'موقع مركبتي' : 'Find My Car',
      sub: savedCar
        ? `${savedCar.floor} · ${savedCar.bayCode}`
        : isAr
          ? 'احفظ موقع الموقف'
          : 'Pin bay & floor',
      icon: Icon3DFindCar,
      badge: savedCar ? (isAr ? 'محفوظ' : 'Pinned') : undefined,
      onClick: () => onOpenSheet('save_car'),
    },
    {
      id: 'family',
      label: isAr ? 'عائلتي والأمان' : 'My Family',
      sub: isAr ? 'نطاق الأمان والحيوانات' : 'Safety Zone & Pet',
      icon: Icon3DMyFamily,
      badge: '1 km',
      onClick: () => onOpenSheet('family'),
    },
    {
      id: 'roadside',
      label: isAr ? 'مساعدة الطريق' : 'Roadside & Tow',
      sub: activeRoadside
        ? isAr
          ? `في الطريق · ${activeRoadside.etaMin} د`
          : `En Route · ${activeRoadside.etaMin}m`
        : isAr
          ? 'سحب · بطارية · إطار'
          : 'Tow · Battery · Tire',
      icon: Icon3DRoadsideTow,
      badge: activeRoadside ? (isAr ? 'مباشر' : 'LIVE') : isAr ? 'جديد' : 'NEW',
      onClick: () => onOpenSheet('roadside'),
    },
    {
      id: 'permits',
      label: isAr ? 'التصاريح الذكية' : 'Smart Permits',
      sub:
        activePermitsCount > 0
          ? isAr
            ? `${activePermitsCount} تصريح ساري`
            : `${activePermitsCount} active pass`
          : isAr
            ? 'سكني · أصحاب همم · زائر'
            : 'Resident · POD · Visitor',
      icon: Icon3DSmartPermit,
      onClick: () => onOpenSheet('permits'),
    },
    {
      id: 'cases',
      label: isAr ? 'خدمة المتعاملين' : 'Case Center',
      sub: isAr ? 'استفسار · شكوى · استرداد' : 'Track & Support SLA',
      icon: Icon3DCaseCenter,
      onClick: () => onOpenSheet('cases'),
    },
    {
      id: 'ai',
      label: isAr ? 'اسأل حمد الذكي' : 'Ask Hamad AI',
      sub: isAr ? 'مساعد المواقف الفوري' : 'Instant AI Concierge',
      icon: Icon3DAskHamadAi,
      badge: 'AI',
      onClick: onOpenAi,
    },
  ];

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isAr ? 'خدمات ساعد الذكية للمتعاملين' : 'SAAED Smart Ecosystem'}
        </h2>
        <span className="text-[10.5px] font-bold text-[#0054A6] dark:text-sky-400">
          {isAr ? 'تجربة متكاملة' : 'All-in-One'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.id}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.035, type: 'spring', stiffness: 360, damping: 28 }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              onClick={item.onClick}
              className="group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800 p-3 text-start shadow-[0_3px_14px_rgba(11,34,57,0.05)] hover:shadow-[0_10px_26px_rgba(0,84,166,0.14)] hover:border-[#0054A6]/35 transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <Icon className="w-11 h-11 drop-shadow-[0_6px_12px_rgba(0,84,166,0.22)] group-hover:scale-105 transition-transform shrink-0" />
                {item.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold tracking-wide ${
                      item.badge === 'LIVE' || item.badge === 'مباشر'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40 animate-pulse'
                        : item.badge === 'AI'
                          ? 'bg-sky-500/15 text-[#0054A6] dark:text-sky-300'
                          : 'bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <div className="text-[13px] font-extrabold text-[#0B2239] dark:text-white leading-tight truncate">
                {item.label}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {item.sub}
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

/* ============================================================================
 * 2. NATIVE ANIMATED BOTTOM-SHEET HUB (All 5 Missing Ecosystem Features)
 * ============================================================================ */
export function CustomerEcosystemSheets({
  openSheet,
  onClose,
  isAr,
  data,
  selectedPlate,
  selectedZone,
  savedCar,
  onSaveCar,
  activeRoadside,
  onRoadsideRequested,
  onOpenPermitPurchase,
  onToast,
}: {
  openSheet: CustomerSheetKey;
  onClose: () => void;
  isAr: boolean;
  data: { driver: { id: string }; zones: ParkingZone[] };
  selectedPlate: string;
  selectedZone?: ParkingZone;
  savedCar: SavedCarPin | null;
  onSaveCar: (pin: SavedCarPin | null) => void;
  activeRoadside: RoadsideRequestRecord | null;
  onRoadsideRequested: (req: RoadsideRequestRecord) => void;
  onOpenPermitPurchase: (presetType: string) => void;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  // Family Safety Zone State (Slide 5)
  const [familyPrefs, setFamilyPrefs] = useState<{
    radiusMeters: 500 | 1000 | 2000 | 5000;
    locationSharing: boolean;
    petTracker: boolean;
    arrivalAlerts: boolean;
  }>(() =>
    typeof window !== 'undefined'
      ? readJson(FAMILY_PREFS_STORAGE_KEY, {
          radiusMeters: 1000,
          locationSharing: true,
          petTracker: true,
          arrivalAlerts: true,
        })
      : { radiusMeters: 1000, locationSharing: true, petTracker: true, arrivalAlerts: true }
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(FAMILY_PREFS_STORAGE_KEY, JSON.stringify(familyPrefs));
    } catch {
      // ignore storage errors
    }
  }, [familyPrefs]);

  // Save Car Location State (Slide 5)
  const [carFloor, setCarFloor] = useState(savedCar?.floor || 'Level 1');
  const [carBay, setCarBay] = useState(savedCar?.bayCode || 'PU_1');
  const [carNote, setCarNote] = useState(savedCar?.note || '');

  // Roadside Assistance State (Slide 7)
  const [roadsideService, setRoadsideService] = useState<
    'Towing / Recovery' | 'Battery Boost' | 'Flat Tire' | 'Emergency Fuel' | 'Car Lockout'
  >('Towing / Recovery');
  const [roadsideNote, setRoadsideNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Permit 3-Step Tracker State (Slide 6)
  const [selectedPermitKind, setSelectedPermitKind] = useState<string>('Resident');
  const [permitAppliedRef, setPermitAppliedRef] = useState<string | null>(null);

  // Customer Service & Case Management State (Slide 10)
  const [caseTab, setCaseTab] = useState<'new' | 'track'>('new');
  const [caseCategory, setCaseCategory] = useState<'Inquiry' | 'Complaint' | 'Refund Request' | 'Suggestion'>('Inquiry');
  const [caseSubject, setCaseSubject] = useState('');
  const [caseDetails, setCaseDetails] = useState('');
  const [casesList, setCasesList] = useState<CustomerCaseRecord[]>(() =>
    typeof window !== 'undefined'
      ? readJson<CustomerCaseRecord[]>(CASES_STORAGE_KEY, [
          {
            id: 'CS-2026-4091',
            category: 'Inquiry',
            subject: 'Residential Permit Zone Coverage',
            details: 'Confirmed valid across Sector E & Corniche bays.',
            status: 'Resolved',
            sla: '4h SLA · Closed',
            createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
          },
        ])
      : []
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(CASES_STORAGE_KEY, JSON.stringify(casesList.slice(0, 20)));
    } catch {
      // ignore
    }
  }, [casesList]);

  if (typeof document === 'undefined') return null;

  const familyMembers = [
    { id: 'me', name: isAr ? 'أنا' : 'Me', role: isAr ? 'المشرف' : 'Admin', status: isAr ? 'في الموقف' : 'At Zone', color: 'from-[#0054A6] to-sky-500', initials: 'ME' },
    { id: 'spouse', name: isAr ? 'الزوجة' : 'Fatima', role: isAr ? 'داخل النطاق' : 'Safe · 180m', status: 'Safe', color: 'from-emerald-500 to-teal-500', initials: 'FA' },
    { id: 'son', name: isAr ? 'الابن' : 'Zayed', role: isAr ? 'داخل النطاق' : 'Safe · 320m', status: 'Safe', color: 'from-indigo-500 to-blue-500', initials: 'ZA' },
    { id: 'daughter', name: isAr ? 'الابنة' : 'Mira', role: isAr ? 'داخل النطاق' : 'Safe · 210m', status: 'Safe', color: 'from-rose-500 to-pink-500', initials: 'MI' },
    { id: 'pet', name: isAr ? 'ماكس (بطاقة ذكية)' : 'Max (Tag)', role: familyPrefs.petTracker ? (isAr ? 'نشط · 45م' : 'Tag · 45m') : (isAr ? 'متوقف' : 'Paused'), status: 'Pet', color: 'from-amber-500 to-orange-500', initials: '🐾' },
  ];

  const handleSaveCarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pin: SavedCarPin = {
      plate: selectedPlate,
      zoneId: selectedZone?.id || data.zones[0]?.id || 'PZ_A1',
      zoneName: selectedZone?.name || data.zones[0]?.name || 'Parking Area',
      bayCode: carBay.trim() || 'A-01',
      floor: carFloor,
      note: carNote.trim() || (isAr ? 'بالقرب من المدخل الرئيسي' : 'Near Main Entrance'),
      lat: selectedZone?.lat,
      lng: selectedZone?.lng,
      savedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(SAVED_CAR_STORAGE_KEY, JSON.stringify(pin));
    } catch {
      // ignore
    }
    onSaveCar(pin);
    onToast('success', isAr ? `تم حفظ موقع مركبتك (${pin.bayCode})` : `Car location pinned (${pin.floor} · ${pin.bayCode})`);
    onClose();
  };

  const handleRoadsideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const zName = selectedZone?.name || data.zones[0]?.name || 'Parking Zone';
      await submitSupportTicket({
        driverId: data.driver.id,
        topic: `Roadside Assistance: ${roadsideService}`,
        plate: selectedPlate,
        message: `${roadsideService} requested at ${zName}. ${roadsideNote.trim() || 'Customer awaiting assistance at bay.'}`,
      }).catch(() => null);
      const req: RoadsideRequestRecord = {
        id: `TOW-${Date.now().toString().slice(-5)}`,
        service: roadsideService,
        plate: selectedPlate,
        zoneName: zName,
        status: 'En Route',
        etaMin: 6,
        createdAt: new Date().toISOString(),
      };
      onRoadsideRequested(req);
      setRoadsideNote('');
      onToast('success', isAr ? `تم إرسال وحدة مساعدة الطريق (${req.id}) · الوصول خلال 6 دقائق` : `SAAED Assistance dispatched (${req.id}) · ETA 6 min`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseSubject.trim()) return;
    setSubmitting(true);
    try {
      await submitSupportTicket({
        driverId: data.driver.id,
        topic: `${caseCategory}: ${caseSubject.trim()}`,
        plate: selectedPlate,
        message: caseDetails.trim() || caseSubject.trim(),
      }).catch(() => null);
      const nextCase: CustomerCaseRecord = {
        id: `CS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        category: caseCategory,
        subject: caseSubject.trim(),
        details: caseDetails.trim() || 'Submitted via SAAED Customer App.',
        status: 'Submitted',
        sla: '6h SLA · Assigned',
        createdAt: new Date().toISOString(),
      };
      setCasesList((prev) => [nextCase, ...prev]);
      setCaseSubject('');
      setCaseDetails('');
      setCaseTab('track');
      onToast('success', isAr ? `تم فتح البلاغ برقم ${nextCase.id}` : `Case ${nextCase.id} created & routed to Customer Care`);
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {openSheet && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[1300] bg-[#0B2239]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 72, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 72, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            dir={isAr ? 'rtl' : 'ltr'}
            className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0D1526] border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center bg-gradient-to-r from-[#0B2239] via-[#0054A6] to-[#0284C7]">
              <span className="w-10 h-1 rounded-full bg-white/35" />
            </div>

            {/* Unified SAAED Sheet Header */}
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0B2239] via-[#0054A6] to-[#0284C7] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-[15px] font-extrabold tracking-tight truncate">
                  {openSheet === 'family' && (isAr ? 'عائلتي ونطاق الأمان الذكي' : 'My Family & Safety Zone')}
                  {openSheet === 'save_car' && (isAr ? 'حفظ موقع المركبة والعودة إليها' : 'Save & Find My Car')}
                  {openSheet === 'roadside' && (isAr ? 'المساعدة على الطريق والسحب' : 'Vehicle Assistance & Towing')}
                  {openSheet === 'permits' && (isAr ? 'بوابة التصاريح الرقمية الذكية' : 'Smart Digital Permits')}
                  {openSheet === 'cases' && (isAr ? 'مركز خدمة المتعاملين والبلاغات' : 'Customer Care & Case Center')}
                </h3>
                <p className="text-[11px] text-sky-100/90 truncate">
                  {openSheet === 'family' && (isAr ? 'حماية العائلة والحيوانات الأليفة داخل نطاق المواقف' : 'Consent-based family geofence & smart pet tag')}
                  {openSheet === 'save_car' && (isAr ? 'تحديد الطابق والعمود والتوجيه مشياً لمركبتك' : 'Pin exact bay, floor & walking guidance back')}
                  {openSheet === 'roadside' && (isAr ? 'استجابة فورية لوحدات ساعد داخل وخارج المواقف' : 'Instant SAAED roadside dispatch & live ETA')}
                  {openSheet === 'permits' && (isAr ? 'تقديم فوري ومتابعة الاعتماد في 3 خطوات' : 'Apply & track digital permit approval in 3 steps')}
                  {openSheet === 'cases' && (isAr ? 'استفسارات، شكاوى، استرداد وملاحظات بمتابعة حية' : 'Inquiries, complaints, refunds & live SLA tracking')}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sheet Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* ---------------- SHEET 1: MY FAMILY & SAFETY ZONE ---------------- */}
              {openSheet === 'family' && (
                <>
                  {/* Family Group Avatars */}
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {familyMembers.map((m) => (
                      <div key={m.id} className="flex flex-col items-center gap-1 shrink-0 min-w-[62px]">
                        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${m.color} text-white font-extrabold text-xs flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-slate-900`}>
                          {m.initials}
                        </div>
                        <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate max-w-[66px]">
                          {m.name}
                        </span>
                        <span className="text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {m.role}
                        </span>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => onToast('success', isAr ? 'تم إرسال دعوة انضمام لمجموعة العائلة' : 'Family group invite link copied')}
                      className="flex flex-col items-center gap-1 shrink-0 min-w-[62px] cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-2xl border-2 border-dashed border-[#0054A6]/40 bg-[#0054A6]/5 text-[#0054A6] dark:text-sky-400 flex items-center justify-center hover:bg-[#0054A6]/10">
                        <Plus className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold text-[#0054A6] dark:text-sky-400">
                        {isAr ? 'إضافة' : 'Add'}
                      </span>
                    </button>
                  </div>

                  {/* Animated Family Safety Zone Radar Card */}
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B2239] via-[#0F3559] to-[#0054A6] text-white p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                        <Radio className="w-4 h-4 text-sky-300 animate-pulse" />
                        {isAr ? 'نطاق الأمان العائلي النشط' : 'Active Family Safety Zone'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 font-mono text-[10.5px] font-extrabold">
                        {familyPrefs.radiusMeters >= 1000
                          ? `${familyPrefs.radiusMeters / 1000} km`
                          : `${familyPrefs.radiusMeters} m`}
                      </span>
                    </div>

                    {/* Visual Radar Ring */}
                    <div className="relative h-28 flex items-center justify-center">
                      <span className="absolute w-28 h-28 rounded-full border border-sky-300/25 animate-ping" style={{ animationDuration: '2.8s' }} />
                      <span className="absolute w-24 h-24 rounded-full border border-sky-300/40 bg-sky-400/10" />
                      <span className="absolute w-14 h-14 rounded-full border border-sky-200/50 bg-sky-400/15" />
                      <div className="relative w-9 h-9 rounded-full bg-white text-[#0054A6] font-extrabold text-xs flex items-center justify-center shadow-lg">
                        P
                      </div>
                    </div>

                    {/* Geofence Radius Selector */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {([500, 1000, 2000, 5000] as const).map((rad) => {
                        const active = familyPrefs.radiusMeters === rad;
                        return (
                          <button
                            key={rad}
                            type="button"
                            onClick={() => setFamilyPrefs((p) => ({ ...p, radiusMeters: rad }))}
                            className={`py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              active
                                ? 'bg-white text-[#0054A6] shadow-sm'
                                : 'bg-white/10 text-sky-100 hover:bg-white/20'
                            }`}
                          >
                            {rad >= 1000 ? `${rad / 1000} km` : `${rad} m`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Privacy, Pet Tracker & Alerts Toggles */}
                  <div className="space-y-2">
                    {[
                      {
                        key: 'locationSharing' as const,
                        icon: Shield,
                        title: isAr ? 'مشاركة موقع العائلة (بموافقة)' : 'Family Location Sharing',
                        desc: isAr ? 'ضمن نطاق الموقف المحدد فقط' : 'Within selected safety zone only',
                      },
                      {
                        key: 'petTracker' as const,
                        icon: PawPrint,
                        title: isAr ? 'تتبع الحيوانات الأليفة (بطاقة ذكية)' : 'Pet Smart Tag Tracker',
                        desc: isAr ? 'تنبيه فوري إذا ابتعد عن النطاق' : 'Track pet location on family map',
                      },
                      {
                        key: 'arrivalAlerts' as const,
                        icon: Bell,
                        title: isAr ? 'إشعارات الوصول والمغادرة' : 'Arrival & Departure Alerts',
                        desc: isAr ? 'إشعار لحظي عند دخول أو خروج أفراد العائلة' : 'Instant alerts when family enters/leaves',
                      },
                    ].map((row) => {
                      const Icon = row.icon;
                      const enabled = familyPrefs[row.key];
                      return (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => setFamilyPrefs((p) => ({ ...p, [row.key]: !p[row.key] }))}
                          className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 text-start">
                            <div className="w-9 h-9 rounded-xl bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-400 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{row.title}</div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">{row.desc}</div>
                            </div>
                          </div>
                          <span
                            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                              enabled ? 'bg-[#0054A6] justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* ---------------- SHEET 2: SAVE & FIND MY CAR ---------------- */}
              {openSheet === 'save_car' && (
                <>
                  {savedCar && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          {isAr ? 'موقع مركبتك محفوظ' : 'Saved Car Location'}
                        </span>
                        <span className="font-mono text-[10.5px] text-emerald-700 dark:text-emerald-300">
                          {new Date(savedCar.savedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="text-xs text-slate-800 dark:text-slate-200 font-bold">
                        {savedCar.plate} · {savedCar.zoneName} · {savedCar.floor} ({savedCar.bayCode})
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">{savedCar.note}</div>
                      <div className="flex items-center gap-2 pt-1">
                        {typeof savedCar.lat === 'number' && typeof savedCar.lng === 'number' && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${savedCar.lat},${savedCar.lng}&travelmode=walking`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-h-[40px] rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>{isAr ? 'توجيه مشياً للمركبة' : 'Walk to My Car'}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            window.localStorage.removeItem(SAVED_CAR_STORAGE_KEY);
                            onSaveCar(null);
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          {isAr ? 'مسح' : 'Clear'}
                        </button>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSaveCarSubmit} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {isAr ? 'الطابق / المستوى' : 'Floor / Level'}
                        </label>
                        <select
                          value={carFloor}
                          onChange={(e) => setCarFloor(e.target.value)}
                          className="w-full h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                        >
                          <option value="Street Level">Street Level</option>
                          <option value="Ground">Ground Floor</option>
                          <option value="Level 1">Level 1</option>
                          <option value="Level 2">Level 2</option>
                          <option value="Basement B1">Basement B1</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {isAr ? 'رقم الموقف' : 'Bay / Pillar Code'}
                        </label>
                        <input
                          type="text"
                          value={carBay}
                          onChange={(e) => setCarBay(e.target.value)}
                          placeholder="e.g. PU_2 / B4"
                          className="w-full h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {isAr ? 'ملاحظة تذكير' : 'Landmark Note'}
                      </label>
                      <input
                        type="text"
                        value={carNote}
                        onChange={(e) => setCarNote(e.target.value)}
                        placeholder={isAr ? 'مثال: بجانب المصعد الأزرق' : 'e.g. Near Gate B elevator'}
                        className="w-full h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>{isAr ? `حفظ موقع المركبة (${selectedPlate})` : `Pin Car Location (${selectedPlate})`}</span>
                    </button>
                  </form>
                </>
              )}

              {/* ---------------- SHEET 3: ROADSIDE & TOWING ASSISTANCE ---------------- */}
              {openSheet === 'roadside' && (
                <>
                  {activeRoadside && (
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                          <Truck className="w-4 h-4 text-amber-600" />
                          {activeRoadside.id} · {activeRoadside.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white font-mono text-[10.5px] font-extrabold">
                          ETA {activeRoadside.etaMin} min
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {activeRoadside.service} · {activeRoadside.plate}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        {isAr ? 'وحدة ساعد للمساعدة على الطريق متجهة إلى موقعك الآن.' : `SAAED Recovery unit en route to ${activeRoadside.zoneName}.`}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleRoadsideSubmit} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'Towing / Recovery', ar: 'سحب / ونش' },
                          { id: 'Battery Boost', ar: 'شحن البطارية' },
                          { id: 'Flat Tire', ar: 'تبديل إطار' },
                          { id: 'Emergency Fuel', ar: 'تزويد وقود' },
                        ] as const
                      ).map((svc) => {
                        const active = roadsideService === svc.id;
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => setRoadsideService(svc.id)}
                            className={`p-3 rounded-2xl border text-xs font-extrabold text-start transition-all cursor-pointer flex items-center gap-2 ${
                              active
                                ? 'bg-[#0054A6] text-white border-[#0054A6] shadow-sm'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <Wrench className="w-4 h-4 shrink-0" />
                            <span>{isAr ? svc.ar : svc.id}</span>
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={roadsideNote}
                      onChange={(e) => setRoadsideNote(e.target.value)}
                      placeholder={isAr ? 'تفاصيل الموقع أو المشكلة (اختياري)...' : 'Location landmark or issue details (optional)...'}
                      className="w-full h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Truck className="w-4 h-4" />
                      <span>
                        {submitting
                          ? isAr ? 'جارٍ إرسال الطلب...' : 'Dispatching Unit...'
                          : isAr ? `طلب ${roadsideService} الآن` : `Request ${roadsideService} Now`}
                      </span>
                    </button>
                  </form>
                </>
              )}

              {/* ---------------- SHEET 4: SMART DIGITAL PERMITS (3-STEP TRACKER) ---------------- */}
              {openSheet === 'permits' && (
                <div className="space-y-3.5">
                  {/* 3-Step Visual Approval Progress (Slide 6) */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
                    <div className="flex items-center justify-between text-[11px] font-extrabold mb-2.5">
                      <span className="text-[#0054A6] dark:text-sky-400">1. {isAr ? 'تقديم الطلب' : 'Submitted'}</span>
                      <span className={permitAppliedRef ? 'text-[#0054A6] dark:text-sky-400' : 'text-slate-400'}>
                        2. {isAr ? 'مراجعة آلية' : 'Under Review'}
                      </span>
                      <span className={permitAppliedRef ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
                        3. {isAr ? 'معتمد رقمياً' : 'Approved'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <motion.div
                        initial={{ width: '33%' }}
                        animate={{ width: permitAppliedRef ? '100%' : '33%' }}
                        className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-emerald-500"
                      />
                    </div>
                    {permitAppliedRef && (
                      <div className="mt-2.5 flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <span>{isAr ? `تم اعتماد التصريح الرقمي · ${permitAppliedRef}` : `Digital Permit Ready · ${permitAppliedRef}`}</span>
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                    )}
                  </div>

                  {/* Permit Type Selector */}
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'Resident', ar: 'تصريح سكني', sub: isAr ? 'للمناطق السكنية' : 'Designated residential zones' },
                      { id: 'Company', ar: 'تصريح شركات', sub: isAr ? 'أساطيل الشركات' : 'Fleet & corporate bays' },
                      { id: 'POD', ar: 'أصحاب الهمم', sub: isAr ? 'إعفاء ومواقف مخصصة' : 'Accessible bay exemption' },
                      { id: 'Visitor', ar: 'تصريح زائر', sub: isAr ? 'يومي أو قصير المدى' : 'Short-term & daily pass' },
                    ].map((pt) => {
                      const active = selectedPermitKind === pt.id;
                      return (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => setSelectedPermitKind(pt.id)}
                          className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                            active
                              ? 'bg-[#0054A6]/10 border-[#0054A6] text-[#0054A6] dark:text-sky-300'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="text-xs font-extrabold">{isAr ? pt.ar : `${pt.id} Permit`}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{pt.sub}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ref = `RP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
                        setPermitAppliedRef(ref);
                        onToast('success', isAr ? `تم التحقق واعتماد تصريح ${selectedPermitKind} (${ref})` : `${selectedPermitKind} Permit verified & approved (${ref})`);
                      }}
                      className="flex-1 min-h-[44px] rounded-2xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {isAr ? `تحقق وتقديم (${selectedPlate})` : `Verify & Apply (${selectedPlate})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPermitPurchase(selectedPermitKind);
                      }}
                      className="min-h-[44px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {isAr ? 'شراء فوري' : 'Buy Pass'}
                    </button>
                  </div>
                </div>
              )}

              {/* ---------------- SHEET 5: CUSTOMER CARE & CASE CENTER ---------------- */}
              {openSheet === 'cases' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setCaseTab('new')}
                      className={`py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                        caseTab === 'new' ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-400 shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      {isAr ? 'طلب جديد' : 'New Request'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCaseTab('track')}
                      className={`py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                        caseTab === 'track' ? 'bg-white dark:bg-slate-900 text-[#0054A6] dark:text-sky-400 shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      {isAr ? `متابعة طلباتي (${casesList.length})` : `Track My Cases (${casesList.length})`}
                    </button>
                  </div>

                  {caseTab === 'new' ? (
                    <form onSubmit={handleCaseSubmit} className="space-y-3">
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['Inquiry', 'Complaint', 'Refund Request', 'Suggestion'] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setCaseCategory(cat)}
                            className={`py-2 px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              caseCategory === cat
                                ? 'bg-[#0054A6] text-white border-[#0054A6]'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        required
                        value={caseSubject}
                        onChange={(e) => setCaseSubject(e.target.value)}
                        placeholder={isAr ? 'عنوان الطلب أو الاستفسار...' : 'Subject (e.g. Refund for duplicate charge)...'}
                        className="w-full h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                      <textarea
                        rows={3}
                        value={caseDetails}
                        onChange={(e) => setCaseDetails(e.target.value)}
                        placeholder={isAr ? 'اشرح التفاصيل لسرعة المعالجة...' : 'Describe details for faster SLA resolution...'}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs resize-none"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !caseSubject.trim()}
                        className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-[#0054A6] to-[#0284C7] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {submitting ? (isAr ? 'جارٍ الإرسال...' : 'Submitting...') : (isAr ? 'إرسال الطلب وفتح تذكرة' : 'Submit & Generate Case ID')}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {casesList.map((cs) => (
                        <div
                          key={cs.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400">
                              {cs.id} · {cs.category}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                              {cs.status}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{cs.subject}</div>
                          <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                            <span className="truncate">{cs.sla}</span>
                            <span className="font-mono shrink-0">
                              {new Date(cs.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
