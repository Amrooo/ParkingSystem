import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  CreditCard,
  MapPin,
  Navigation,
  Receipt,
  ScanLine,
  ShieldCheck,
  Wifi,
  Wrench,
} from 'lucide-react';
import gulfManSmartParkingImg from '../assets/images/gulf_man_parking_dimplate_1797881560121.jpg';

interface WalkthroughSceneProps {
  step: number;
  isAr: boolean;
  darkMode: boolean;
}

/**
 * Custom animated architectural visual scenes representing the three pillars of
 * the SAAED Smart Parking Customer App:
 *  0 — Gulf driver booking smart parking beside white SUV
 *  1 — Cashless ParkPay wallet & digital permits
 *  2 — Parked vehicle pin, receipts & 24/7 roadside care
 */
export const WalkthroughScene: React.FC<WalkthroughSceneProps> = ({ step, isAr }) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  if (step === 0) {
    return (
      <div className="relative w-full max-w-[400px] sm:max-w-[500px] h-[270px] sm:h-[335px] mx-auto flex items-center justify-center select-none pointer-events-none">
        {/* Subtle ambient atmospheric glow behind subject so it melts into the sky canvas */}
        <div
          aria-hidden="true"
          className="absolute inset-x-6 inset-y-8 rounded-full bg-gradient-to-tr from-[#0054A6]/18 via-sky-300/12 to-white/10 dark:to-sky-500/8 blur-3xl"
        />

        {/* Frameless edge-dissolved editorial photo of Gulf man booking parking beside his white SUV */}
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full h-full"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 72% 72% at 50% 47%, rgba(0,0,0,1) 44%, rgba(0,0,0,0.68) 68%, rgba(0,0,0,0.18) 86%, transparent 100%), linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.75) 14%, rgba(0,0,0,1) 28%, rgba(0,0,0,1) 66%, rgba(0,0,0,0.4) 86%, transparent 100%)',
            WebkitMaskComposite: 'source-in',
            maskImage:
              'radial-gradient(ellipse 72% 72% at 50% 47%, rgba(0,0,0,1) 44%, rgba(0,0,0,0.68) 68%, rgba(0,0,0,0.18) 86%, transparent 100%), linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.75) 14%, rgba(0,0,0,1) 28%, rgba(0,0,0,1) 66%, rgba(0,0,0,0.4) 86%, transparent 100%)',
            maskComposite: 'intersect',
          }}
        >
          {!heroImgFailed ? (
            <img
              src={gulfManSmartParkingImg}
              alt={
                isAr
                  ? 'رجل خليجي يحجز موقفاً ذكياً بهاتفه بجانب سيارته البيضاء'
                  : 'Emirati driver booking smart parking on his phone beside a white SUV'
              }
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-[50%_20%]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#0054A6] dark:text-sky-300">
              <ScanLine className="w-12 h-12 opacity-60" />
            </div>
          )}
        </motion.div>

        {/* Subtle floating P beacon hovering in open air */}
        <motion.div
          initial={{ y: -10, opacity: 0, scale: 0.86 }}
          animate={{ y: [0, -4, 0], opacity: 1, scale: 1 }}
          transition={{
            opacity: { duration: 0.4, delay: 0.18 },
            scale: { type: 'spring', stiffness: 250, damping: 20, delay: 0.18 },
            y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="absolute top-[10%] end-[8%] sm:end-[10%] w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#0054A6] text-white ring-2 ring-white/80 shadow-[0_10px_24px_-6px_rgba(0,84,166,0.4)] flex items-center justify-center"
        >
          <span className="text-lg sm:text-xl font-black leading-none">P</span>
        </motion.div>

        {/* Compact floating booking confirmation pill anchored softly near the lower fade */}
        <motion.div
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="absolute bottom-[5%] left-1/2 -translate-x-1/2 flex items-center gap-2.5 rounded-2xl bg-white/88 dark:bg-slate-900/86 backdrop-blur-xl border border-white/90 dark:border-slate-700/75 px-3.5 py-2 shadow-[0_12px_28px_rgba(11,34,57,0.14)] whitespace-nowrap"
        >
          <div className="w-6.5 h-6.5 rounded-xl bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
          <div className="text-start leading-tight">
            <div className="text-[11px] font-extrabold text-[#0F2942] dark:text-white">
              {isAr ? 'تم الحجز · موقف 67' : 'Bay 67 · Booked'}
            </div>
            <div className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'تذكرة رقمية فورية' : 'Instant mobile ticket'}
            </div>
          </div>
          <span className="ms-1.5 ps-2.5 border-s border-slate-200/80 dark:border-slate-700/80 inline-flex items-center gap-1 font-mono text-[10.5px] font-extrabold text-[#0054A6] dark:text-sky-300 tabular-nums">
            <Navigation className="w-3 h-3" />
            {isAr ? 'ساعتان' : '2h'}
          </span>
        </motion.div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="relative w-full max-w-[340px] sm:max-w-[400px] h-[250px] sm:h-[290px] mx-auto flex items-center justify-center select-none pointer-events-none">
        {/* Background geometric rounded arch & orbit ring */}
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 22 }}
          className="absolute w-[210px] h-[210px] sm:w-[238px] sm:h-[238px] rounded-[42px] rotate-12 bg-gradient-to-br from-[#0054A6]/18 via-sky-400/10 to-emerald-400/16 border border-white/35 dark:border-slate-600/35"
        />
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
          className="absolute w-[238px] h-[238px] sm:w-[266px] sm:h-[266px] rounded-full border border-dashed border-sky-400/35"
        />

        {/* Back layered digital permit pass */}
        <motion.div
          initial={{ opacity: 0, x: -30, rotate: -14 }}
          animate={{ opacity: 1, x: -16, y: -14, rotate: -8 }}
          transition={{ type: 'spring', stiffness: 200, damping: 22, delay: 0.08 }}
          className="absolute w-[220px] sm:w-[248px] h-[136px] sm:h-[148px] rounded-[24px] bg-[#065F46] ring-1 ring-inset ring-white/15 shadow-[0_18px_40px_rgba(15,41,66,0.24)] p-4 flex flex-col justify-between text-white"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold tracking-wide text-emerald-100">
              {isAr ? 'تصريح رقمي' : 'Digital Permit'}
            </span>
            <ShieldCheck className="w-4.5 h-4.5 text-emerald-200" />
          </div>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[10px] text-emerald-100/80">
                {isAr ? 'الحالة' : 'Status'}
              </div>
              <div className="text-sm font-extrabold tracking-tight">
                {isAr ? 'فعّال · تجديد تلقائي' : 'Active · Auto-Renew'}
              </div>
            </div>
            <div className="font-mono text-xs font-bold text-emerald-100/90">RES-01</div>
          </div>
        </motion.div>

        {/* Primary angled ParkPay contactless wallet card */}
        <motion.div
          initial={{ opacity: 0, y: 24, rotate: 10, scale: 0.92 }}
          animate={{ opacity: 1, y: [10, 4, 10], x: 12, rotate: 3, scale: 1 }}
          transition={{
            opacity: { duration: 0.4, delay: 0.14 },
            scale: { type: 'spring', stiffness: 210, damping: 20, delay: 0.14 },
            rotate: { type: 'spring', stiffness: 200, damping: 22, delay: 0.14 },
            y: { duration: 4.2, repeat: Infinity, ease: 'easeInOut', delay: 0.2 },
          }}
          className="relative z-10 w-[238px] sm:w-[266px] h-[146px] sm:h-[160px] rounded-[24px] bg-[#0B2239] ring-1 ring-inset ring-white/15 shadow-[0_24px_52px_rgba(11,34,57,0.34)] p-4.5 flex flex-col justify-between text-white overflow-hidden"
        >
          {/* Subtle diagonal sheen band */}
          <div
            aria-hidden="true"
            className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/12 blur-xl"
          />
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-white" />
              </div>
              <span className="text-xs font-extrabold tracking-tight">ParkPay Wallet</span>
            </div>
            <Wifi className="w-4 h-4 rotate-90 text-sky-200" />
          </div>

          <div className="relative space-y-0.5">
            <div className="text-[10.5px] font-medium text-sky-100/80">
              {isAr ? 'الرصيد المتاح' : 'Available Balance'}
            </div>
            <div className="text-2xl font-extrabold font-mono tabular-nums tracking-tight">
              AED 470.50
            </div>
          </div>

          <div className="relative flex items-center justify-between text-[10.5px] text-sky-100/85 font-semibold">
            <span>{isAr ? 'شحن تلقائي ذكي' : 'Smart Auto Top-Up'}</span>
            <span className="font-mono">•••• 8841</span>
          </div>
        </motion.div>

        {/* Clean confirmation badge */}
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1, y: [0, -3, 0] }}
          transition={{
            scale: { type: 'spring', stiffness: 260, damping: 18, delay: 0.35 },
            opacity: { duration: 0.3, delay: 0.35 },
            y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="absolute bottom-[10%] left-[8%] sm:left-[9%] z-20 rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border border-white/95 dark:border-slate-700/80 px-3 py-2 shadow-[0_12px_28px_rgba(15,41,66,0.16)] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="text-[11px] font-extrabold text-[#0F2942] dark:text-white whitespace-nowrap">
            {isAr ? 'دفع بلا تلامس' : 'Tap · Paid in 1s'}
          </span>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-[340px] sm:max-w-[400px] h-[250px] sm:h-[290px] mx-auto flex items-center justify-center select-none pointer-events-none">
      {/* Concentric city map radar disc */}
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 180, damping: 22 }}
        className="relative w-[228px] h-[228px] sm:w-[258px] sm:h-[258px] rounded-full bg-white/60 dark:bg-slate-900/55 backdrop-blur-md border border-white/75 dark:border-slate-700/60 shadow-[0_22px_50px_rgba(15,41,66,0.16)] overflow-hidden flex items-center justify-center"
      >
        {/* Minimalist street contour lines */}
        <svg viewBox="0 0 260 260" className="absolute inset-0 w-full h-full">
          <path d="M 0 110 Q 90 120 130 130 T 260 100" fill="none" stroke="rgba(100,116,139,0.22)" strokeWidth="10" />
          <path d="M 105 0 Q 115 90 130 130 T 158 260" fill="none" stroke="rgba(100,116,139,0.22)" strokeWidth="10" />
          <circle cx="130" cy="130" r="56" fill="none" stroke="rgba(2,132,199,0.22)" strokeWidth="1.2" strokeDasharray="5 5" />
          <circle cx="130" cy="130" r="94" fill="none" stroke="rgba(2,132,199,0.14)" strokeWidth="1.2" />
        </svg>

        {/* Expanding calm location halo */}
        <motion.div
          animate={{ scale: [0.65, 1.55], opacity: [0.55, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeOut' }}
          className="absolute w-24 h-24 rounded-full bg-sky-400/35"
        />
        <motion.div
          animate={{ scale: [0.55, 1.35], opacity: [0.45, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeOut', delay: 1.1 }}
          className="absolute w-24 h-24 rounded-full bg-[#0054A6]/25"
        />

        {/* Center anchor GPS marker */}
        <motion.div
          initial={{ y: -20, scale: 0.78, opacity: 0 }}
          animate={{ y: [0, -5, 0], scale: 1, opacity: 1 }}
          transition={{
            opacity: { duration: 0.35, delay: 0.1 },
            scale: { type: 'spring', stiffness: 260, damping: 18, delay: 0.1 },
            y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="relative z-10 w-16 h-16 rounded-[22px] bg-[#0054A6] text-white shadow-[0_14px_30px_-6px_rgba(0,84,166,0.42)] ring-2 ring-white/85 flex items-center justify-center"
        >
          <MapPin className="w-8 h-8" />
        </motion.div>
      </motion.div>

      {/* Orbiting support & receipt feature nodes */}
      <motion.div
        initial={{ x: -20, opacity: 0 }}
        animate={{ x: 0, opacity: 1, y: [0, -4, 0] }}
        transition={{
          x: { duration: 0.5, delay: 0.22 },
          opacity: { duration: 0.5, delay: 0.22 },
          y: { duration: 3.8, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="absolute top-[16%] left-[6%] sm:left-[7%] rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border border-white/95 dark:border-slate-700/80 px-3 py-2.5 shadow-[0_12px_28px_rgba(15,41,66,0.14)] flex items-center gap-2.5"
      >
        <div className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Wrench className="w-4 h-4" />
        </div>
        <div className="text-start leading-tight">
          <div className="text-[11px] font-extrabold text-[#0F2942] dark:text-white whitespace-nowrap">
            {isAr ? 'مساعدة الطريق' : 'Roadside Care'}
          </div>
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {isAr ? 'متوفرة 24/7' : '24/7 Dispatch'}
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ x: 20, opacity: 0 }}
        animate={{ x: 0, opacity: 1, y: [0, 4, 0] }}
        transition={{
          x: { duration: 0.5, delay: 0.32 },
          opacity: { duration: 0.5, delay: 0.32 },
          y: { duration: 4.1, repeat: Infinity, ease: 'easeInOut', delay: 0.3 },
        }}
        className="absolute bottom-[14%] right-[6%] sm:right-[7%] rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border border-white/95 dark:border-slate-700/80 px-3 py-2.5 shadow-[0_12px_28px_rgba(15,41,66,0.14)] flex items-center gap-2.5"
      >
        <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <Receipt className="w-4 h-4" />
        </div>
        <div className="text-start leading-tight">
          <div className="text-[11px] font-extrabold text-[#0F2942] dark:text-white whitespace-nowrap">
            {isAr ? 'إيصالات ومخالفات' : 'Receipts & Fines'}
          </div>
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {isAr ? 'متابعة فورية' : 'All in one place'}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
