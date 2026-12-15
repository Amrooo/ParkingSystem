import React from 'react';

interface Icon3DProps {
  className?: string;
}

/* ============================================================================
 * SAAED SMART ECOSYSTEM — TRANSPARENT FLOATING 3D OBJECT ICONS (NO BG BOX)
 * ============================================================================ */

/** 3D Glossy Car with Floating Golden Map Pin (No background box) */
export function Icon3DFindCar({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="fc-pin" x1="24" y1="3" x2="24" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="fc-body" x1="8" y1="22" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="0.5" stopColor="#0054A6" />
          <stop offset="1" stopColor="#082F49" />
        </linearGradient>
        <linearGradient id="fc-roof" x1="14" y1="20" x2="34" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E0F2FE" />
          <stop offset="1" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>
      {/* Soft Ground Shadow */}
      <ellipse cx="24" cy="41.5" rx="15" ry="3" fill="#0054A6" fillOpacity="0.16" />
      {/* Floating 3D Pin */}
      <path d="M24 4C19.6 4 16 7.5 16 11.8C16 16.8 24 22.8 24 22.8C24 22.8 32 16.8 32 11.8C32 7.5 28.4 4 24 4Z" fill="url(#fc-pin)" />
      <circle cx="24" cy="11.5" r="3" fill="#FFFFFF" />
      <ellipse cx="21.5" cy="8.2" rx="1.6" ry="0.9" transform="rotate(-25 21.5 8.2)" fill="#FFFFFF" fillOpacity="0.45" />
      {/* 3D Car Silhouette */}
      <path d="M12.5 30.5L15.4 24.4C16.2 22.7 17.9 21.6 19.8 21.6H28.2C30.1 21.6 31.8 22.7 32.6 24.4L35.5 30.5H12.5Z" fill="url(#fc-roof)" />
      <rect x="8.5" y="29" width="31" height="9.2" rx="4.5" fill="url(#fc-body)" />
      <rect x="11" y="30.2" width="26" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.28" />
      <circle cx="15.5" cy="38.2" r="3.6" fill="#0F172A" stroke="#E0F2FE" strokeWidth="1.6" />
      <circle cx="32.5" cy="38.2" r="3.6" fill="#0F172A" stroke="#E0F2FE" strokeWidth="1.6" />
      <rect x="11.5" y="32.4" width="4.8" height="2.2" rx="1.1" fill="#FEF08A" />
      <rect x="31.7" y="32.4" width="4.8" height="2.2" rx="1.1" fill="#FEF08A" />
    </svg>
  );
}

/** 3D Glossy Family Safety Shield (No background box) */
export function Icon3DMyFamily({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="fm-shield" x1="10" y1="5" x2="38" y2="43" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="0.5" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="fm-inner" x1="15" y1="10" x2="33" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43.5" rx="11" ry="2.4" fill="#0054A6" fillOpacity="0.16" />
      <path d="M24 5L39.5 10.8V23.4C39.5 33.4 32.8 40.4 24 43.2C15.2 40.4 8.5 33.4 8.5 23.4V10.8L24 5Z" fill="url(#fm-shield)" />
      <path d="M24 8.5L36.2 13.1V23.2C36.2 31.3 30.8 37 24 39.4C17.2 37 11.8 31.3 11.8 23.2V13.1L24 8.5Z" fill="url(#fm-inner)" fillOpacity="0.94" />
      <circle cx="19.8" cy="22" r="3.2" fill="#0054A6" />
      <circle cx="28.4" cy="22.4" r="2.7" fill="#0EA5E9" />
      <path d="M15.2 31C15.2 28 17.3 26.2 19.8 26.2C22.3 26.2 24.4 28 24.4 31" stroke="#0054A6" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M24.6 31C24.6 28.6 26.3 27 28.4 27C30.5 27 32.2 28.6 32.2 31" stroke="#0EA5E9" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 14.3C25 13 26.8 13.2 27.3 14.6C27.8 16 25.8 17.5 24 18.8C22.2 17.5 20.2 16 20.7 14.6C21.2 13.2 23 13 24 14.3Z" fill="#F43F5E" />
    </svg>
  );
}

