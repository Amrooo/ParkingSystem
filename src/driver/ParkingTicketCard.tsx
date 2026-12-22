import React from 'react';
import { motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { Clock, MapPin, Navigation, QrCode, ShieldCheck, X } from 'lucide-react';
import type { ParkingZone } from '../types/parkingHub';
import { UaeLicensePlate } from '../components/UaePlateAndDossier';
import { getZoneCoords } from './ParkingMapLocator';

export interface ParkingTicketData {
  referenceCode: string;
  plate: string;
  zoneId: string;
  zoneName?: string;
  zoneAddress?: string;
  bayCode?: string;
  validUntil: string;
  startsAt?: string;
  bookingMode?: 'now' | 'advance';
  createdAt?: string;
  amountAed?: number;
  statusLabel?: string;
}

function formatCountdown(targetIso: string, nowMs: number): { label: string; pct: number; expired: boolean; overdueLabel?: string } {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) {
    const overdueSec = Math.max(1, Math.floor(Math.abs(diff) / 1000));
    const overdueHrs = Math.floor(overdueSec / 3600);
    const overdueMins = Math.floor((overdueSec % 3600) / 60);
    const overdueLabel =
      overdueHrs > 0
        ? `+${overdueHrs}h ${overdueMins}m`
        : overdueMins > 0
          ? `+${overdueMins}m`
          : `+${overdueSec}s`;
    return { label: 'EXPIRED', pct: 100, expired: true, overdueLabel };
  }
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const pct = Math.min(100, Math.max(4, Math.round((totalSec / (4 * 3600)) * 100)));
  return { label: `${pad(hrs)}:${pad(mins)}:${pad(secs)}`, pct, expired: false };
}

export function buildTicketQrPayload(ticket: ParkingTicketData): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://parkhub.saaed.ae';
  const params = new URLSearchParams();
  if (ticket.referenceCode) params.set('qrTicket', ticket.referenceCode);
  if (ticket.plate) params.set('plate', ticket.plate);
  if (ticket.zoneId) params.set('zone', ticket.zoneId);
  if (ticket.bayCode) params.set('bay', ticket.bayCode);
  if (ticket.validUntil) params.set('validUntil', ticket.validUntil);
  if (typeof ticket.amountAed === 'number') params.set('amount', ticket.amountAed.toFixed(2));
  return `${origin}/customer?${params.toString()}`;
}

