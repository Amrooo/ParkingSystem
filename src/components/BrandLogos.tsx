import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';

import {
  aerialPlazaMap,
  anprCameraFeedA,
  anprCameraFeedB,
  heroParkingBanner,
  iconAnprPng,
  iconPmsPng,
  iconRobotPng,
  mobilePatrolVehicle,
  robotPatrolFeed,
  saaedOfficialLogo,
} from '../assets/media';

const SAAED_OFFICIAL_LOGO = saaedOfficialLogo;

export const PHOTO_PMS = aerialPlazaMap;
export const PHOTO_RMS = robotPatrolFeed;
export const PHOTO_VMS = anprCameraFeedA;
export const PHOTO_ANPR = mobilePatrolVehicle;
export const ICON_PMS_PNG = iconPmsPng;
export const ICON_ROBOT_PNG = iconRobotPng;
export const ICON_ANPR_PNG = iconAnprPng;

export function SaaedLogo({
  className = 'h-9',
  tone = 'auto',
}: {
  className?: string;
  tone?: 'auto' | 'brand' | 'white';
  showSubtitle?: boolean;
  subtitleText?: string;
}) {
  const toneClass =
    tone === 'white'
      ? 'brightness-0 invert'
      : tone === 'auto'
        ? 'dark:brightness-0 dark:invert'
        : '';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <img
        src={SAAED_OFFICIAL_LOGO}
        alt="SAAED ساعد"
        className={`${className} w-auto object-contain shrink-0 transition-[filter] duration-200 ${toneClass}`}
      />
    </div>
  );
}

/**
 * Custom Meaningful Vector & Transparent Photo Emblem Icons for Left Navigation Square Tiles
 */
