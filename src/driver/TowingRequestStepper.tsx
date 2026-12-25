import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  CreditCard,
  Crosshair,
  MapPin,
  Navigation,
  Truck,
  Wrench,
} from 'lucide-react';
import type { DriverBootstrapPayload, ParkingZone } from '../types/parkingHub';

type TowingServiceKey = 'towing' | 'battery' | 'tire' | 'fuel' | 'lockout';

interface TowingRequestItem {
  id: string;
  plate: string;
  serviceKey: TowingServiceKey;
  serviceLabel: string;
  serviceLabelAr: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffAddress?: string;
  subtotalAed: number;
  vatAed: number;
  totalAed: number;
  paymentMethod: string;
  status: 'submitted' | 'approved' | 'assigned' | 'arrived' | 'in_action' | 'closed' | 'rejected';
  assignedTruckId?: string | null;
  assignedTruckName?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhone?: string | null;
  dispatchNote?: string | null;
  etaMin?: number | null;
  rejectionReason?: string | null;
  createdAt: string;
}

const DEFAULT_FEES: Record<TowingServiceKey, number> = {
  towing: 250,
  battery: 85,
  tire: 95,
  fuel: 75,
  lockout: 120,
};

const SERVICE_LIST: Array<{ key: TowingServiceKey; en: string; ar: string }> = [
  { key: 'towing', en: 'Flatbed Towing', ar: 'قطر وونش مركبات' },
  { key: 'battery', en: 'Battery Jump', ar: 'شحن البطارية' },
  { key: 'tire', en: 'Flat Tire', ar: 'تبديل إطار' },
  { key: 'fuel', en: 'Emergency Fuel', ar: 'تزويد وقود' },
  { key: 'lockout', en: 'Lockout Unlock', ar: 'فتح المركبة' },
];

