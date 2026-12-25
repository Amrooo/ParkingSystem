import React from 'react';

interface Icon3DProps {
  className?: string;
}

/** Glossy 3D Smart Parking Pin Icon */
export function Icon3DParkingPin({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="p3d-bg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#0054A6" />
          <stop offset="100%" stopColor="#0B2E59" />
        </linearGradient>
        <linearGradient id="p3d-shine" x1="12" y1="6" x2="32" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="11" ry="3" fill="#0054A6" fillOpacity="0.22" />
      <path
        d="M24 4C14.6 4 7 11.4 7 20.6C7 31.8 20.8 41.2 23.1 42.7C23.6 43 24.4 43 24.9 42.7C27.2 41.2 41 31.8 41 20.6C41 11.4 33.4 4 24 4Z"
        fill="url(#p3d-bg)"
      />
      <path
        d="M24 6C15.8 6 9.2 12.2 9.2 20C9.2 22.8 10.1 25.5 11.6 28C15.5 18 27 12.5 38.2 14.5C35.8 9.4 30.3 6 24 6Z"
        fill="url(#p3d-shine)"
      />
      <circle cx="24" cy="20" r="9.5" fill="#FFFFFF" fillOpacity="0.96" />
      <path
        d="M21 25.5V14.8H25.2C27.4 14.8 28.8 16.1 28.8 18.2C28.8 20.3 27.4 21.6 25.2 21.6H23.2V25.5H21ZM23.2 19.7H25C26 19.7 26.6 19.1 26.6 18.2C26.6 17.3 26 16.7 25 16.7H23.2V19.7Z"
        fill="#0054A6"
      />
    </svg>
  );
}

/** Glossy 3D ANPR Camera / Plate Scanner Icon */
export function Icon3DCameraLens({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="cam3d-body" x1="6" y1="10" x2="42" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="55%" stopColor="#0054A6" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <radialGradient id="cam3d-lens" cx="42%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="45%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0F172A" />
        </radialGradient>
      </defs>
      <rect x="5" y="12" width="38" height="28" rx="9" fill="url(#cam3d-body)" />
      <path d="M16 12L19 7.5C19.6 6.6 20.6 6 21.7 6H26.3C27.4 6 28.4 6.6 29 7.5L32 12H16Z" fill="#38BDF8" />
      <rect x="7" y="14" width="34" height="10" rx="5" fill="#FFFFFF" fillOpacity="0.16" />
      <circle cx="24" cy="26" r="10.5" fill="#FFFFFF" fillOpacity="0.2" />
      <circle cx="24" cy="26" r="8" fill="url(#cam3d-lens)" stroke="#BAE6FD" strokeWidth="1.5" />
      <circle cx="21.5" cy="23.5" r="2.2" fill="#FFFFFF" fillOpacity="0.85" />
      <circle cx="36.5" cy="18.5" r="2" fill="#34D399" />
    </svg>
  );
}

