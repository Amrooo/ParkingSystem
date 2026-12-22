import React from 'react';

interface Icon3DProps {
  className?: string;
}

/* ============================================================================
 * SAAED SMART ECOSYSTEM — TRANSPARENT FLOATING 3D OBJECT ICONS (NO BG BOX)
 * ============================================================================ */

/** Sleek Automotive 3/4 Metallic SUV on GPS Radar Ring with Precision Location Pin */
export function Icon3DFindCar({ className = 'w-11 h-11' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="fc-body" x1="6" y1="22" x2="42" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E2E8F0" />
          <stop offset="0.38" stopColor="#94A3B8" />
          <stop offset="0.72" stopColor="#334155" />
          <stop offset="1" stopColor="#0F172A" />
        </linearGradient>
        <linearGradient id="fc-body-top" x1="10" y1="22" x2="36" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="0.6" stopColor="#CBD5E1" />
          <stop offset="1" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id="fc-glass" x1="15" y1="19" x2="34" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1E293B" />
          <stop offset="0.45" stopColor="#0F2942" />
          <stop offset="1" stopColor="#020617" />
        </linearGradient>
        <linearGradient id="fc-pin" x1="25" y1="3" x2="35" y2="19" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#082F49" />
        </linearGradient>
        <linearGradient id="fc-rim" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F1F5F9" />
          <stop offset="1" stopColor="#64748B" />
        </linearGradient>
      </defs>
      {/* Subtle Isometric GPS Locator Rings */}
      <ellipse cx="24" cy="39.5" rx="20" ry="5" fill="#0054A6" fillOpacity="0.09" stroke="#0284C7" strokeOpacity="0.35" strokeWidth="1" />
      <ellipse cx="24" cy="39.5" rx="13.5" ry="3.2" fill="#0054A6" fillOpacity="0.14" />

      {/* Grounded Cast Shadow */}
      <ellipse cx="23.5" cy="38.2" rx="16.2" ry="2.6" fill="#0F172A" fillOpacity="0.34" />

      {/* Sculpted Lower SUV Body (Sleek Side-3/4 Crossover Profile) */}
      <path
        d="M6.8 33.8L7.4 29.5C7.8 27.6 9.3 26.2 11.4 25.8L16.4 24.8L20.8 20.6C21.8 19.7 23.1 19.2 24.5 19.2H32.6C34.2 19.2 35.6 20 36.4 21.3L38.9 25.2L40.4 26.1C41.4 26.7 42 27.8 42 29V33.6C42 34.9 41 36 39.6 36H8.6C7.5 36 6.7 35 6.8 33.8Z"
        fill="url(#fc-body)"
      />
      {/* Upper Metallic Beltline Highlight */}
      <path
        d="M8.5 28.4C10.5 26.8 13.8 25.8 17.5 25.5L38.8 25.5C39.9 25.6 40.9 26.1 41.3 26.9L38.6 27.8C32.5 28.6 21 28.9 9.2 29.2L8.5 28.4Z"
        fill="url(#fc-body-top)"
        fillOpacity="0.88"
      />
      {/* Smoked Panoramic Cabin Glass */}
      <path
        d="M17.8 24.7L21.5 21.1C22.2 20.5 23.1 20.2 24.1 20.2H32.2C33.3 20.2 34.3 20.8 34.9 21.7L36.7 24.7H17.8Z"
        fill="url(#fc-glass)"
      />
      {/* Crisp B-Pillar & Diagonal Glass Sheen */}
      <path d="M26.8 20.2H27.8L27.2 24.7H26.2L26.8 20.2Z" fill="#020617" />
      <path d="M20.2 24.4L23.4 20.6H25.2L22 24.4H20.2Z" fill="#FFFFFF" fillOpacity="0.22" />
      {/* Sculpted Side Shoulder Line */}
      <path d="M13 30.2H35.5" stroke="#F8FAFC" strokeOpacity="0.45" strokeWidth="0.9" strokeLinecap="round" />
      {/* Sleek Wing Mirror */}
      <path d="M18.4 25.2L19.8 24.2H21.2L20.4 25.8L18.4 25.2Z" fill="#1E293B" />
      {/* Razor-Thin Modern LED Headlight & Taillight */}
      <path d="M7.6 29.2L11.2 28.7L10.6 30.1L7.5 30.3V29.2Z" fill="#E0F2FE" />
      <path d="M40.3 28.2L41.8 28.5V29.8L39.8 29.6L40.3 28.2Z" fill="#F43F5E" />

      {/* Front Wheel Well & Multi-Spoke Alloy Rim */}
      <circle cx="15.2" cy="35.6" r="4.8" fill="#020617" />
      <circle cx="15.2" cy="35.6" r="3.9" fill="#0F172A" />
      <circle cx="15.2" cy="35.6" r="2.7" fill="#334155" stroke="url(#fc-rim)" strokeWidth="0.95" />
      <path d="M15.2 33.1V38.1M12.7 35.6H17.7M13.5 33.9L16.9 37.3M16.9 33.9L13.5 37.3" stroke="#E2E8F0" strokeWidth="0.7" />
      <circle cx="15.2" cy="35.6" r="0.85" fill="#F8FAFC" />

      {/* Rear Wheel Well & Multi-Spoke Alloy Rim */}
      <circle cx="34.2" cy="35.6" r="4.8" fill="#020617" />
      <circle cx="34.2" cy="35.6" r="3.9" fill="#0F172A" />
      <circle cx="34.2" cy="35.6" r="2.7" fill="#334155" stroke="url(#fc-rim)" strokeWidth="0.95" />
      <path d="M34.2 33.1V38.1M31.7 35.6H36.7M32.5 33.9L35.9 37.3M35.9 33.9L32.5 37.3" stroke="#E2E8F0" strokeWidth="0.7" />
      <circle cx="34.2" cy="35.6" r="0.85" fill="#F8FAFC" />

      {/* Slender Floating Precision Location Beacon Pin */}
      <path d="M29.8 17.5L29.8 20" stroke="#0EA5E9" strokeWidth="1" strokeDasharray="1.5 1.5" strokeLinecap="round" />
      <path
        d="M29.8 3.2C26.4 3.2 23.7 5.8 23.7 9.1C23.7 13 29.8 17.8 29.8 17.8C29.8 17.8 35.9 13 35.9 9.1C35.9 5.8 33.2 3.2 29.8 3.2Z"
        fill="url(#fc-pin)"
        stroke="#FFFFFF"
        strokeWidth="1.2"
      />
      <circle cx="29.8" cy="9.1" r="2.3" fill="#FFFFFF" />
      <circle cx="29.8" cy="9.1" r="1.05" fill="#0054A6" />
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

/* ============================================================================
 * BOTTOM NAVIGATION & APP-WIDE 3D ICONS (SAME GLOSSY SAPPHIRE / WHITE FAMILY)
 * ============================================================================ */

/** 3D Glossy Smart Home Icon */
export function Icon3DNavHome({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="nh-roof" x1="10" y1="7" x2="38" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.6" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="nh-wall" x1="12" y1="18" x2="36" y2="41" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#CBE4FA" />
        </linearGradient>
        <linearGradient id="nh-door" x1="20" y1="27" x2="28" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0EA5E9" />
          <stop offset="1" stopColor="#0054A6" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="42.5" rx="14" ry="2.5" fill="#0054A6" fillOpacity="0.16" />
      <path d="M11 22.5L24 11.5L37 22.5V36.5C37 38.7 35.2 40.5 33 40.5H15C12.8 40.5 11 38.7 11 36.5V22.5Z" fill="url(#nh-wall)" stroke="#0054A6" strokeOpacity="0.18" strokeWidth="1.2" />
      <path d="M6.5 23.5L22.1 9.8C23.2 8.8 24.8 8.8 25.9 9.8L41.5 23.5C42.6 24.5 41.9 26.2 40.4 26.2H37.2L24 14.5L10.8 26.2H7.6C6.1 26.2 5.4 24.5 6.5 23.5Z" fill="url(#nh-roof)" />
      <path d="M19.5 30.5C19.5 28.3 21.3 26.5 23.5 26.5H24.5C26.7 26.5 28.5 28.3 28.5 30.5V40.5H19.5V30.5Z" fill="url(#nh-door)" />
      <circle cx="26.2" cy="34" r="1.2" fill="#FDE047" />
    </svg>
  );
}

/** 3D Glossy Blue Parking "P" Sign Cube */
export function Icon3DNavPark({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="np-cube" x1="8" y1="6" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.5" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="12" ry="2.4" fill="#0054A6" fillOpacity="0.18" />
      <rect x="8" y="6.5" width="32" height="32" rx="10" fill="url(#np-cube)" />
      <rect x="10.2" y="8.7" width="27.6" height="27.6" rx="8.2" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M18.5 31.2V14.5H25.2C28.8 14.5 31.4 16.8 31.4 20.1C31.4 23.4 28.8 25.7 25.2 25.7H22.6V31.2H18.5ZM22.6 22.3H24.9C26.4 22.3 27.3 21.5 27.3 20.1C27.3 18.7 26.4 17.9 24.9 17.9H22.6V22.3Z" fill="#FFFFFF" />
      <ellipse cx="17" cy="11.5" rx="5.5" ry="1.8" transform="rotate(-18 17 11.5)" fill="#FFFFFF" fillOpacity="0.28" />
    </svg>
  );
}

/** 3D Glossy Perforated Parking Ticket / Bookings Icon */
export function Icon3DNavBookings({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="nb-card" x1="7" y1="10" x2="41" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="nb-tab" x1="12" y1="17" x2="26" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="41.5" rx="15" ry="2.5" fill="#0054A6" fillOpacity="0.16" />
      <path d="M8 15C8 12.2 10.2 10 13 10H35C37.8 10 40 12.2 40 15V20.2C37.9 20.6 36.4 22.3 36.4 24.4C36.4 26.5 37.9 28.2 40 28.6V33.5C40 36.3 37.8 38.5 35 38.5H13C10.2 38.5 8 36.3 8 33.5V28.6C10.1 28.2 11.6 26.5 11.6 24.4C11.6 22.3 10.1 20.6 8 20.2V15Z" fill="url(#nb-card)" />
      <line x1="29" y1="13" x2="29" y2="35.5" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.6" strokeDasharray="3 3" />
      <rect x="13" y="16.5" width="12" height="12" rx="3.2" fill="url(#nb-tab)" />
      <path d="M16.2 22.6L18.1 24.5L22.2 20.3" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="13" y="31.5" width="12" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.7" />
      <rect x="32.2" y="19" width="4.2" height="10.5" rx="1.8" fill="#FFFFFF" fillOpacity="0.85" />
    </svg>
  );
}

/** Sleek Automotive 3/4 Metallic Sapphire SUV Icon (Vehicles Nav) */
export function Icon3DNavVehicles({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="nv-body" x1="5" y1="15" x2="43" y2="35" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.34" stopColor="#0284C7" />
          <stop offset="0.7" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="nv-highlight" x1="8" y1="16" x2="39" y2="25" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E0F2FE" />
          <stop offset="0.55" stopColor="#7DD3FC" stopOpacity="0.75" />
          <stop offset="1" stopColor="#0284C7" stopOpacity="0.15" />
        </linearGradient>
        <linearGradient id="nv-glass" x1="15" y1="14" x2="36" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0F2942" />
          <stop offset="0.55" stopColor="#082F49" />
          <stop offset="1" stopColor="#020617" />
        </linearGradient>
        <linearGradient id="nv-rim" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F8FAFC" />
          <stop offset="1" stopColor="#94A3B8" />
        </linearGradient>
      </defs>
      {/* Ground Shadow */}
      <ellipse cx="24" cy="37.2" rx="18.5" ry="3.2" fill="#0B2239" fillOpacity="0.24" />

      {/* Sleek Sculpted SUV Profile */}
      <path
        d="M5.2 31.4L5.9 26.2C6.3 23.8 8.2 22 10.6 21.5L16.3 20.3L21.6 15.1C22.8 14 24.4 13.4 26 13.4H35.2C37.1 13.4 38.9 14.4 39.8 16L42.5 20.9L43.5 21.8C44.5 22.6 45 23.8 45 25V30.9C45 32.6 43.7 34 42 34H7.6C6.1 34 5 32.8 5.2 31.4Z"
        fill="url(#nv-body)"
      />
      {/* Sculpted Hood & Roofline Specular */}
      <path
        d="M6.8 24.8C8.8 22.8 12.6 21.6 16.9 21.2L41.8 21.2C43 21.3 43.9 21.9 44.3 22.9L41.3 24C34.2 25 21.2 25.4 7.7 25.7L6.8 24.8Z"
        fill="url(#nv-highlight)"
      />
      {/* Smoked Panoramic Windows */}
      <path
        d="M17.8 20.2L22.2 15.8C23 15 24.1 14.6 25.3 14.6H34.8C36.1 14.6 37.3 15.3 38 16.4L40 20.2H17.8Z"
        fill="url(#nv-glass)"
      />
      {/* Window Pillar & Glint */}
      <path d="M28.2 14.6H29.4L28.7 20.2H27.5L28.2 14.6Z" fill="#020617" />
      <path d="M20.6 19.9L24.5 15.2H26.6L22.7 19.9H20.6Z" fill="#FFFFFF" fillOpacity="0.28" />
      {/* Sculpted Door Line */}
      <path d="M12.5 26.8H37.8" stroke="#E0F2FE" strokeOpacity="0.52" strokeWidth="1" strokeLinecap="round" />
      {/* Slim LED DRL Headlight & Tail Signature */}
      <path d="M6.1 25.6L10.3 25L9.6 26.8L5.9 27V25.6Z" fill="#F0F9FF" />
      <path d="M43.1 24.4L44.8 24.8V26.4L42.5 26.1L43.1 24.4Z" fill="#FB7185" />

      {/* Front Alloy Turbine Wheel */}
      <circle cx="14.5" cy="33.4" r="5.6" fill="#020617" />
      <circle cx="14.5" cy="33.4" r="4.5" fill="#0F172A" />
      <circle cx="14.5" cy="33.4" r="3.1" fill="#334155" stroke="url(#nv-rim)" strokeWidth="1.05" />
      <path d="M14.5 30.5V36.3M11.6 33.4H17.4M12.5 31.4L16.5 35.4M16.5 31.4L12.5 35.4" stroke="#E2E8F0" strokeWidth="0.8" />
      <circle cx="14.5" cy="33.4" r="1" fill="#FFFFFF" />

      {/* Rear Alloy Turbine Wheel */}
      <circle cx="36.2" cy="33.4" r="5.6" fill="#020617" />
      <circle cx="36.2" cy="33.4" r="4.5" fill="#0F172A" />
      <circle cx="36.2" cy="33.4" r="3.1" fill="#334155" stroke="url(#nv-rim)" strokeWidth="1.05" />
      <path d="M36.2 30.5V36.3M33.3 33.4H39.1M34.2 31.4L38.2 35.4M38.2 31.4L34.2 35.4" stroke="#E2E8F0" strokeWidth="0.8" />
      <circle cx="36.2" cy="33.4" r="1" fill="#FFFFFF" />
    </svg>
  );
}

/** 3D Glossy Account Profile Medallion */
export function Icon3DNavAccount({ className = 'w-6 h-6' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="na-bg" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
        <linearGradient id="na-fig" x1="16" y1="13" x2="32" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="12" ry="2.3" fill="#0054A6" fillOpacity="0.16" />
      <circle cx="24" cy="23.5" r="16.5" fill="url(#na-bg)" />
      <circle cx="24" cy="23.5" r="14.5" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1.3" />
      <circle cx="24" cy="18.2" r="5.6" fill="url(#na-fig)" />
      <path d="M13.5 34C14.8 28.8 19 25.8 24 25.8C29 25.8 33.2 28.8 34.5 34C31.8 36.8 28.1 38.4 24 38.4C19.9 38.4 16.2 36.8 13.5 34Z" fill="url(#na-fig)" />
    </svg>
  );
}

/** 3D Glossy Wallet with Peeking Golden Card */
export function Icon3DWallet({ className = 'w-10 h-10' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="wl-card" x1="14" y1="6" x2="34" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="wl-body" x1="6" y1="14" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="41.5" rx="15" ry="2.6" fill="#0B2239" fillOpacity="0.22" />
      <rect x="11" y="7.5" width="24" height="14" rx="4" transform="rotate(-7 11 7.5)" fill="url(#wl-card)" />
      <rect x="6.5" y="14.5" width="34.5" height="24.5" rx="6.5" fill="url(#wl-body)" />
      <rect x="7.8" y="15.8" width="31.9" height="21.9" rx="5.5" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1.2" />
      <path d="M30 22.8H42.2V30.8H30C27.8 30.8 26 29 26 26.8C26 24.6 27.8 22.8 30 22.8Z" fill="#0EA5E9" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.3" />
      <circle cx="30.2" cy="26.8" r="2.1" fill="#FFFFFF" />
    </svg>
  );
}

/** 3D Glossy Emerald Toll Exemption Shield */
export function Icon3DTollShield({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ts-bg" x1="10" y1="5" x2="38" y2="43" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="0.58" stopColor="#059669" />
          <stop offset="1" stopColor="#064E3B" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43.5" rx="11" ry="2.2" fill="#059669" fillOpacity="0.18" />
      <path d="M24 5.5L39 11V23.2C39 33 32.5 39.8 24 42.8C15.5 39.8 9 33 9 23.2V11L24 5.5Z" fill="url(#ts-bg)" />
      <path d="M24 9L35.8 13.4V23C35.8 31 30.6 36.6 24 39.1C17.4 36.6 12.2 31 12.2 23V13.4L24 9Z" fill="#FFFFFF" fillOpacity="0.18" />
      <path d="M17.5 24L22 28.5L31 19.3" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 3D Glossy Amber Report Alert Triangle */
export function Icon3DReportAlert({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ra-bg" x1="10" y1="7" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="0.48" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="41.8" rx="14" ry="2.4" fill="#B45309" fillOpacity="0.16" />
      <path d="M21 9.5C22.3 7.2 25.7 7.2 27 9.5L41.5 34.5C42.8 36.8 41.1 39.7 38.5 39.7H9.5C6.9 39.7 5.2 36.8 6.5 34.5L21 9.5Z" fill="url(#ra-bg)" />
      <rect x="22" y="18" width="4" height="11.5" rx="2" fill="#FFFFFF" />
      <circle cx="24" cy="33.8" r="2.3" fill="#FFFFFF" />
    </svg>
  );
}

/** 3D Glossy Subscription Pass Ticket */
export function Icon3DTicketPass({ className = 'w-9 h-9' }: Icon3DProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="tp-back" x1="10" y1="6" x2="38" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7DD3FC" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="tp-front" x1="7" y1="14" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.55" stopColor="#0054A6" />
          <stop offset="1" stopColor="#0B2239" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="42" rx="15" ry="2.5" fill="#0054A6" fillOpacity="0.16" />
      <rect x="11" y="7" width="28" height="21" rx="5.5" transform="rotate(6 11 7)" fill="url(#tp-back)" />
      <rect x="6.5" y="14.5" width="33" height="24" rx="6.5" fill="url(#tp-front)" />
      <rect x="11.5" y="20" width="9" height="9" rx="2.6" fill="#FFFFFF" />
      <path d="M14.4 26.8V22.2H16.4C17.4 22.2 18.1 22.8 18.1 23.8C18.1 24.8 17.4 25.4 16.4 25.4H15.5V26.8H14.4Z" fill="#0054A6" />
      <rect x="23.8" y="21" width="11" height="2.6" rx="1.3" fill="#FFFFFF" fillOpacity="0.88" />
      <rect x="23.8" y="26" width="8" height="2.2" rx="1.1" fill="#BAE6FD" fillOpacity="0.72" />
      <rect x="11.5" y="33" width="18" height="2" rx="1" fill="#BAE6FD" fillOpacity="0.5" />
    </svg>
  );
}