export function ParkingTicketCard({
  ticket,
  zone,
  nowMs,
  isAr,
  busy = false,
  notchBgClass = 'bg-[#F7F9F8] dark:bg-[#0B1120]',
  onExtend30m,
  onExtend60m,
  onCheckout,
  onOpenQrModal,
}: {
  ticket: ParkingTicketData;
  zone?: ParkingZone;
  nowMs: number;
  isAr: boolean;
  busy?: boolean;
  notchBgClass?: string;
  onExtend30m?: () => void;
  onExtend60m?: () => void;
  onCheckout?: () => void;
  onOpenQrModal?: (ticket: ParkingTicketData) => void;
}) {
  const countdown = formatCountdown(ticket.validUntil, nowMs);
  const coords = getZoneCoords(zone);
  const googleDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}&travelmode=driving`;
  const startsMs = ticket.startsAt ? Date.parse(ticket.startsAt) : NaN;
  const isScheduledFuture = ticket.bookingMode === 'advance' && Number.isFinite(startsMs) && startsMs > nowMs + 60_000;
  const radius = 23;
  const circ = 2 * Math.PI * radius;
  const strokeDashoffset = circ - (countdown.pct / 100) * circ;
  const qrPayload = buildTicketQrPayload(ticket);
  const validUntilTime = new Date(ticket.validUntil).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const validUntilDate = new Date(ticket.validUntil).toLocaleDateString(isAr ? 'ar-AE' : 'en-GB', {
    day: '2-digit',
    month: 'short',
  });
  const startsTime = isScheduledFuture
    ? new Date(startsMs).toLocaleTimeString(isAr ? 'ar-AE' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className={`relative rounded-[26px] bg-white dark:bg-slate-900 border shadow-sm overflow-visible ${
        countdown.expired
          ? 'border-rose-400/90 dark:border-rose-800 ring-1 ring-rose-500/20'
          : 'border-slate-200/80 dark:border-slate-800'
      }`}
    >
      {/* Top Header Strip — Crimson when Expired, Slate/Emerald when Active */}
      <div
        className={`rounded-t-[25px] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 ${
          countdown.expired
            ? 'bg-gradient-to-r from-rose-700 via-rose-600 to-red-700'
            : 'bg-slate-900 dark:bg-slate-950'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div
            className={`flex items-center gap-2 text-[11px] font-semibold ${
              countdown.expired ? 'text-rose-100' : 'text-emerald-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {countdown.expired
                ? isAr
                  ? 'تذكرة موقف منتهية الصلاحية — يرجى التجديد'
                  : 'EXPIRED TICKET · Action Required'
                : isAr
                  ? 'تذكرة موقف رقمية معتمدة'
                  : 'Saeed ParkPay · Parking Ticket'}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs text-white/85">
            <span className="font-bold text-white">{ticket.referenceCode}</span>
            <span aria-hidden="true">·</span>
            <span>{zone?.code || ticket.zoneId}</span>
            {ticket.bayCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className={countdown.expired ? 'text-rose-100 font-bold' : 'text-emerald-300 font-bold'}>
                  Bay {ticket.bayCode}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Circular Live Countdown / Expired Indicator */}
        <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
          <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
            <circle
              cx="28"
              cy="28"
              r={radius}
              stroke="currentColor"
              strokeWidth="4.5"
              fill="none"
              className={countdown.expired ? 'text-rose-900/60' : 'text-slate-700'}
            />
            <circle
              cx="28"
              cy="28"
              r={radius}
              stroke={countdown.expired ? '#FECDD3' : '#4A9F72'}
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circ}
              strokeDashoffset={countdown.expired ? 0 : strokeDashoffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
            <span className="text-[8.5px] font-mono font-extrabold tabular-nums text-white">
              {countdown.expired ? (isAr ? 'منتهية' : 'EXPIRED') : countdown.label}
            </span>
            {countdown.expired && countdown.overdueLabel && (
              <span className="text-[8px] font-mono font-bold text-rose-100">
                {countdown.overdueLabel}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Upper Ticket Body: Plate, Zone & Expiry */}
      <div className="px-4 sm:px-5 pt-4 pb-3 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <UaeLicensePlate plate={ticket.plate} size="sm" />
          <div className="text-end">
            <div className="text-[10px] text-slate-400 font-medium">
              {isAr ? 'صالحة حتى' : 'Valid Until'}
            </div>
            <div className="text-xs sm:text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {validUntilTime} · {validUntilDate}
            </div>
            {typeof ticket.amountAed === 'number' && ticket.amountAed > 0 && (
              <div className="text-[11px] font-mono font-extrabold text-[#4A9F72] dark:text-emerald-400 mt-0.5 tabular-nums">
                {isAr ? `المدفوع: ${ticket.amountAed.toFixed(2)} درهم` : `Paid: AED ${ticket.amountAed.toFixed(2)}`}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs pt-1">
          <div className="min-w-0">
            <div className="text-[10px] text-slate-400">{isAr ? 'المنطقة' : 'Zone Location'}</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-[#4A9F72] shrink-0" />
              <span className="truncate">{zone?.name || ticket.zoneName || ticket.zoneId}</span>
            </div>
          </div>
          <div className="text-end">
            <div className="text-[10px] text-slate-400">{isAr ? 'حالة التذكرة' : 'Ticket Status'}</div>
            <div
              className={`font-bold mt-0.5 ${
                countdown.expired ? 'text-rose-600 dark:text-rose-400' : 'text-[#4A9F72]'
              }`}
            >
              {countdown.expired
                ? isAr
                  ? `تذكرة منتهية (${countdown.overdueLabel || 'الآن'})`
                  : `Expired Ticket (${countdown.overdueLabel || 'Overtime'})`
                : isScheduledFuture && startsTime
                  ? isAr ? `محجوز مسبقاً · ${startsTime}` : `Reserved · Starts ${startsTime}`
                  : ticket.statusLabel || (isAr ? 'سارية · محمي عبر الروبوت وANPR' : 'Active · RMS & ANPR Protected')}
            </div>
          </div>
        </div>
      </div>

      {/* True Ticket Perforation Divider with Semicircular Side Cutout Notches */}
      <div className="relative flex items-center h-6">
        <div
          className={`w-6 h-6 rounded-full ${notchBgClass} border-e border-slate-200/80 dark:border-slate-800 -ms-3 shrink-0 z-10`}
        />
        <div className="flex-1 border-t-2 border-dashed border-slate-200 dark:border-slate-700 mx-1.5" />
        <div
          className={`w-6 h-6 rounded-full ${notchBgClass} border-s border-slate-200/80 dark:border-slate-800 -me-3 shrink-0 z-10`}
        />
      </div>

      {/* Lower Ticket Stub: Scannable QR Code + Verification Info + Quick Actions */}
      <div className="px-4 sm:px-5 pt-2 pb-4 space-y-3.5">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => onOpenQrModal?.(ticket)}
            className="p-2 rounded-2xl bg-white border border-slate-200 shadow-2xs shrink-0 cursor-pointer hover:border-[#4A9F72] transition-colors group"
            aria-label={isAr ? 'عرض رمز QR مكبر' : 'Enlarge Ticket QR Code'}
          >
            <QRCodeSVG
              value={qrPayload}
              size={76}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
              includeMargin={false}
            />
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <QrCode className="w-3.5 h-3.5 text-[#4A9F72] shrink-0" />
              <span>{isAr ? 'رمز الدخول والفحص الذكي' : 'QR Gate & Inspector Pass'}</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {isAr
                ? 'امسح الرمز عند بوابات الدخول أو أثناء التفتيش الميداني.'
                : 'Scan at automated entry barriers or present for mobile ANPR inspection.'}
            </p>
            <button
              type="button"
              onClick={() => onOpenQrModal?.(ticket)}
              className="text-[11px] font-semibold text-[#4A9F72] hover:underline cursor-pointer"
            >
              {isAr ? 'تكبير التذكرة والرمز' : 'Tap QR to open full pass →'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pt-1">
          <a
            href={googleDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3.5 rounded-xl bg-[#EAF5EF] dark:bg-emerald-950/50 text-[#3B8B61] dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#4A9F72] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Navigation className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'الملاحة' : 'Navigate'}</span>
          </a>

          {(onExtend30m || onExtend60m || onCheckout) && (
            <div className="flex-1 grid grid-cols-3 gap-1.5 min-w-[200px]">
              {onExtend30m && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onExtend30m}
                  className="min-h-[44px] px-2 rounded-xl bg-[#F4F6F5] dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  +30m
                </button>
              )}
              {onExtend60m && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onExtend60m}
                  className="min-h-[44px] px-2 rounded-xl bg-[#4A9F72] hover:bg-[#3B8B61] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  +1h
                </button>
              )}
              {onCheckout && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCheckout}
                  className="min-h-[44px] px-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isAr ? 'مغادرة' : 'Leave'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TicketQrModal({
  ticket,
  zone,
  isAr,
  onClose,
}: {
  ticket: ParkingTicketData;
  zone?: ParkingZone;
  isAr: boolean;
  onClose: () => void;
}) {
  const qrPayload = buildTicketQrPayload(ticket);
  const validUntilStr = new Date(ticket.validUntil).toLocaleString(isAr ? 'ar-AE' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-[32px] sm:rounded-[32px] bg-[#F4F6F5] dark:bg-slate-950 p-4 sm:p-5 shadow-2xl"
      >
        {/* Full Ticket Sheet inside Modal */}
        <div className="rounded-[26px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-visible shadow-sm">
          <div className="rounded-t-[25px] bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-emerald-400">
                {isAr ? 'تذكرة وقوف رقمية' : 'SAEED PARKPAY TICKET'}
              </div>
              <div className="font-mono text-sm font-bold mt-0.5">{ticket.referenceCode}</div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close ticket modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <UaeLicensePlate plate={ticket.plate} size="sm" />
              {typeof ticket.amountAed === 'number' && (
                <div className="text-end">
                  <div className="text-[10px] text-slate-400">{isAr ? 'المدفوع' : 'Paid'}</div>
                  <div className="text-sm font-mono font-bold text-[#4A9F72]">
                    {ticket.amountAed.toFixed(2)} AED
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-[10px] text-slate-400">{isAr ? 'المنطقة والموقف' : 'Zone & Bay'}</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {zone?.code || ticket.zoneId}
                  {ticket.bayCode ? ` · Bay ${ticket.bayCode}` : ''}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {zone?.name || ticket.zoneName}
                </div>
              </div>
              <div className="text-end">
                <div className="text-[10px] text-slate-400">{isAr ? 'الانتهاء' : 'Valid Until'}</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums flex items-center justify-end gap-1">
                  <Clock className="w-3 h-3 text-[#4A9F72]" />
                  <span>{validUntilStr}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Perforated Cutouts */}
          <div className="relative flex items-center h-6">
            <div className="w-6 h-6 rounded-full bg-[#F4F6F5] dark:bg-slate-950 -ms-3 shrink-0 z-10" />
            <div className="flex-1 border-t-2 border-dashed border-slate-200 dark:border-slate-700 mx-1.5" />
            <div className="w-6 h-6 rounded-full bg-[#F4F6F5] dark:bg-slate-950 -me-3 shrink-0 z-10" />
          </div>

          {/* Enlarged Scannable QR Code */}
          <div className="px-5 pt-3 pb-6 flex flex-col items-center text-center space-y-3">
            <div className="p-3.5 rounded-3xl bg-white border border-slate-200 shadow-xs">
              <QRCodeSVG
                value={qrPayload}
                size={176}
                level="H"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
                includeMargin={false}
              />
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs font-bold tracking-wider text-slate-800 dark:text-slate-100">
                {ticket.referenceCode} · {ticket.plate}
              </div>
              <p className="text-[11px] text-slate-500 max-w-[230px]">
                {isAr
                  ? 'وجّه رمز الاستجابة السريعة لقارئ البوابة أو جهاز مفتش مواقف.'
                  : 'Present this QR ticket at automated gates or for parking patrol verification.'}
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