/** Glossy 3D Shield Check Icon (Inspector Compliance / Enforcement) */
export function Icon3DShieldCheck({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="sh3d-bg" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
      </defs>
      <path
        d="M24 4L39 10V22.5C39 32.8 32.5 40.7 24 44C15.5 40.7 9 32.8 9 22.5V10L24 4Z"
        fill="url(#sh3d-bg)"
      />
      <path
        d="M24 6.5L36.5 11.5V20C29 18 17 20 11.5 24V11.5L24 6.5Z"
        fill="#FFFFFF"
        fillOpacity="0.2"
      />
      <path
        d="M17.5 24.5L22 29L31.5 19"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Glossy 3D Grace Timer Orb (10m Countdown) */
export function Icon3DClockGrace({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="clk3d-bg" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="25" r="18" fill="url(#clk3d-bg)" />
      <rect x="20" y="3" width="8" height="4" rx="2" fill="#F59E0B" />
      <circle cx="24" cy="25" r="13.5" fill="#FFFBEB" />
      <path d="M24 16V25L30.5 28.5" stroke="#B45309" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="25" r="2.2" fill="#F59E0B" />
    </svg>
  );
}

/** Glossy 3D Fine / Audit Citation Badge */
export function Icon3DFineTicket({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="fin3d-bg" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="55%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
      </defs>
      <rect x="8" y="6" width="32" height="36" rx="8" fill="url(#fin3d-bg)" />
      <rect x="10" y="8" width="28" height="10" rx="5" fill="#FFFFFF" fillOpacity="0.2" />
      <path d="M16 18H32M16 25H28M16 32H23" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="32" cy="32" r="5" fill="#FEF2F2" />
      <path d="M32 29.5V32.2M32 34.4H32.01" stroke="#E11D48" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Glossy 3D Iridescent AI Spark Orb (Floating Customer Concierge FAB) */
export function Icon3DAiSparkOrb({ className = 'w-8 h-8' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="ai3d-orb" cx="34%" cy="28%" r="70%">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="42%" stopColor="#2563EB" />
          <stop offset="82%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#1E1B4B" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="20" fill="url(#ai3d-orb)" />
      <ellipse cx="18" cy="14" rx="7" ry="4" transform="rotate(-24 18 14)" fill="#FFFFFF" fillOpacity="0.35" />
      <path
        d="M24 11.5L26.8 19.2L34.5 22L26.8 24.8L24 32.5L21.2 24.8L13.5 22L21.2 19.2L24 11.5Z"
        fill="#FFFFFF"
      />
      <circle cx="34" cy="14" r="2.2" fill="#A5F3FC" />
      <circle cx="15" cy="33" r="1.6" fill="#C4B5FD" />
    </svg>
  );
}

/** Glossy 3D Wallet / Payment Card Icon */
export function Icon3DWalletCard({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="wal3d-bg" x1="4" y1="10" x2="44" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0F2942" />
        </linearGradient>
      </defs>
      <rect x="5" y="10" width="38" height="28" rx="8" fill="url(#wal3d-bg)" />
      <rect x="5" y="17" width="38" height="5" fill="#0F172A" fillOpacity="0.28" />
      <rect x="11" y="26" width="11" height="6" rx="2" fill="#FDE68A" />
      <circle cx="35" cy="29" r="3.5" fill="#FFFFFF" fillOpacity="0.85" />
    </svg>
  );
}

/** Glossy 3D Smart Vehicle Car Icon (Inspector Vehicles Grid) */
export function Icon3DVehicleCar({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="car3d-body" x1="6" y1="12" x2="42" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="52%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0F2942" />
        </linearGradient>
        <linearGradient id="car3d-glass" x1="14" y1="14" x2="34" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="39.5" rx="17" ry="2.6" fill="#0F172A" fillOpacity="0.22" />
      <path
        d="M11 23L14.5 14.5C15.3 12.6 17.1 11.4 19.2 11.4H28.8C30.9 11.4 32.7 12.6 33.5 14.5L37 23H11Z"
        fill="url(#car3d-body)"
      />
      <path
        d="M14.2 22L16.7 15.8C17.2 14.6 18.3 13.8 19.6 13.8H28.4C29.7 13.8 30.8 14.6 31.3 15.8L33.8 22H14.2Z"
        fill="url(#car3d-glass)"
      />
      <rect x="6" y="21.5" width="36" height="12.5" rx="5.5" fill="url(#car3d-body)" />
      <rect x="9" y="23" width="30" height="3.5" rx="1.75" fill="#FFFFFF" fillOpacity="0.22" />
      <rect x="8.5" y="25.5" width="6" height="3.5" rx="1.75" fill="#FEF08A" />
      <rect x="33.5" y="25.5" width="6" height="3.5" rx="1.75" fill="#FEF08A" />
      <rect x="18" y="27" width="12" height="4" rx="1.4" fill="#FFFFFF" fillOpacity="0.92" />
      <circle cx="13.5" cy="35" r="4.2" fill="#0F172A" />
      <circle cx="13.5" cy="35" r="1.9" fill="#CBD5E1" />
      <circle cx="34.5" cy="35" r="4.2" fill="#0F172A" />
      <circle cx="34.5" cy="35" r="1.9" fill="#CBD5E1" />
    </svg>
  );
}

/** Glossy 3D Field Tasks Clipboard Icon */
export function Icon3DTasksBoard({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="tsk3d-bg" x1="8" y1="6" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="55%" stopColor="#4338CA" />
          <stop offset="100%" stopColor="#1E1B4B" />
        </linearGradient>
      </defs>
      <rect x="9" y="8" width="30" height="35" rx="7" fill="url(#tsk3d-bg)" />
      <rect x="17" y="4.5" width="14" height="6.5" rx="3" fill="#A5B4FC" />
      <rect x="13" y="14.5" width="22" height="23.5" rx="4" fill="#FFFFFF" fillOpacity="0.95" />
      <path d="M17 21L19.2 23.2L23.5 18.8" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 21H31.5" stroke="#4338CA" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M17 28L19.2 30.2L23.5 25.8" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 28H31.5" stroke="#4338CA" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M17 34H29" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Realistic 3D Flatbed Recovery Tow Truck Icon (SAAED Roadside & Towing) */
export function Icon3DTowingTruck({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <img
      src="/assets/icons/dispatch-towing-3d.png?v=1"
      alt="Towing Truck"
      className={`${className} object-contain rounded-xl bg-white p-0.5 shrink-0`}
      draggable={false}
    />
  );
}

/** Glossy 3D Assign Task / Dispatch Clipboard Icon */
export function Icon3DAssignTask({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="tskBoard" x1="12" y1="10" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0B3C6D" />
        </linearGradient>
        <linearGradient id="tskClip" x1="22" y1="6" x2="42" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="tskBadge" x1="36" y1="34" x2="58" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="58" rx="19" ry="3" fill="#0F2942" opacity="0.2" />
      <rect x="13" y="12" width="36" height="44" rx="9" fill="url(#tskBoard)" />
      <rect x="18" y="20" width="26" height="30" rx="5" fill="#F8FAFC" opacity="0.95" />
      <rect x="22" y="7" width="18" height="9" rx="4.5" fill="url(#tskClip)" />
      <circle cx="31" cy="11.5" r="2" fill="#FFFBEB" />
      <rect x="22" y="26" width="16" height="3.2" rx="1.6" fill="#0284C7" />
      <rect x="22" y="33" width="12" height="3" rx="1.5" fill="#94A3B8" />
      <rect x="22" y="39.5" width="10" height="3" rx="1.5" fill="#CBD5E1" />
      <circle cx="46" cy="45" r="11" fill="url(#tskBadge)" stroke="#FFFFFF" strokeWidth="2.5" />
      <path d="M41.5 45.2 L44.6 48.2 L50.8 42" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Glossy 3D Parking Assets & Infrastructure Shield-Wrench Icon */
export function Icon3DAssetsGear({ className = 'w-8 h-8' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="astTile" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="55%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#0F4C5C" />
        </linearGradient>
        <linearGradient id="astTool" x1="18" y1="18" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CCFBF1" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="57" rx="20" ry="3.2" fill="#0F2942" opacity="0.18" />
      <rect x="9" y="9" width="46" height="46" rx="14" fill="url(#astTile)" />
      <path d="M16 14 H48" stroke="#99F6E4" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
      <path
        d="M41.5 22.5 C38.5 19.5 33.8 19.5 30.8 22.5 C28.8 24.5 28.2 27.4 29 30 L20.5 38.5 C19.1 39.9 19.1 42.1 20.5 43.5 C21.9 44.9 24.1 44.9 25.5 43.5 L34 35 C36.6 35.8 39.5 35.2 41.5 33.2 C44.5 30.2 44.5 25.5 41.5 22.5 Z"
        fill="url(#astTool)"
      />
      <circle cx="36.2" cy="27.8" r="2.8" fill="#0D9488" />
    </svg>
  );
}

/** Glossy 3D Autonomous Patrol Robot Icon */
export function Icon3DRobotUnit({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="robBody" x1="12" y1="12" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
        <linearGradient id="robVisor" x1="18" y1="22" x2="46" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="57" rx="18" ry="3" fill="#0F2942" opacity="0.2" />
      <line x1="32" y1="8" x2="32" y2="15" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="32" cy="7.5" r="3.5" fill="#6EE7B7" />
      <rect x="13" y="15" width="38" height="32" rx="12" fill="url(#robBody)" />
      <rect x="18" y="22" width="28" height="14" rx="7" fill="url(#robVisor)" />
      <circle cx="26" cy="29" r="3.2" fill="#38BDF8" />
      <circle cx="38" cy="29" r="3.2" fill="#38BDF8" />
      <rect x="25" y="40" width="14" height="3" rx="1.5" fill="#A7F3D0" opacity="0.85" />
      <rect x="20" y="47" width="8" height="6" rx="3" fill="#0F172A" />
      <rect x="36" y="47" width="8" height="6" rx="3" fill="#0F172A" />
    </svg>
  );
}

/** Glossy 3D ANPR Patrol SUV Icon */
export function Icon3DPatrolCar({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="patBody" x1="8" y1="22" x2="56" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0054A6" />
          <stop offset="100%" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="patGlass" x1="18" y1="20" x2="46" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="54" rx="24" ry="3.5" fill="#0F2942" opacity="0.2" />
      <rect x="25" y="13" width="14" height="5" rx="2.5" fill="#F59E0B" />
      <rect x="26" y="13" width="6" height="5" rx="2.5" fill="#EF4444" />
      <rect x="33" y="13" width="6" height="5" rx="2.5" fill="#38BDF8" />
      <path d="M14 29 L19 19 C20 17.5 21.8 17 24 17 H40 C42.2 17 44 17.5 45 19 L50 29 H14 Z" fill="url(#patGlass)" />
      <rect x="8" y="28" width="48" height="17" rx="6" fill="url(#patBody)" />
      <rect x="11" y="34" width="6" height="4" rx="1.5" fill="#FEF08A" />
      <rect x="47" y="34" width="6" height="4" rx="1.5" fill="#FEF08A" />
      <rect x="22" y="34" width="20" height="4" rx="2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="19" cy="46" r="6" fill="#0F172A" />
      <circle cx="19" cy="46" r="2.8" fill="#CBD5E1" />
      <circle cx="45" cy="46" r="6" fill="#0F172A" />
      <circle cx="45" cy="46" r="2.8" fill="#CBD5E1" />
    </svg>
  );
}

/** Glossy 3D Autonomous Aerial Drone Icon */
export function Icon3DAerialDrone({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="drnHub" x1="18" y1="22" x2="46" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="60%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="56" rx="16" ry="2.8" fill="#312E81" opacity="0.18" />
      <line x1="14" y1="20" x2="50" y2="44" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <line x1="50" y1="20" x2="14" y2="44" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="14" cy="19" rx="9" ry="3" fill="#A5B4FC" stroke="#4F46E5" strokeWidth="1.5" />
      <ellipse cx="50" cy="19" rx="9" ry="3" fill="#A5B4FC" stroke="#4F46E5" strokeWidth="1.5" />
      <ellipse cx="14" cy="44" rx="9" ry="3" fill="#A5B4FC" stroke="#4F46E5" strokeWidth="1.5" />
      <ellipse cx="50" cy="44" rx="9" ry="3" fill="#A5B4FC" stroke="#4F46E5" strokeWidth="1.5" />
      <rect x="21" y="23" width="22" height="18" rx="7" fill="url(#drnHub)" />
      <circle cx="32" cy="32" r="5" fill="#0F172A" stroke="#C7D2FE" strokeWidth="2" />
      <circle cx="32" cy="32" r="2" fill="#38BDF8" />
    </svg>
  );
}

/** Photorealistic 3D Human Uniformed Field Inspector Icon (Unified across all portals) */
export function Icon3DInspectorFace({ className = 'w-7 h-7' }: Icon3DProps) {
  return (
    <img
      src="/assets/icons/dispatch-inspector-3d.png?v=1"
      alt="Field Inspector"
      className={`${className} rounded-full object-cover bg-white select-none pointer-events-none`}
      draggable={false}
    />
  );
}
