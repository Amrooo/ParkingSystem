import React from 'react';

interface TabIconProps {
  active?: boolean;
  className?: string;
}

/**
 * Custom cohesive domain icons for SAAED Driver Mobile App
 * Designed with >= 1.8px crisp geometry and emerald/slate duotone active states.
 */
export function NavHomeIcon({ active = false, className = 'w-5 h-5' }: TabIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.5 10.5L12 3.5l8.5 7v9a2 2 0 01-2 2h-4.5v-5.5a2 2 0 00-4 0V21.5H5.5a2 2 0 01-2-2v-9z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="11.2" r={active ? 1.7 : 1.3} fill="currentColor" />
    </svg>
  );
}

export function NavParkIcon({ active = false, className = 'w-5 h-5' }: TabIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="5"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <path
        d="M9.5 16.5V7.8h3.3a2.7 2.7 0 010 5.4H9.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NavTicketIcon({ active = false, className = 'w-5 h-5' }: TabIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5 4.5h14a1.5 1.5 0 011.5 1.5v3.2a2 2 0 000 3.6V18a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 18v-5.2a2 2 0 000-3.6V6A1.5 1.5 0 015 4.5z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 9.5h7M8.5 13h4.5"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <circle cx="16.2" cy="14.2" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function NavVehicleIcon({ active = false, className = 'w-5 h-5' }: TabIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5.5 11.5l1.6-4.2A2 2 0 019 6h6a2 2 0 011.9 1.3l1.6 4.2m-14 0h15a1.5 1.5 0 011.5 1.5v3.8a1 1 0 01-1 1h-1.2a1 1 0 01-1-1v-.8H6.2v.8a1 1 0 01-1 1H4a1 1 0 01-1-1V13a1.5 1.5 0 011.5-1.5z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="7.5" cy="14.2" r="1.1" fill="currentColor" />
      <circle cx="16.5" cy="14.2" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function NavAccountIcon({ active = false, className = 'w-5 h-5' }: TabIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="8.2"
        r="3.4"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <path
        d="M5 19.5c.8-3.2 3.5-5 7-5s6.2 1.8 7 5"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SwitchDriverIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="9" cy="8" r="2.7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4 17.5c.6-2.5 2.5-3.8 5-3.8 1.5 0 2.8.5 3.7 1.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M15.5 7.5h4m0 0l-1.8-1.8m1.8 1.8l-1.8 1.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19.5 14.5h-4m0 0l1.8-1.8m-1.8 1.8l1.8 1.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ParkingPrecinctIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 21s-6-5.2-6-10.2A6 6 0 1118 10.8C18 15.8 12 21 12 21z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 13.5V8.3h2a1.7 1.7 0 010 3.4h-2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EvBoltBadgeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M13 3L5.5 13.5H12L11 21l7.5-10.5H12L13 3z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PodAccessibleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="11.5" cy="5.5" r="1.7" fill="currentColor" />
      <path
        d="M11 9.5v4.5h4.5l2 3.8M11 11.5H7.5M14.2 15.8a4 4 0 11-5.8-4.7"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AnprPlateScanIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M4 8V5.5A1.5 1.5 0 015.5 4H8M16 4h2.5A1.5 1.5 0 0120 5.5V8M20 16v2.5a1.5 1.5 0 01-1.5 1.5H16M8 20H5.5A1.5 1.5 0 014 18.5V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6.5" y="9" width="11" height="6" rx="1.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9.5 12h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ColorSwatchIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 3.5C7.3 3.5 3.5 7.1 3.5 11.6c0 4.3 3.3 7.9 7.8 7.9 1.1 0 1.9-.7 1.9-1.7 0-.5-.2-.9-.5-1.3-.3-.4-.4-.7-.4-1.2 0-.9.8-1.6 1.8-1.6h2c2.5 0 4.4-1.9 4.4-4.3 0-3.4-3.7-5.9-8.5-5.9z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle cx="8" cy="10.2" r="1" fill="currentColor" />
      <circle cx="11.5" cy="7.8" r="1" fill="currentColor" />
      <circle cx="15.2" cy="9.2" r="1" fill="currentColor" />
    </svg>
  );
}

export function EvidenceLensIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="16.8" cy="8.5" r="0.9" fill="currentColor" />
    </svg>
  );
}