export function TowingRequestStepper({
  isAr,
  data,
  selectedPlate,
  selectedZone,
  onToast,
}: {
  isAr: boolean;
  data: {
    driver: { id: string; walletBalanceAed?: number };
    activeConfig?: { operations?: { vatPct?: number } };
    zones?: ParkingZone[];
  };
  selectedPlate: string;
  selectedZone?: ParkingZone;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [serviceKey, setServiceKey] = useState<TowingServiceKey>('towing');
  const [fees, setFees] = useState<Record<TowingServiceKey, number>>(DEFAULT_FEES);
  const [vatPct, setVatPct] = useState<number>(data.activeConfig?.operations?.vatPct ?? 5);
  const [pickupLat, setPickupLat] = useState<number>(selectedZone?.lat ?? 24.4945);
  const [pickupLng, setPickupLng] = useState<number>(selectedZone?.lng ?? 54.3695);
  const [pickupAddress, setPickupAddress] = useState<string>(
    selectedZone?.name || 'Abu Dhabi Corniche / Selected Location'
  );
  const [dropoffAddress, setDropoffAddress] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'ParkPay Wallet' | 'Apple Pay' | 'Visa •• 4821'>(
    'ParkPay Wallet'
  );
  const [submitting, setSubmitting] = useState(false);
  const [activeRequest, setActiveRequest] = useState<TowingRequestItem | null>(null);
  const [locating, setLocating] = useState(false);

  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const loadTowingState = async () => {
    try {
      const res = await fetch(`/api/towing/requests?driverId=${encodeURIComponent(data.driver.id)}`);
      const j = await res.json();
      if (j?.fees) setFees(j.fees);
      if (typeof j?.vatPct === 'number') setVatPct(j.vatPct);
      if (Array.isArray(j?.requests)) {
        const live = j.requests.find(
          (r: TowingRequestItem) => !['closed', 'rejected'].includes(r.status)
        );
        if (live) {
          setActiveRequest(live);
          setStep(4);
        } else if (activeRequest) {
          const updated = j.requests.find((r: TowingRequestItem) => r.id === activeRequest.id);
          if (updated) setActiveRequest(updated);
        }
      }
    } catch {
      // non-blocking
    }
  };

  useEffect(() => {
    void loadTowingState();
    const timer = window.setInterval(() => {
      void loadTowingState();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [data.driver.id]);

  // Step 2: Interactive Google Maps Pickup Location Picker
  useEffect(() => {
    if (step !== 2 || !mapDivRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapDivRef.current, {
      crs: L.CRS.EPSG3857,
      center: [pickupLat, pickupLng],
      zoom: 16,
      maxZoom: 20,
      zoomControl: true,
      attributionControl: false,
    });

    const gLang = isAr ? 'ar' : 'en';
    L.tileLayer(`https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=${gLang}&scale=2`, {
      subdomains: ['0', '1', '2', '3'],
      maxNativeZoom: 20,
      maxZoom: 20,
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: '',
      iconSize: [38, 38],
      iconAnchor: [19, 36],
      html: `<div style="width:38px;height:38px;border-radius:14px;background:linear-gradient(135deg,#EA580C,#DC2626);border:3px solid #fff;box-shadow:0 8px 18px rgba(220,38,38,0.45);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:15px;">T</div>`,
    });

    const marker = L.marker([pickupLat, pickupLng], { icon: pinIcon, draggable: true }).addTo(map);
    const updateCoord = (lat: number, lng: number) => {
      const rLat = +lat.toFixed(6);
      const rLng = +lng.toFixed(6);
      setPickupLat(rLat);
      setPickupLng(rLng);
      setPickupAddress(`${rLat.toFixed(5)}, ${rLng.toFixed(5)}`);
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      updateCoord(pos.lat, pos.lng);
    });
    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      updateCoord(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;
    window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [step, isAr]);

  const handleUseMyGps = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = +pos.coords.latitude.toFixed(6);
        const lng = +pos.coords.longitude.toFixed(6);
        setPickupLat(lat);
        setPickupLng(lng);
        setPickupAddress(isAr ? `موقعي الحالي (${lat.toFixed(4)}, ${lng.toFixed(4)})` : `My GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
          mapRef.current.setView([lat, lng], 17, { animate: true });
        }
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const subtotalAed = fees[serviceKey] ?? 250;
  const vatAed = Math.round(subtotalAed * (vatPct / 100) * 100) / 100;
  const totalAed = Math.round((subtotalAed + vatAed) * 100) / 100;
  const walletBal = data.driver.walletBalanceAed ?? 0;
  const insufficientWallet = paymentMethod === 'ParkPay Wallet' && walletBal < totalAed;

  const handlePayAndSubmit = async () => {
    if (insufficientWallet) {
      onToast(
        'error',
        isAr ? 'رصيد المحفظة غير كافٍ. اختر وسيلة دفع أخرى.' : 'Insufficient ParkPay Wallet balance.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/driver/towing/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId: data.driver.id,
          plate: selectedPlate,
          serviceKey,
          pickupLat,
          pickupLng,
          pickupAddress,
          dropoffAddress: dropoffAddress.trim() || undefined,
          notes: notes.trim() || undefined,
          paymentMethod,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Unable to submit towing request');
      setActiveRequest(j.request);
      setStep(4);
      onToast(
        'success',
        isAr
          ? `تم دفع ${totalAed.toFixed(2)} د.إ وإرسال الطلب للاعتماد وتوجيه الونش.`
          : `Paid AED ${totalAed.toFixed(2)}! Request sent to Operations for approval & truck dispatch.`
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = [
    { n: 1 as const, en: 'Service', ar: 'الخدمة' },
    { n: 2 as const, en: 'Map Pin', ar: 'الموقع' },
    { n: 3 as const, en: 'Pay Fees', ar: 'الدفع' },
    { n: 4 as const, en: 'Dispatch', ar: 'التتبع' },
  ];

  return (
    <div className="space-y-3.5">
      {/* Clean 4-Step Visual Progress Stepper */}
      <div className="grid grid-cols-4 gap-1.5 p-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
        {stepLabels.map((s) => {
          const active = step === s.n;
          const done = step > s.n;
          return (
            <div key={s.n} className="flex flex-col items-center gap-1">
              <div
                className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center transition-colors ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : active
                      ? 'bg-[#0054A6] text-white ring-2 ring-[#0054A6]/25'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                }`}
              >
                {done ? '✓' : s.n}
              </div>
              <span
                className={`text-[10px] font-bold truncate ${
                  active || done ? 'text-slate-900 dark:text-white' : 'text-slate-400'
                }`}
              >
                {isAr ? s.ar : s.en}
              </span>
            </div>
          );
        })}
      </div>

      {/* STEP 1: Select Towing / Roadside Service (Live Admin Configurator Fees) */}
      {step === 1 && (
        <div className="space-y-3">
          <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            {isAr ? 'اختر نوع الخدمة المطلوبة' : 'Choose Assistance Service'} ·{' '}
            <span className="font-mono text-[#0054A6]">{selectedPlate}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SERVICE_LIST.map((svc) => {
              const active = serviceKey === svc.key;
              const fee = fees[svc.key] ?? 250;
              return (
                <button
                  key={svc.key}
                  type="button"
                  onClick={() => setServiceKey(svc.key)}
                  className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0054A6] text-white border-[#0054A6] shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-xs font-extrabold truncate">{isAr ? svc.ar : svc.en}</span>
                  </div>
                  <div
                    className={`mt-1 font-mono text-[11px] font-bold ${
                      active ? 'text-sky-100' : 'text-[#0054A6] dark:text-sky-400'
                    }`}
                  >
                    AED {fee} + {vatPct}% VAT
                  </div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full min-h-[44px] rounded-2xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'التالي: تحديد الموقع على الخريطة ←' : 'Next: Pin Pickup Location on Map →'}
          </button>
        </div>
      )}

      {/* STEP 2: Interactive Google Maps Pickup Location Picker */}
      {step === 2 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-rose-600" />
              {isAr ? 'اضغط أو اسحب الدبوس لتحديد موقعك' : 'Tap or drag pin to set pickup location'}
            </span>
            <button
              type="button"
              disabled={locating}
              onClick={handleUseMyGps}
              className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-[#0054A6] dark:text-sky-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{locating ? '...' : isAr ? 'موقعي GPS' : 'Use GPS'}</span>
            </button>
          </div>

          <div className="h-44 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 relative">
            <div key="towing-gmaps-picker" ref={mapDivRef} className="w-full h-full" />
          </div>

          {/* Clean From → To Route Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 p-3 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <div className="flex flex-col items-center pt-2 shrink-0">
                <span className="w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
                <span className="w-0.5 h-8 bg-slate-300 dark:bg-slate-600 my-1" />
                <span className="w-3 h-3 rounded-full bg-rose-500 ring-4 ring-rose-500/20" />
              </div>
              <div className="flex-1 space-y-2 min-w-0">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-0.5">
                    {isAr ? 'من (موقع الاستلام)' : 'From — Pickup Location'}
                  </label>
                  <input
                    type="text"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder={isAr ? 'وصف موقع الاستلام...' : 'Pickup landmark / address...'}
                    className="w-full h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-0.5">
                    {isAr ? 'إلى (وجهة القطر / التسليم)' : 'To — Drop-off Destination'}
                  </label>
                  <input
                    type="text"
                    value={dropoffAddress}
                    onChange={(e) => setDropoffAddress(e.target.value)}
                    placeholder={isAr ? 'أدخل الوجهة أو الورشة...' : 'Enter destination workshop, home or address...'}
                    className="w-full h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Quick Destination Presets */}
            <div className="flex flex-wrap gap-1.5 ps-5">
              {(isAr
                ? ['المنزل', 'أقرب ورشة صيانة', 'مركز الخدمة المعتمد', 'ساحة ساعد للحجز']
                : ['Home Address', 'Nearest Workshop', 'Authorized Service Center', 'SAAED Recovery Yard']
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDropoffAddress(preset)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                    dropoffAddress === preset
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isAr ? 'ملاحظات إضافية (اختياري)...' : 'Additional notes (optional)...'}
            className="w-full h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {isAr ? 'رجوع' : 'Back'}
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[42px] rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'التالي: الدفع ←' : 'Next: Pay Service Fees →'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Pay Towing Service Fees */}
      {step === 3 && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">{isAr ? 'الخدمة' : 'Service'}</span>
              <span className="font-extrabold text-slate-900 dark:text-white">
                {isAr
                  ? SERVICE_LIST.find((s) => s.key === serviceKey)?.ar
                  : SERVICE_LIST.find((s) => s.key === serviceKey)?.en}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{isAr ? 'موقع الاستلام' : 'Pickup Pin'}</span>
              <span className="font-mono font-bold text-slate-700 dark:text-slate-200 truncate max-w-[190px]">
                {pickupAddress}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{isAr ? 'رسوم الخدمة' : 'Service Fee'}</span>
              <span className="font-mono font-bold">AED {subtotalAed.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{isAr ? `الضريبة (${vatPct}%)` : `VAT (${vatPct}%)`}</span>
              <span className="font-mono font-bold">AED {vatAed.toFixed(2)}</span>
            </div>
            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 flex justify-between text-sm font-black text-[#0054A6] dark:text-sky-400">
              <span>{isAr ? 'الإجمالي المستحق' : 'Total Payable'}</span>
              <span className="font-mono">AED {totalAed.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            {(['ParkPay Wallet', 'Apple Pay', 'Visa •• 4821'] as const).map((pm) => {
              const active = paymentMethod === pm;
              return (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between text-xs font-bold cursor-pointer ${
                    active
                      ? 'border-[#0054A6] bg-sky-50/90 dark:bg-sky-950/50 text-[#0054A6] dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    <span>{pm}</span>
                  </span>
                  {pm === 'ParkPay Wallet' && (
                    <span className={`font-mono text-[11px] ${insufficientWallet ? 'text-rose-600' : 'text-emerald-600'}`}>
                      AED {walletBal.toFixed(2)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStep(2)}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {isAr ? 'رجوع' : 'Back'}
            </button>
            <button
              type="button"
              disabled={submitting || insufficientWallet}
              onClick={() => void handlePayAndSubmit()}
              className="min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white text-xs font-extrabold cursor-pointer disabled:opacity-45"
            >
              {submitting
                ? isAr ? 'جاري الدفع...' : 'Processing...'
                : isAr ? `دفع ${totalAed.toFixed(2)} د.إ وإرسال` : `Pay AED ${totalAed.toFixed(2)} & Submit`}
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Live Operations Approval & Towing Truck Dispatch Tracker */}
      {step === 4 && activeRequest && (
        <div className="space-y-3">
          <div
            className={`p-4 rounded-2xl border space-y-2.5 ${
              activeRequest.status === 'submitted' || activeRequest.status === 'approved'
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800'
                : activeRequest.status === 'rejected'
                  ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold inline-flex items-center gap-1.5 text-slate-900 dark:text-white">
                <Truck className="w-4 h-4 text-amber-600" />
                {activeRequest.id}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10px] font-extrabold uppercase">
                {activeRequest.status === 'submitted'
                  ? isAr ? '1. تقديم · بانتظار الاعتماد' : '1. Submitted'
                  : activeRequest.status === 'approved'
                    ? isAr ? '2. معتمد · جاري الإسناد' : '2. Approved'
                    : activeRequest.status === 'assigned'
                      ? isAr ? `3. مسند · ${activeRequest.etaMin || 12} د` : `3. Assigned · ETA ${activeRequest.etaMin || 12}m`
                      : activeRequest.status === 'arrived'
                        ? isAr ? '4. وصل للموقع' : '4. Arrived'
                        : activeRequest.status === 'in_action'
                          ? isAr ? '5. قيد الإجراء' : '5. In Action'
                          : activeRequest.status === 'closed'
                            ? isAr ? '6. مغلق ومكتمل' : '6. Closed'
                            : isAr ? 'مرفوض' : 'Declined'}
              </span>
            </div>

            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
              {isAr ? activeRequest.serviceLabelAr : activeRequest.serviceLabel} · {activeRequest.plate} ·{' '}
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                AED {activeRequest.totalAed.toFixed(2)} {isAr ? 'مدفوع' : 'Paid'}
              </span>
            </div>

            {/* 6-Stage Live Towing Progress Bar */}
            {activeRequest.status !== 'rejected' && (() => {
              const stages = [
                { key: 'submitted', en: 'Submitted', ar: 'تقديم' },
                { key: 'approved', en: 'Approved', ar: 'اعتماد' },
                { key: 'assigned', en: 'Assigned', ar: 'إسناد' },
                { key: 'arrived', en: 'Arrived', ar: 'وصول' },
                { key: 'in_action', en: 'Action', ar: 'إجراء' },
                { key: 'closed', en: 'Closed', ar: 'إغلاق' },
              ];
              const idxNow = stages.findIndex((s) => s.key === activeRequest.status);
              return (
                <div className="grid grid-cols-6 gap-1 pt-1">
                  {stages.map((st, idx) => (
                    <div key={st.key} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full ${
                          idxNow === idx
                            ? 'bg-[#0054A6] animate-pulse'
                            : idxNow > idx
                              ? 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />
                      <div className="text-[9px] font-extrabold text-center text-slate-600 dark:text-slate-300 truncate">
                        {isAr ? st.ar : st.en}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {activeRequest.assignedTruckName ? (
              <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {activeRequest.assignedTruckId} · {activeRequest.assignedTruckName}
                    </span>
                  </div>
                  {activeRequest.assignedDriverPhone && (
                    <a
                      href={`tel:${activeRequest.assignedDriverPhone}`}
                      className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-extrabold shrink-0"
                    >
                      {isAr ? 'اتصال بالسائق' : 'Call Driver'}
                    </a>
                  )}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {isAr ? 'السائق:' : 'Recovery Driver:'} <strong>{activeRequest.assignedDriverName}</strong> ·{' '}
                  {isAr ? 'الوقت المتوقع:' : 'ETA:'} <strong>{activeRequest.etaMin || 12} min</strong>
                </div>
                {activeRequest.dispatchNote && (
                  <div className="text-[11px] text-[#0054A6] dark:text-sky-400 font-semibold">
                    {activeRequest.dispatchNote}
                  </div>
                )}
              </div>
            ) : activeRequest.status === 'submitted' || activeRequest.status === 'approved' ? (
              <div className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                {isAr
                  ? 'تم استلام الدفع بنجاح. يقوم مركز العمليات الآن بمراجعة موقعك وتعيين أقرب ونش قطر.'
                  : 'Payment confirmed! Operations Control is reviewing your pinned location and assigning a towing vehicle.'}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300 truncate">
                <MapPin className="w-3.5 h-3.5 inline me-1 text-rose-600" />
                {activeRequest.pickupAddress}
              </span>
              <a
                href={`https://www.google.com/maps?q=${activeRequest.pickupLat},${activeRequest.pickupLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[#0054A6] hover:underline shrink-0"
              >
                <Navigation className="w-3 h-3" />
                <span>Maps</span>
              </a>
            </div>
          </div>

          {['closed', 'rejected'].includes(activeRequest.status) && (
            <button
              type="button"
              onClick={() => {
                setActiveRequest(null);
                setStep(1);
              }}
              className="w-full min-h-[42px] rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'طلب خدمة جديدة' : 'Start New Request'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
