import React from 'react';
import { motion } from 'motion/react';

/**
 * Cinematic animated vector-video intro for SAAED Smart Parking Customer Walkthrough.
 * Runs at 60fps with zero external video buffering — illustrates Arrive -> ANPR Scan -> Instant ParkPay.
 */
export function SaaedCinematicIntro({
  step = 0,
  isAr = false,
}: {
  step?: number;
  isAr?: boolean;
}) {
  return (
    <div className="relative w-full h-[215px] sm:h-[235px] rounded-[26px] overflow-hidden bg-gradient-to-b from-[#071A30] via-[#0B325E] to-[#0054A6] border border-sky-300/20 shadow-[0_18px_40px_rgba(0,84,166,0.28)] select-none">
      {/* Ambient Animated Horizon Glow */}
      <motion.div
        animate={{ opacity: [0.35, 0.65, 0.35], scale: [1, 1.08, 1] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-sky-400/30 blur-3xl"
      />

      {/* Parallax UAE Skyline Silhouette */}
      <motion.svg
        viewBox="0 0 420 130"
        fill="none"
        className="absolute inset-x-0 bottom-[62px] w-full h-[115px] opacity-35"
        animate={{ x: [0, -10, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden="true"
      >
        <path
          d="M0 130V92H22V74H38V92H54V58H72V92H92V66H112V92H134V42L141 18L148 42V92H172V68H192V92H214V52H236V92H256V70H278V92H300V46H320V92H344V62H366V92H390V76H420V130H0Z"
          fill="#7DD3FC"
          fillOpacity="0.45"
        />
      </motion.svg>

      {/* Live Video-Style Status Pill */}
      <div className="absolute top-3 start-3.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/12 backdrop-blur-md border border-white/20 text-[10px] font-extrabold text-sky-100 tracking-wide">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <span>
          {step === 0
            ? isAr
              ? 'مواقف ساعد الذكية · خريطة حية'
              : 'SAAED SMART PARKING · LIVE MAP'
            : step === 1
              ? isAr
                ? 'دفع لا تلامسي · بارك باي'
                : 'CONTACTLESS PARKPAY · AUTO-PASS'
              : isAr
                ? 'هوية رقمية · عائلتي والأمان'
                : 'UAE PASS · FAMILY & SUPPORT'}
        </span>
      </div>

      {/* Animated Glowing Blue "P" Sign on Right */}
      <motion.div
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-10 end-6 z-10 flex flex-col items-center"
      >
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] via-[#0054A6] to-[#0B2239] border-2 border-white/90 shadow-[0_8px_24px_rgba(56,189,248,0.55)] flex items-center justify-center text-white font-black text-2xl">
          P
        </div>
        <div className="w-1 h-8 bg-gradient-to-b from-white/90 to-sky-300/30 rounded-full" />
        <motion.div
          animate={{ scale: [0.85, 1.45, 0.85], opacity: [0.7, 0.15, 0.7] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
          className="w-5 h-2 rounded-full bg-sky-300/70 -mt-1"
        />
      </motion.div>

      {/* Road & Glowing Smart Bay */}
      <div className="absolute inset-x-0 bottom-0 h-[68px] bg-gradient-to-b from-[#081A2E] to-[#040D18] border-t border-sky-400/25">
        {/* Moving Road Dashes */}
        <motion.div
          animate={{ x: [0, -44] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
          className="absolute top-3 inset-x-0 flex items-center gap-6 px-4 opacity-35"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <span key={i} className="w-6 h-1 rounded-full bg-sky-200 shrink-0" />
          ))}
        </motion.div>

        {/* Illuminated Smart Parking Bay Outline */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-44 h-10 rounded-xl border-2 border-dashed border-sky-400/60 bg-sky-400/10" />
      </div>

      {/* Gliding Animated Smart Car Entering the Bay */}
      <motion.div
        key={`car-scene-${step}`}
        initial={{ x: -130, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 90, damping: 16 }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10"
      >
        {/* Sweeping ANPR Scan Beam */}
        <motion.div
          animate={{ x: [-48, 48, -48], opacity: [0.15, 0.85, 0.15] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-10 h-20 bg-gradient-to-b from-sky-300/0 via-sky-300/45 to-emerald-300/10 blur-xs"
        />

        {/* Sleek Vector Car */}
        <svg viewBox="0 0 150 56" fill="none" className="w-[146px] h-[54px] drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]">
          <defs>
            <linearGradient id="intro-car-body" x1="12" y1="16" x2="138" y2="46" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.6" stopColor="#DBEAFE" />
              <stop offset="1" stopColor="#93C5FD" />
            </linearGradient>
            <linearGradient id="intro-car-glass" x1="40" y1="10" x2="108" y2="26" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0B2239" />
              <stop offset="1" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <path d="M32 27L46 12.5C49.5 9 54.5 7 59.5 7H94C100.5 7 106.5 10 110.5 15L120 27H32Z" fill="url(#intro-car-glass)" />
          <path d="M12 31C12 25.5 16.5 22 22 22H127C134.5 22 140 27 140 34V39C140 42 137.5 44 134.5 44H17.5C14.5 44 12 42 12 39V31Z" fill="url(#intro-car-body)" />
          <rect x="122" y="29" width="14" height="4" rx="2" fill="#FEF08A" />
          <rect x="14" y="29.5" width="9" height="3.5" rx="1.75" fill="#F43F5E" />
          <circle cx="40" cy="43" r="9.5" fill="#0F172A" stroke="#E0F2FE" strokeWidth="2.5" />
          <circle cx="40" cy="43" r="3.5" fill="#38BDF8" />
          <circle cx="112" cy="43" r="9.5" fill="#0F172A" stroke="#E0F2FE" strokeWidth="2.5" />
          <circle cx="112" cy="43" r="3.5" fill="#38BDF8" />
        </svg>

        {/* Floating Instant Confirmation Chip */}
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.45, duration: 0.4 }}
          className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-emerald-500/95 text-white text-[10px] font-extrabold shadow-md border border-white/40"
        >
          {step === 0
            ? isAr
              ? '✓ موقف متاح · تم التحديد'
              : '✓ Bay Available · Pinned'
            : step === 1
              ? isAr
                ? '✓ تم الدفع تلقائياً · SAAED'
                : '✓ Paid Automatically · SAAED'
              : isAr
                ? '✓ محمي ومتصل 24/7'
                : '✓ Protected & Connected 24/7'}
        </motion.div>
      </motion.div>
    </div>
  );
}