/** 3D Glossy Roadside Tow Truck (No background box) */
export function Icon3DRoadsideTow({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="rt-cab" x1="25" y1="15" x2="43" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="0.55" stopColor="#F97316" />
          <stop offset="1" stopColor="#C2410C" />
        </linearGradient>
        <linearGradient id="rt-bed" x1="6" y1="24" x2="28" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0054A6" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="40.5" rx="16.5" ry="2.8" fill="#0F172A" fillOpacity="0.14" />
      {/* Tow Boom */}
      <path d="M9.5 26L19.5 13.5H24.5" stroke="#0054A6" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 23V28.5" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      {/* Flatbed & Cab */}
      <rect x="6.5" y="27.5" width="20.5" height="8.5" rx="3" fill="url(#rt-bed)" />
      <path d="M26 19.5H34.5C36.6 19.5 38.5 20.9 39.2 22.9L41.2 28.5V36H26V19.5Z" fill="url(#rt-cab)" />
      <path d="M28.8 22.2H34.4L36.4 27H28.8V22.2Z" fill="#E0F2FE" />
      <rect x="29.5" y="15.8" width="5.2" height="2.8" rx="1.4" fill="#FDE047" />
      {/* 3D Wheels */}
      <circle cx="14.5" cy="36.5" r="4" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.8" />
      <circle cx="34.5" cy="36.5" r="4" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.8" />
    </svg>
  );
}

/** 3D Floating Digital Permit Pass with Emerald Check (No background box) */
export function Icon3DSmartPermit({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="sp-card" x1="6" y1="10" x2="40" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="sp-check" x1="30" y1="26" x2="42" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="23" cy="41.5" rx="15" ry="2.6" fill="#0054A6" fillOpacity="0.16" />
      <rect x="6" y="11" width="34" height="26" rx="7" fill="url(#sp-card)" />
      <rect x="7" y="12" width="32" height="24" rx="6" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.4" />
      {/* P Emblem */}
      <rect x="11" y="16.5" width="11" height="11" rx="3.2" fill="#FFFFFF" />
      <path d="M14.7 24.5V19.2H17C18.2 19.2 19 19.9 19 21C19 22.1 18.2 22.8 17 22.8H16V24.5H14.7Z" fill="#0054A6" />
      {/* Card Lines */}
      <rect x="25" y="18" width="10.5" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.85" />
      <rect x="25" y="23" width="7.5" height="2.4" rx="1.2" fill="#BAE6FD" fillOpacity="0.7" />
      <rect x="11" y="31" width="14" height="2.2" rx="1.1" fill="#BAE6FD" fillOpacity="0.5" />
      {/* Floating Verified Badge */}
      <circle cx="36.5" cy="34.5" r="7.2" fill="url(#sp-check)" stroke="#FFFFFF" strokeWidth="2.2" />
      <path d="M33.5 34.5L35.5 36.5L39.6 32.3" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 3D Glossy Customer Support Headset (No background box) */
export function Icon3DCaseCenter({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="cc-arc" x1="10" y1="7" x2="38" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="cc-cup" x1="8" y1="21" x2="18" y2="35" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#0054A6" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="11" ry="2.3" fill="#0054A6" fillOpacity="0.15" />
      <path d="M11 26V23C11 15.8 16.8 10 24 10C31.2 10 37 15.8 37 23V26" stroke="url(#cc-arc)" strokeWidth="4.2" strokeLinecap="round" />
      <rect x="7" y="22.5" width="8" height="13" rx="4" fill="url(#cc-cup)" />
      <rect x="33" y="22.5" width="8" height="13" rx="4" fill="url(#cc-cup)" />
      <rect x="9" y="24.5" width="2" height="5" rx="1" fill="#FFFFFF" fillOpacity="0.45" />
      <rect x="35" y="24.5" width="2" height="5" rx="1" fill="#FFFFFF" fillOpacity="0.45" />
      <path d="M36.5 34.5C36.5 38.2 33.5 40 28.5 40H25.5" stroke="#0B2239" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="24.5" cy="40" r="2.8" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

/** 3D Luminous Floating Sapphire AI Spark Orb (No background box) */
export function Icon3DAskHamadAi({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="ai-sphere" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(18 16) rotate(48) scale(26)">
          <stop stopColor="#E0F2FE" />
          <stop offset="0.35" stopColor="#38BDF8" />
          <stop offset="0.75" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </radialGradient>
      </defs>
      <ellipse cx="24" cy="42.5" rx="11.5" ry="2.4" fill="#0054A6" fillOpacity="0.18" />
      <circle cx="24" cy="23.5" r="15.5" fill="url(#ai-sphere)" />
      <ellipse cx="18.5" cy="15.5" rx="4.5" ry="2.4" transform="rotate(-28 18.5 15.5)" fill="#FFFFFF" fillOpacity="0.42" />
      <path d="M24 13.5L26.5 21L34 23.5L26.5 26L24 33.5L21.5 26L14 23.5L21.5 21L24 13.5Z" fill="#FFFFFF" />
      <path d="M36.5 9L37.5 12L40.5 13L37.5 14L36.5 17L35.5 14L32.5 13L35.5 12L36.5 9Z" fill="#38BDF8" />
    </svg>
  );
}