export function NavMeaningIcon({
  code,
  isActive,
}: {
  code: 'PMS' | 'RMS' | 'VMS' | 'ANPR' | 'HUB' | 'KPI' | 'BIL' | 'CFG';
  isActive: boolean;
}) {
  const inactiveStroke = 'currentColor';
  const inactiveFill = 'rgba(148,163,184,0.16)';

  if (code === 'PMS') {
    // Transparent Blue & White Smart Parking Sign Cutout Icon
    return (
      <img
        src={ICON_PMS_PNG}
        alt="Parking Management (PMS)"
        className={`w-9 h-9 object-contain transition-all duration-300 ${
          isActive
            ? 'scale-105 drop-shadow-[0_2px_4px_rgba(0,84,166,0.28)]'
            : 'grayscale opacity-75 group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-105'
        }`}
      />
    );
  }

  if (code === 'RMS') {
    // Real Lynx Quadruped Robot Cutout Icon
    return (
      <img
        src={ICON_ROBOT_PNG}
        alt="RMS Patrol Robot"
        className={`w-9 h-9 object-contain transition-all duration-300 ${
          isActive
            ? 'scale-105 drop-shadow-[0_2px_4px_rgba(5,150,105,0.28)]'
            : 'grayscale opacity-75 group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-105'
        }`}
      />
    );
  }

  if (code === 'VMS') {
    // Real ANPR Smart Camera Cutout Icon for Cameras & ANPR
    return (
      <img
        src={ICON_ANPR_PNG}
        alt="Cameras & ANPR"
        className={`w-8 h-8 object-contain transition-all duration-300 ${
          isActive
            ? 'scale-105 drop-shadow-[0_2px_4px_rgba(37,99,235,0.28)]'
            : 'grayscale opacity-75 group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-105'
        }`}
      />
    );
  }

  if (code === 'ANPR') {
    // UAE License Plate Number & Scan Emblem for Inspection Cases
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
        {/* UAE License Plate Frame */}
        <rect
          x="4.5"
          y="11"
          width="27"
          height="14"
          rx="3.5"
          fill={isActive ? '#FFFFFF' : inactiveFill}
          stroke={isActive ? '#0F172A' : inactiveStroke}
          strokeWidth="1.8"
        />
        {/* Abu Dhabi Red Plate Band */}
        <rect
          x="6.5"
          y="13"
          width="7"
          height="10"
          rx="1.5"
          fill={isActive ? '#E11D48' : inactiveStroke}
          opacity={isActive ? 1 : 0.45}
        />
        {/* Plate Digits */}
        <path
          d="M17 16h10M17 20h7"
          stroke={isActive ? '#0F172A' : inactiveStroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* ANPR Scan Brackets */}
        <path
          d="M3 7.5h30M3 28.5h30"
          stroke={isActive ? '#E11D48' : inactiveStroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  if (code === 'HUB') {
    // Connected Ecosystem Hub Nodes Emblem
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
        <line x1="18" y1="18" x2="9" y2="10" stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.8" />
        <line x1="18" y1="18" x2="27" y2="10" stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.8" />
        <line x1="18" y1="18" x2="9" y2="26" stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.8" />
        <line x1="18" y1="18" x2="27" y2="26" stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.8" />
        <circle cx="18" cy="18" r="5" fill={isActive ? '#EDE9FE' : inactiveFill} stroke={isActive ? '#6D28D9' : inactiveStroke} strokeWidth="1.8" />
        <circle cx="9" cy="10" r="3" fill={isActive ? '#DDD6FE' : inactiveFill} stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.7" />
        <circle cx="27" cy="10" r="3" fill={isActive ? '#DDD6FE' : inactiveFill} stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.7" />
        <circle cx="9" cy="26" r="3" fill={isActive ? '#DDD6FE' : inactiveFill} stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.7" />
        <circle cx="27" cy="26" r="3" fill={isActive ? '#DDD6FE' : inactiveFill} stroke={isActive ? '#7C3AED' : inactiveStroke} strokeWidth="1.7" />
      </svg>
    );
  }

  if (code === 'BIL') {
    // Permits, Passes & Citations Settlement Emblem
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
        <rect
          x="6"
          y="7"
          width="24"
          height="22"
          rx="4"
          fill={isActive ? '#CCFBF1' : inactiveFill}
          stroke={isActive ? '#0D9488' : inactiveStroke}
          strokeWidth="1.8"
        />
        <path
          d="M11 13h14M11 18h9M11 23h6"
          stroke={isActive ? '#0F766E' : inactiveStroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle
          cx="24.5"
          cy="22.5"
          r="3.5"
          fill={isActive ? '#10B981' : inactiveFill}
          stroke={isActive ? '#065F46' : inactiveStroke}
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  if (code === 'CFG') {
    // Configurator Sliders Emblem
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
        <path
          d="M7 11h22M7 18h22M7 25h22"
          stroke={isActive ? '#0F766E' : inactiveStroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle
          cx="13"
          cy="11"
          r="3"
          fill={isActive ? '#0284C7' : '#FFFFFF'}
          stroke={isActive ? '#0369A1' : inactiveStroke}
          strokeWidth="1.8"
        />
        <circle
          cx="23"
          cy="18"
          r="3"
          fill={isActive ? '#10B981' : '#FFFFFF'}
          stroke={isActive ? '#047857' : inactiveStroke}
          strokeWidth="1.8"
        />
        <circle
          cx="15"
          cy="25"
          r="3"
          fill={isActive ? '#0D9488' : '#FFFFFF'}
          stroke={isActive ? '#0F766E' : inactiveStroke}
          strokeWidth="1.8"
        />
      </svg>
    );
  }

  // KPI / Analytics Equalizer Bars Emblem
  return (
    <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
      <rect x="6" y="19" width="4.5" height="10" rx="2" fill={isActive ? '#F59E0B' : inactiveStroke} opacity={isActive ? 1 : 0.6} />
      <rect x="13" y="13" width="4.5" height="16" rx="2" fill={isActive ? '#EA580C' : inactiveStroke} />
      <rect x="20" y="16" width="4.5" height="13" rx="2" fill={isActive ? '#F59E0B' : inactiveStroke} opacity={isActive ? 1 : 0.6} />
      <rect x="27" y="8" width="4.5" height="21" rx="2" fill={isActive ? '#E11D48' : inactiveStroke} />
      <path
        d="M7 14l7-5 6 3 9-6"
        stroke={isActive ? '#0F172A' : inactiveStroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const PHOTO_HUB = anprCameraFeedB;
export const PHOTO_KPI = heroParkingBanner;

export function SubsystemEmblem({
  code,
  title,
  liveStat,
  badgeCount,
  isActive = false,
  compact = false,
  collapsed = false,
  onClick,
}: {
  code: 'PMS' | 'RMS' | 'VMS' | 'ANPR';
  title: string;
  subtitle?: string;
  liveStat?: string;
  badgeCount?: number;
  isActive?: boolean;
  compact?: boolean;
  collapsed?: boolean;
  onClick?: () => void;
}) {
  const cfg: Record<
    'PMS' | 'RMS' | 'VMS' | 'ANPR',
    {
      activeGradient: string;
      activeCardBg: string;
      tileGradient: string;
      accentText: string;
      badgeBg: string;
      badgeTextOnWhite: string;
    }
  > = {
    PMS: {
      activeGradient: 'bg-gradient-to-br from-[#0054A6] via-sky-400 to-cyan-500 shadow-sm shadow-[#0054A6]/20',
      activeCardBg: 'bg-gradient-to-r from-[#003F7F] via-[#0054A6] to-[#0284C7] border-sky-300/40 shadow-[0_8px_22px_rgba(0,84,166,0.38)]',
      tileGradient: 'bg-gradient-to-br from-[#0054A6] to-sky-400',
      accentText: 'text-[#0054A6] dark:text-sky-400',
      badgeBg: 'bg-[#0054A6] text-white',
      badgeTextOnWhite: 'bg-white text-[#003F7F]',
    },
    RMS: {
      activeGradient: 'bg-gradient-to-br from-emerald-500 via-teal-400 to-cyan-500 shadow-sm shadow-emerald-500/20',
      activeCardBg: 'bg-gradient-to-r from-[#065F46] via-[#059669] to-[#0D9488] border-emerald-300/40 shadow-[0_8px_22px_rgba(5,150,105,0.36)]',
      tileGradient: 'bg-gradient-to-br from-emerald-500 to-teal-400',
      accentText: 'text-emerald-600 dark:text-emerald-400',
      badgeBg: 'bg-emerald-600 text-white',
      badgeTextOnWhite: 'bg-white text-[#065F46]',
    },
    VMS: {
      activeGradient: 'bg-gradient-to-br from-blue-600 via-sky-400 to-indigo-500 shadow-sm shadow-blue-500/20',
      activeCardBg: 'bg-gradient-to-r from-[#1E40AF] via-[#2563EB] to-[#4F46E5] border-blue-300/40 shadow-[0_8px_22px_rgba(37,99,235,0.36)]',
      tileGradient: 'bg-gradient-to-br from-blue-600 to-sky-400',
      accentText: 'text-blue-600 dark:text-blue-400',
      badgeBg: 'bg-blue-600 text-white',
      badgeTextOnWhite: 'bg-white text-[#1E40AF]',
    },
    ANPR: {
      activeGradient: 'bg-gradient-to-br from-[#E11D48] via-rose-400 to-amber-500 shadow-sm shadow-rose-500/20',
      activeCardBg: 'bg-gradient-to-r from-[#9F1239] via-[#E11D48] to-[#F43F5E] border-rose-300/40 shadow-[0_8px_22px_rgba(225,29,72,0.36)]',
      tileGradient: 'bg-gradient-to-br from-[#E11D48] to-rose-400',
      accentText: 'text-rose-600 dark:text-rose-400',
      badgeBg: 'bg-rose-600 text-white',
      badgeTextOnWhite: 'bg-white text-[#9F1239]',
    },
  };

  const item = cfg[code];
  const inactiveBoxGradient =
    'bg-gradient-to-br from-slate-300/75 via-white/90 to-sky-300/60 dark:from-slate-700/75 dark:via-slate-800/70 dark:to-slate-700/75 hover:from-sky-400/70 hover:to-teal-400/60';
  const inactiveTileGradient =
    'bg-gradient-to-br from-slate-300/80 via-slate-200/70 to-slate-300/80 dark:from-slate-700 dark:to-slate-600';

  if (compact) {
    return (
      <motion.button
        type="button"
        title={collapsed ? `${title}${liveStat ? ` · ${liveStat}` : ''}` : undefined}
        whileTap={{ scale: 0.985 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onClick={onClick}
        className={`group relative w-full text-start flex items-center ${
          collapsed ? 'justify-center py-2.5 px-1.5' : 'gap-2.5 px-2.5 py-2.5 hover:translate-x-0.5 rtl:hover:-translate-x-0.5'
        } rounded-xl border transition-all duration-200 cursor-pointer ${
          isActive
            ? `${item.activeCardBg} text-white`
            : 'bg-white/75 hover:bg-white/95 dark:bg-slate-900/55 dark:hover:bg-slate-800/85 border-white/60 hover:border-white/90 dark:border-slate-800/75 dark:hover:border-slate-700'
        }`}
      >
        {isActive && !collapsed && (
          <span
            className="absolute start-0 top-2 bottom-2 w-[3.5px] rounded-e-full bg-white/90 shadow-[0_0_8px_rgba(255,255,255,0.65)]"
            aria-hidden="true"
          />
        )}

        {/* Crisp Ceramic Icon Tile */}
        <div
          className={`relative w-8 h-8 rounded-lg shrink-0 flex items-center justify-center border transition-all duration-200 ${
            isActive
              ? 'bg-white border-white/80 shadow-sm'
              : 'bg-slate-100/80 group-hover:bg-white dark:bg-slate-800/70 dark:group-hover:bg-slate-800 border-slate-200/70 dark:border-slate-700/60 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
          }`}
        >
          <div className="relative z-10 scale-[0.8]">
            <NavMeaningIcon code={code} isActive={isActive} />
          </div>

          <span
            className={`absolute -bottom-1 -end-1 z-20 px-1 py-0.2 rounded font-mono text-[7px] font-extrabold tracking-tight leading-tight transition-colors ${
              isActive
                ? `${item.badgeTextOnWhite} shadow-xs ring-1 ring-black/5`
                : 'bg-white/95 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            {code}
          </span>
          {collapsed && typeof badgeCount === 'number' && badgeCount > 0 && (
            <span className="absolute -top-1 -end-1 z-20 min-w-[15px] h-3.5 px-1 rounded-full bg-[#E11D48] text-white font-mono text-[8.5px] font-extrabold flex items-center justify-center shadow-2xs ring-1 ring-white/80">
              {badgeCount}
            </span>
          )}
        </div>

        {!collapsed && (
          <>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`text-[11.5px] font-bold truncate leading-tight transition-colors duration-200 ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-800 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white'
                  }`}
                >
                  {title}
                </span>
                {typeof badgeCount === 'number' && badgeCount > 0 && (
                  <span
                    className={`font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded-full shrink-0 tabular-nums leading-none shadow-2xs ${
                      isActive ? 'bg-white text-[#9F1239]' : 'bg-[#E11D48] text-white'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </div>
              {liveStat && (
                <div
                  className={`text-[9.5px] font-mono font-medium mt-0.5 truncate leading-tight transition-colors duration-200 ${
                    isActive
                      ? 'text-white/85'
                      : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300'
                  }`}
                >
                  {liveStat}
                </div>
              )}
            </div>
            <div className="w-5 shrink-0 self-center flex items-center justify-center">
              <ChevronRight
                className={`w-3.5 h-3.5 transition-all duration-200 rtl:rotate-180 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400/90 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-sky-400'
                }`}
              />
            </div>
          </>
        )}
      </motion.button>
    );
  }

  return (
    <div
      className={`p-[1.5px] rounded-[17.5px] transition-all ${
        isActive ? item.activeGradient : inactiveBoxGradient
      }`}
    >
      <motion.div
        whileHover={{ y: -2, scale: 1.008 }}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.18 }}
        onClick={onClick}
        className={`group relative flex items-center gap-3.5 p-3 rounded-2xl bg-white/92 dark:bg-[#111827] backdrop-blur-md transition-all shadow-xs hover:shadow-md ${
          onClick ? 'cursor-pointer' : ''
        }`}
      >
        <div
          className={`p-[1.5px] rounded-[13.5px] shrink-0 transition-all duration-300 ${
            isActive ? item.tileGradient : inactiveTileGradient
          }`}
        >
          <div className="relative w-12 h-12 rounded-xl flex items-center justify-center bg-white/95 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
            <div className="relative z-10">
              <NavMeaningIcon code={code} isActive={isActive} />
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs sm:text-[13px] font-bold text-[#0F2942] dark:text-white leading-snug">
              {title}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100 text-slate-400 group-hover:text-[#0054A6] dark:group-hover:text-sky-400 transition-colors shrink-0" />
          </div>
          {liveStat && (
            <div
              className={`text-[11px] font-mono font-bold mt-1 ${
                isActive ? item.accentText : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {liveStat}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
