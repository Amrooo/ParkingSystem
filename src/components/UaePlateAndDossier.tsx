import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  FileSearch,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type { InspectionCase, ParkingSpace, ParkingZone, RegisteredVehicleRecord } from '../types/parkingHub';
import { TRANSLATIONS, isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { SpaceStatusLabel } from './StatusText';

import { anprCameraFeedA, anprCameraFeedB, robotPatrolFeed } from '../assets/media';

export type UaeEmirateCode =
  | 'ABU_DHABI'
  | 'DUBAI'
  | 'RAS_AL_KHAIMAH'
  | 'FUJAIRAH'
  | 'AJMAN'
  | 'SHARJAH'
  | 'UMM_AL_QUWAIN'
  | 'GENERIC_UAE';

export interface ParsedUaePlate {
  emirate: UaeEmirateCode;
  shortCode: string;
  emirateNameEn: string;
  emirateNameAr: string;
  categoryOrCode: string;
  number: string;
  raw: string;
}

function splitPlateCodeAndNumber(tokens: string[]): { code: string; num: string } {
  if (tokens.length === 0) return { code: '', num: '—' };
  if (tokens.length === 1) {
    const single = tokens[0];
    // Split combined letter+digits like "M88041", "F32680", or "T92602"
    const alphaNum = single.match(/^([A-Z]{1,2})(\d+)$/);
    if (alphaNum) {
      return { code: alphaNum[1], num: alphaNum[2] };
    }
    // Pure digits or custom alphanumeric (e.g. "129553", "374257", "1231", "A123AA123") — never invent a fake category code
    return { code: '', num: single };
  }
  // If first token is a valid short category/letter code (1-2 chars), treat it as code; otherwise keep full sequence as number
  if (/^[A-Z0-9]{1,2}$/.test(tokens[0])) {
    return { code: tokens[0], num: tokens.slice(1).join(' ') };
  }
  return { code: '', num: tokens.join(' ') };
}

function formatParsedRaw(shortCode: string, code: string, num: string, includePrefix = true): string {
  return [includePrefix ? shortCode : '', code, num].filter(Boolean).join(' ');
}

export function parseUaePlate(plate?: string | null): ParsedUaePlate {
  const clean = (plate || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!clean) {
    return {
      emirate: 'GENERIC_UAE',
      shortCode: 'UAE',
      emirateNameEn: 'U.A.E',
      emirateNameAr: 'الإمارات',
      categoryOrCode: '',
      number: '—',
      raw: '—',
    };
  }

  const firstTokenMatch = clean.match(/^([A-Z]{2,4})\b(.*)$/);
  const prefix = firstTokenMatch?.[1] || '';
  const rest = (firstTokenMatch?.[2] || '').trim();
  const restTokens = rest.split(/[\s-]+/).filter(Boolean);

  if (prefix === 'RAK' || prefix === 'RK') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'RAS_AL_KHAIMAH',
      shortCode: 'RAK',
      emirateNameEn: 'RAS AL KHAIMAH',
      emirateNameAr: 'رأس الخيمة',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('RAK', code, num),
    };
  }

  if (prefix === 'FU' || prefix === 'FUJ') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'FUJAIRAH',
      shortCode: 'FUJ',
      emirateNameEn: 'FUJAIRAH',
      emirateNameAr: 'الفجيرة',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('FU', code, num),
    };
  }

  if (prefix === 'AJ' || prefix === 'AJM') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'AJMAN',
      shortCode: 'AJM',
      emirateNameEn: 'AJMAN',
      emirateNameAr: 'عجمان',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('AJM', code, num),
    };
  }

  if (prefix === 'SHJ' || prefix === 'SH') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'SHARJAH',
      shortCode: 'SHJ',
      emirateNameEn: 'SHARJAH',
      emirateNameAr: 'الشارقة',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('SHJ', code, num),
    };
  }

  if (prefix === 'UAQ' || prefix === 'UQ') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'UMM_AL_QUWAIN',
      shortCode: 'UAQ',
      emirateNameEn: 'UMM AL QUWAIN',
      emirateNameAr: 'أم القيوين',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('UAQ', code, num),
    };
  }

  if (prefix === 'DXB' || prefix === 'DU') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'DUBAI',
      shortCode: 'DXB',
      emirateNameEn: 'DUBAI',
      emirateNameAr: 'دبـي',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('DXB', code, num),
    };
  }

  if (prefix === 'AD' || prefix === 'AUH' || prefix === 'AZ') {
    const { code, num } = splitPlateCodeAndNumber(restTokens);
    return {
      emirate: 'ABU_DHABI',
      shortCode: 'AD',
      emirateNameEn: 'ABU DHABI',
      emirateNameAr: 'أبوظبي',
      categoryOrCode: code,
      number: num,
      raw: formatParsedRaw('AD', code, num),
    };
  }

  // No explicit emirate prefix (e.g., "1231", "715") — render as neutral UAE plate, NEVER fake Abu Dhabi red band
  const allTokens = clean.split(/[\s-]+/).filter(Boolean);
  const { code, num } = splitPlateCodeAndNumber(allTokens);
  return {
    emirate: 'GENERIC_UAE',
    shortCode: 'UAE',
    emirateNameEn: 'U.A.E',
    emirateNameAr: 'الإمارات',
    categoryOrCode: code,
    number: num,
    raw: formatParsedRaw('', code, num, false),
  };
}

/**
 * Authentic 7-Emirate UAE License Plate Component
 * - Abu Dhabi (AD): Signature Crimson Red Left Band (#C8102E) with white category & "أبوظبي / U.A.E AD"
 * - Ras Al Khaimah (RAK): Authentic white reflective plate with bold digits, "رأس الخيمة / RAK", bold letter code (e.g. M), & "الإمارات / UAE"
 * - Fujairah (FUJ), Dubai (DXB), Ajman (AJM), Sharjah (SHJ), Umm Al Quwain (UAQ): Authentic Emirate branding & letter/category badge
 */
export function UaeLicensePlate({
  plate,
  size = 'md',
  className = '',
}: {
  plate?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const parsed = parseUaePlate(plate);
  const isAd = parsed.emirate === 'ABU_DHABI';
  const isRak = parsed.emirate === 'RAS_AL_KHAIMAH';

  // Authentic Ras Al Khaimah (RAK) square/stacked layout matching real UAE RAK plate
  if (isRak) {
    if (size === 'sm') {
      return (
        <div
          dir="ltr"
          className={`inline-flex items-stretch rounded-[5px] border-2 border-slate-900 bg-white text-slate-950 shadow-sm overflow-hidden font-mono select-none ${className}`}
        >
          <div className="bg-slate-50 text-slate-950 px-1.5 py-0.5 flex flex-col items-center justify-center leading-none border-r border-slate-900 min-w-[32px]">
            <span className="text-[6.5px] font-bold tracking-tight">رأس الخيمة</span>
            <span className="text-[10px] font-black">{parsed.categoryOrCode}</span>
            <span className="text-[6.5px] font-extrabold tracking-wider">RAK</span>
          </div>
          <div className="px-2 py-0.5 flex flex-col items-center justify-center bg-white leading-none">
            <span className="text-xs font-black tracking-wider text-slate-950">{parsed.number}</span>
            <span className="text-[6px] font-bold text-slate-600 tracking-widest">UAE</span>
          </div>
        </div>
      );
    }

    if (size === 'lg') {
      return (
        <div
          dir="ltr"
          className={`inline-flex flex-col items-center justify-between rounded-lg border-[2.5px] border-slate-900 bg-gradient-to-b from-white via-slate-50 to-slate-100 text-slate-950 shadow-md px-4 py-1.5 min-w-[172px] font-mono select-none ${className}`}
        >
          <div className="text-2xl font-black tracking-[0.14em] text-slate-950 leading-none">
            {parsed.number}
          </div>
          <div className="w-full flex items-end justify-between gap-3 mt-1 pt-0.5 border-t border-slate-200/80">
            <div className="flex flex-col items-start leading-tight">
              <span className="text-[8.5px] font-bold text-slate-800">رأس الخيمة</span>
              <span className="text-[9px] font-black tracking-wider text-slate-950">RAK</span>
            </div>
            <span className="text-xl font-black leading-none text-slate-950">
              {parsed.categoryOrCode}
            </span>
            <div className="flex flex-col items-end leading-tight">
              <span className="text-[8.5px] font-bold text-slate-800">الإمارات</span>
              <span className="text-[9px] font-black tracking-wider text-slate-950">UAE</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        dir="ltr"
        className={`inline-flex items-stretch rounded-md border-2 border-slate-900 bg-white text-slate-950 shadow-sm overflow-hidden font-mono select-none ${className}`}
      >
        <div className="bg-slate-50 text-slate-950 px-2 py-1 flex flex-col items-center justify-between border-r-2 border-slate-900 min-w-[48px] leading-none">
          <span className="text-[7px] font-bold">رأس الخيمة</span>
          <span className="text-xs font-black my-0.5">{parsed.categoryOrCode}</span>
          <span className="text-[6.5px] font-extrabold tracking-wider">RAK · UAE</span>
        </div>
        <div className="px-2.5 py-1 flex items-center justify-center bg-white min-w-[74px]">
          <span className="text-sm font-black tracking-widest text-slate-950">{parsed.number}</span>
        </div>
      </div>
    );
  }

  if (size === 'sm') {
    return (
      <div
        dir="ltr"
        className={`inline-flex items-stretch rounded-[5px] border-2 border-slate-900 bg-white text-slate-950 shadow-sm overflow-hidden font-mono select-none ${className}`}
      >
        {isAd ? (
          <div className="bg-[#C8102E] text-white px-1.5 py-0.5 flex flex-col items-center justify-center leading-none border-r border-slate-900 min-w-[28px]">
            <span className="text-[7px] font-bold tracking-tight">أبوظبي</span>
            {parsed.categoryOrCode ? (
              <span className="text-[10px] font-black">{parsed.categoryOrCode}</span>
            ) : (
              <span className="text-[7px] font-extrabold tracking-wider">AD</span>
            )}
          </div>
        ) : (
          <div className="bg-slate-100 text-slate-950 px-1.5 py-0.5 flex flex-col items-center justify-center leading-none border-r border-slate-900 min-w-[30px]">
            <span className="text-[7px] font-extrabold uppercase">{parsed.shortCode}</span>
            {parsed.categoryOrCode ? (
              <span className="text-[10px] font-black">{parsed.categoryOrCode}</span>
            ) : null}
          </div>
        )}
        <div className="px-2 py-0.5 flex items-center justify-center bg-white">
          <span className="text-xs font-black tracking-wider text-slate-950">{parsed.number}</span>
        </div>
      </div>
    );
  }

  if (size === 'lg') {
    return (
      <div
        dir="ltr"
        className={`inline-flex items-stretch rounded-lg border-[2.5px] border-slate-900 bg-white text-slate-950 shadow-md overflow-hidden font-mono select-none ${className}`}
      >
        {isAd ? (
          <div className="bg-[#C8102E] text-white px-3 py-1.5 flex flex-col items-center justify-between border-r-2 border-slate-900 min-w-[68px]">
            <div className="flex items-center justify-between w-full gap-1">
              <span className="text-[9px] font-extrabold tracking-tighter">أبوظبي</span>
              <span className="text-[8px] font-bold opacity-90">U.A.E</span>
            </div>
            {parsed.categoryOrCode ? (
              <span className="text-lg font-black leading-none my-0.5">{parsed.categoryOrCode}</span>
            ) : (
              <span className="text-sm font-black leading-none my-1 tracking-wider">AD</span>
            )}
            <span className="text-[7px] font-bold tracking-widest uppercase opacity-95">ABU DHABI</span>
          </div>
        ) : (
          <div className="bg-slate-50 text-slate-950 px-3 py-1.5 flex flex-col items-center justify-between border-r-2 border-slate-900 min-w-[68px]">
            <span className="text-[10px] font-black tracking-tight">{parsed.emirateNameAr}</span>
            {parsed.categoryOrCode ? (
              <span className="text-lg font-black leading-none my-0.5">{parsed.categoryOrCode}</span>
            ) : (
              <span className="text-xs font-black leading-none my-1 tracking-wider text-slate-700">{parsed.shortCode}</span>
            )}
            <span className="text-[7.5px] font-extrabold tracking-widest uppercase">{parsed.emirateNameEn}</span>
          </div>
        )}
        <div className="px-4 py-1.5 flex items-center justify-center bg-gradient-to-b from-white via-slate-50 to-slate-100 min-w-[118px]">
          <span className="text-2xl font-black tracking-[0.14em] text-slate-950">{parsed.number}</span>
        </div>
      </div>
    );
  }

  // Medium default
  return (
    <div
      dir="ltr"
      className={`inline-flex items-stretch rounded-md border-2 border-slate-900 bg-white text-slate-950 shadow-sm overflow-hidden font-mono select-none ${className}`}
    >
      {isAd ? (
        <div className="bg-[#C8102E] text-white px-2 py-1 flex flex-col items-center justify-between border-r-2 border-slate-900 min-w-[46px] leading-none">
          <span className="text-[8px] font-bold">أبوظبي</span>
          {parsed.categoryOrCode ? (
            <span className="text-xs font-black my-0.5">{parsed.categoryOrCode}</span>
          ) : null}
          <span className="text-[6px] font-bold tracking-wider">AD</span>
        </div>
      ) : (
        <div className="bg-slate-100 text-slate-950 px-2 py-1 flex flex-col items-center justify-between border-r-2 border-slate-900 min-w-[46px] leading-none">
          <span className="text-[8px] font-bold">{parsed.emirateNameAr}</span>
          {parsed.categoryOrCode ? (
            <span className="text-xs font-black my-0.5">{parsed.categoryOrCode}</span>
          ) : null}
          <span className="text-[6px] font-extrabold tracking-wider">{parsed.shortCode}</span>
        </div>
      )}
      <div className="px-2.5 py-1 flex items-center justify-center bg-white min-w-[74px]">
        <span className="text-sm font-black tracking-widest text-slate-950">{parsed.number}</span>
      </div>
    </div>
  );
}

/**
 * Custom Vector Icon Shape for the Autonomous Quadruped Patrol Robot (RMS)
 */
export function PatrolRobotSvgIcon({
  className = 'w-6 h-6',
  active = true,
}: {
  className?: string;
  active?: boolean;
}) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className}>
      {/* LiDAR top dome */}
      <rect x="20" y="5" width="8" height="5" rx="2" fill={active ? '#10B981' : '#F59E0B'} />
      <line x1="24" y1="10" x2="24" y2="14" stroke="#E2E8F0" strokeWidth="2.2" />
      {/* Robot chassis body */}
      <path
        d="M12 16C12 14.3431 13.3431 13 15 13H35C36.6569 13 38 14.3431 38 16V22C38 23.6569 36.6569 25 35 25H15C13.3431 25 12 23.6569 12 22V16Z"
        fill="#0F172A"
        stroke="#38BDF8"
        strokeWidth="2"
      />
      {/* Head / Optical ANPR dual cameras on front right */}
      <circle cx="34" cy="18" r="2.2" fill="#38BDF8" />
      <rect x="16" y="17" width="12" height="4" rx="1.5" fill="#10B981" />
      {/* 4 articulated quadruped legs */}
      <path
        d="M16 25L12 33L15 41"
        stroke="#94A3B8"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 25L18 33L20 41"
        stroke="#CBD5E1"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M29 25L32 33L30 41"
        stroke="#94A3B8"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M34 25L38 33L35 41"
        stroke="#CBD5E1"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Foot pads */}
      <circle cx="15" cy="41" r="2" fill="#10B981" />
      <circle cx="20" cy="41" r="2" fill="#10B981" />
      <circle cx="30" cy="41" r="2" fill="#10B981" />
      <circle cx="35" cy="41" r="2" fill="#10B981" />
    </svg>
  );
}

/**
 * Custom Vector Icon Shape for the Mobile ANPR Patrol Vehicle SUV (VEH-PATROL-01)
 */
export function PatrolVehicleSvgIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className}>
      {/* Roof ANPR Lightbar + Dual LPR pods */}
      <rect x="17" y="8" width="14" height="4" rx="2" fill="#EF4444" />
      <rect x="22" y="8" width="4" height="4" fill="#3B82F6" />
      <path d="M20 12L19 15H29L28 12" fill="#64748B" />
      {/* Patrol SUV Body */}
      <path
        d="M8 24L13 15H35L40 24H43C44.1 24 45 24.9 45 26V33C45 34.1 44.1 35 43 35H5C3.9 35 3 34.1 3 33V26C3 24.9 3.9 24 5 24H8Z"
        fill="#0F172A"
        stroke="#38BDF8"
        strokeWidth="2"
      />
      {/* Windshield & Windows */}
      <path d="M15 17H23V23H11.5L15 17Z" fill="#38BDF8" fillOpacity="0.7" />
      <path d="M25 17H33L36.5 23H25V17Z" fill="#38BDF8" fillOpacity="0.7" />
      {/* SAAED Patrol Stripe */}
      <rect x="6" y="27" width="36" height="3" rx="1" fill="#10B981" />
      {/* Wheels */}
      <circle cx="13" cy="35" r="5" fill="#1E293B" stroke="#E2E8F0" strokeWidth="2" />
      <circle cx="35" cy="35" r="5" fill="#1E293B" stroke="#E2E8F0" strokeWidth="2" />
    </svg>
  );
}

export interface VehicleIntelligenceProfile {
  ownerNameEn: string;
  ownerNameAr: string;
  trafficFileNo: string;
  emirateLabelEn: string;
  emirateLabelAr: string;
  vehicleMakeModel: string;
  vehicleColorEn: string;
  vehicleColorAr: string;
  vehicleYear: number;
  securityStatus: 'WANTED' | 'ACTIVE_CASE' | 'CLEAR';
  warrantTitleEn: string;
  warrantTitleAr: string;
  warrantDetailEn: string;
  warrantDetailAr: string;
  unpaidFinesCount: number;
  blackPoints: number;
  photoUrl: string;
}

const KNOWN_PROFILES: Record<
  string,
  Omit<VehicleIntelligenceProfile, 'emirateLabelEn' | 'emirateLabelAr'>
> = {
  'AD 5 12345': {
    ownerNameEn: 'Mansour Saeed Al Nahyan',
    ownerNameAr: 'منصور سعيد آل نهيان',
    trafficFileNo: 'TF-AD-10948211',
    vehicleMakeModel: 'Mercedes-Benz E300 AMG Line',
    vehicleColorEn: 'Obsidian Black Metallic',
    vehicleColorAr: 'أسود ميتاليك',
    vehicleYear: 2025,
    securityStatus: 'CLEAR',
    warrantTitleEn: 'No Active Security or Traffic Alerts',
    warrantTitleAr: 'السجل المروري والأمني سليم — لا توجد تعاميم',
    warrantDetailEn: 'Verified paid Mawaqif digital session. Valid Mulkiya registration through Nov 2027.',
    warrantDetailAr: 'جلسة وقوف رقمية مسددة وفعالة. ملكية المركبة سارية حتى نوفمبر 2027.',
    unpaidFinesCount: 0,
    blackPoints: 0,
    photoUrl: anprCameraFeedA,
  },
  'AD 17 48216': {
    ownerNameEn: 'Khalid Mohammed Al Mazrouei',
    ownerNameAr: 'خالد محمد المزروعي',
    trafficFileNo: 'TF-AD-20491834',
    vehicleMakeModel: 'Nissan Patrol Platinum V8',
    vehicleColorEn: 'Pearl White',
    vehicleColorAr: 'أبيض لؤلؤي',
    vehicleYear: 2024,
    securityStatus: 'CLEAR',
    warrantTitleEn: 'VIP Annual Permit Holder · Clear Record',
    warrantTitleAr: 'حامل تصريح سنوي معتمد · سجل خالٍ من المخالفات',
    warrantDetailEn: 'Authorized corporate permit for Zone A. Zero outstanding security alerts.',
    warrantDetailAr: 'تصريح وقوف سنوي معتمد للمنطقة A. لا توجد بلاغات أو قيود أمنية.',
    unpaidFinesCount: 0,
    blackPoints: 0,
    photoUrl: anprCameraFeedB,
  },
  'AD 23456': {
    ownerNameEn: 'Tariq Rashid Al Dhaheri',
    ownerNameAr: 'طارق راشد الظاهري',
    trafficFileNo: 'TF-AD-88310492',
    vehicleMakeModel: 'Mercedes-Benz GLE 450',
    vehicleColorEn: 'Obsidian Black',
    vehicleColorAr: 'أسود أوبسيديان',
    vehicleYear: 2025,
    securityStatus: 'WANTED',
    warrantTitleEn: 'WANTED VEHICLE · Repeat Evader & Expired Session',
    warrantTitleAr: 'مركبة مطلوبة للمتابعة · تجاوز متكرر وانتهاء جلسة الوقوف',
    warrantDetailEn:
      'Flagged in SAAED Traffic Intelligence Ledger: 3 unpaid parking enforcement citations + expired session in Slot A04.',
    warrantDetailAr:
      'مدرجة في قائمة المتابعة المرورية لدى ساعد: 3 مخالفات سابقة غير مسددة مع انتهاء جلسة الوقوف في الموقف A04.',
    unpaidFinesCount: 3,
    blackPoints: 4,
    photoUrl: '/assets/images/violation_evidence_suv_1794650503324.jpg',
  },
  'DXB B 67890': {
    ownerNameEn: 'Hamdan Abdullah Al Falasi',
    ownerNameAr: 'حمدان عبدالله الفلاسي',
    trafficFileNo: 'TF-DXB-50291844',
    vehicleMakeModel: 'BMW X5 M-Sport xDrive40i',
    vehicleColorEn: 'Brooklyn Grey',
    vehicleColorAr: 'رمادي معدني',
    vehicleYear: 2025,
    securityStatus: 'CLEAR',
    warrantTitleEn: 'RTA / SAAED Inter-Emirate Active Session',
    warrantTitleAr: 'جلسة وقوف فعالة ومعتمدة بين الإمارات',
    warrantDetailEn: 'Active mobile parking ticket verified via unified UAE plate ledger.',
    warrantDetailAr: 'تذكرة وقوف إلكترونية سارية وتم التحقق منها عبر الربط الموحد للوحات.',
    unpaidFinesCount: 0,
    blackPoints: 0,
    photoUrl: anprCameraFeedA,
  },
  'AD 5 67890': {
    ownerNameEn: 'Fatima Sultan Al Qubaisi',
    ownerNameAr: 'فاطمة سلطان القبيسي',
    trafficFileNo: 'TF-AD-33910421',
    vehicleMakeModel: 'Mercedes-Benz S-Class Sedan',
    vehicleColorEn: 'Iridium Silver Metallic',
    vehicleColorAr: 'فضي ميتاليك',
    vehicleYear: 2024,
    securityStatus: 'ACTIVE_CASE',
    warrantTitleEn: 'Active Compliance Case · Unpaid Bay Occupancy',
    warrantTitleAr: 'حالة عدم امتثال نشطة · إشغال موقف بدون سداد',
    warrantDetailEn: 'Vehicle detected in Slot B04 without an active payment session. Currently in grace verification window.',
    warrantDetailAr: 'تم رصد المركبة في الموقف B04 دون جلسة سداد فعالة. تخضع حالياً لمهلة التحقق الذكي.',
    unpaidFinesCount: 1,
    blackPoints: 0,
    photoUrl: '/assets/images/violation_evidence_sedan_1794650503530.jpg',
  },
  'DXB M 33901': {
    ownerNameEn: 'Saeed Obaid Al Tayer',
    ownerNameAr: 'سعيد عبيد الطاير',
    trafficFileNo: 'TF-DXB-77412098',
    vehicleMakeModel: 'Porsche Cayenne Coupe GTS',
    vehicleColorEn: 'Chalk White',
    vehicleColorAr: 'أبيض طباشيري',
    vehicleYear: 2025,
    securityStatus: 'CLEAR',
    warrantTitleEn: 'Registered Commercial Visitor · Clear Record',
    warrantTitleAr: 'زائر تجاري مسجل · سجل مروري سليم',
    warrantDetailEn: 'Valid hourly digital payment confirmed for Commercial Plaza South.',
    warrantDetailAr: 'سداد رقمي بالساعة مؤكد لمنطقة الساحة التجارية الجنوبية.',
    unpaidFinesCount: 0,
    blackPoints: 0,
    photoUrl: anprCameraFeedA,
  },
  'DXB E 8595': {
    ownerNameEn: 'Yousef Kareem Al Hashemi',
    ownerNameAr: 'يوسف كريم الهاشمي',
    trafficFileNo: 'TF-DXB-99102841',
    vehicleMakeModel: 'Geely Monjaro SUV',
    vehicleColorEn: 'Dark Grey Metallic',
    vehicleColorAr: 'رمادي داكن ميتاليك',
    vehicleYear: 2025,
    securityStatus: 'WANTED',
    warrantTitleEn: 'HIGH PRIORITY WANTED · Security Circular & Confirmed Violation',
    warrantTitleAr: 'تعميم أمني ومروري عالي الأولوية · مركبة مطلوبة ومخالفة مؤكدة',
    warrantDetailEn:
      'Active security circular #SC-2026-884 + confirmed 10-minute robotic re-inspection violation.',
    warrantDetailAr:
      'بلاغ وتعميم مروري نشط رقم #SC-2026-884 بالإضافة إلى مخالفة مؤكدة بعد إعادة الفحص بواسطة الروبوت.',
    unpaidFinesCount: 5,
    blackPoints: 8,
    photoUrl:
      'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/36aac5db-ac0a-454c-a7d0-5bcdc4ad5578/photo-1.jpg',
  },
  'DXB K 90214': {
    ownerNameEn: 'Noora Majid Al Ghurair',
    ownerNameAr: 'نورة ماجد الغرير',
    trafficFileNo: 'TF-DXB-61829301',
    vehicleMakeModel: 'Tesla Model Y Performance',
    vehicleColorEn: 'Deep Blue Metallic',
    vehicleColorAr: 'أزرق داكن ميتاليك',
    vehicleYear: 2025,
    securityStatus: 'CLEAR',
    warrantTitleEn: 'Authorized EV Green Permit · Clear Record',
    warrantTitleAr: 'تصريح مركبة كهربائية EV معتمد · سجل سليم',
    warrantDetailEn: 'Registered zero-emission vehicle with active charging & parking session.',
    warrantDetailAr: 'مركبة كهربائية مسجلة مع جلسة شحن ووقوف نشطة.',
    unpaidFinesCount: 0,
    blackPoints: 0,
    photoUrl: anprCameraFeedB,
  },
  'AJM A 10425': {
    ownerNameEn: 'Hamdan Rashid Al Nuaimi',
    ownerNameAr: 'حمدان راشد النعيمي',
    trafficFileNo: 'TF-AJM-44810425',
    vehicleMakeModel: 'Toyota Camry Sedan',
    vehicleColorEn: 'Silver Metallic',
    vehicleColorAr: 'فضي ميتاليك',
    vehicleYear: 2024,
    securityStatus: 'ACTIVE_CASE',
    warrantTitleEn: 'Active Case · Optical Capture Verified AJM A 10425',
    warrantTitleAr: 'حالة قيد المراجعة · اللوحة المعتمدة عجمان A 10425',
    warrantDetailEn: 'Silver Toyota Camry optically verified as Ajman A 10425 during robotic site patrol.',
    warrantDetailAr: 'تم التحقق البصري من المركبة تويوتا كامري فضي بلوحة عجمان A 10425 أثناء الدورية.',
    unpaidFinesCount: 1,
    blackPoints: 0,
    photoUrl:
      'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/integration-check/pms-photo-b230b6e1146d.png',
  },
  'AJM C 61031': {
    ownerNameEn: 'Saeed Mohammed Al Suwaidi',
    ownerNameAr: 'سعيد محمد السويدي',
    trafficFileNo: 'TF-AJM-6103104',
    vehicleMakeModel: 'Kia Soul Crossover',
    vehicleColorEn: 'Aurora Black',
    vehicleColorAr: 'أسود لامع',
    vehicleYear: 2024,
    securityStatus: 'ACTIVE_CASE',
    warrantTitleEn: 'Active Case · Optical Capture Verified AJM C 61031',
    warrantTitleAr: 'حالة قيد المراجعة · اللوحة المعتمدة عجمان C 61031',
    warrantDetailEn: 'Black Kia Soul optically verified as Ajman C 61031 during patrol inspection.',
    warrantDetailAr: 'تم التحقق البصري من المركبة كيا سول سوداء بلوحة عجمان C 61031.',
    unpaidFinesCount: 1,
    blackPoints: 0,
    photoUrl:
      'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/c5065662-c01e-423b-8f31-a2de26d6845e/photo-1.jpg',
  },
  'DXB I 78345': {
    ownerNameEn: 'Rashid Ali Al Nuaimi',
    ownerNameAr: 'راشد علي النعيمي',
    trafficFileNo: 'TF-DXB-71978345',
    vehicleMakeModel: 'Nissan Patrol Platinum',
    vehicleColorEn: 'Slate Grey Metallic',
    vehicleColorAr: 'رمادي معدني',
    vehicleYear: 2024,
    securityStatus: 'WANTED',
    warrantTitleEn: 'WANTED · Unauthorized EV Charging Bay Occupation',
    warrantTitleAr: 'مركبة مطلوبة للضبط · إشغال غير مصرح لموقف شحن كهربائي EV',
    warrantDetailEn: 'Combustion SUV occupying dedicated EV Fast-Charger Slot D06 without EV permit.',
    warrantDetailAr: 'مركبة وقود تقليدي تشغل موقف الشحن الكهربائي السريع D06 دون تصريح.',
    unpaidFinesCount: 2,
    blackPoints: 2,
    photoUrl: '/assets/images/violation_evidence_ev_1794650505121.jpg',
  },
  'RAK M 88041': {
    ownerNameEn: 'Rashid Salem Al Qasimi',
    ownerNameAr: 'راشد سالم القاسمي',
    trafficFileNo: 'TF-RAK-8804109',
    vehicleMakeModel: 'Kia Sportage SUV',
    vehicleColorEn: 'Pearl White',
    vehicleColorAr: 'أبيض لؤلؤي',
    vehicleYear: 2024,
    securityStatus: 'ACTIVE_CASE',
    warrantTitleEn: 'RMS Live Patrol Detection · Verified Plate RAK M 88041',
    warrantTitleAr: 'رصد روبوت RMS المباشر · اللوحة المعتمدة رأس الخيمة M 88041',
    warrantDetailEn: 'Detected by rms-ajman-01 during autonomous site patrol. Plate verified against optical capture as Ras Al Khaimah M 88041.',
    warrantDetailAr: 'تم رصد المركبة بواسطة روبوت rms-ajman-01 وتم التحقق من اللوحة البصرية: رأس الخيمة M 88041.',
    unpaidFinesCount: 1,
    blackPoints: 0,
    photoUrl:
      'https://12bfec45-d5a4-4153-bb0c-e2208c3df84c.selstorage.ru/rms-ajman-01/09a02bff-8103-4b6a-acc3-6be2e44a010e/photo-1.jpg',
  },
};

export function getVehicleProfileForSpace(
  space: ParkingSpace,
  linkedCase?: InspectionCase | null,
  registeredVehicles?: RegisteredVehicleRecord[],
  allCases?: InspectionCase[]
): VehicleIntelligenceProfile {
  const parsed = parseUaePlate(space.plate);
  const codeSuffixEn = parsed.categoryOrCode ? ` · Code ${parsed.categoryOrCode}` : '';
  const catSuffixEn = parsed.categoryOrCode ? ` · Category ${parsed.categoryOrCode}` : '';
  const codeSuffixAr = parsed.categoryOrCode ? ` · الرمز ${parsed.categoryOrCode}` : '';
  const catSuffixAr = parsed.categoryOrCode ? ` · الفئة ${parsed.categoryOrCode}` : '';

  const emirateLabelEn =
    parsed.emirate === 'ABU_DHABI'
      ? `Abu Dhabi${catSuffixEn} (Red Band)`
      : parsed.emirate === 'RAS_AL_KHAIMAH'
        ? `Ras Al Khaimah${codeSuffixEn} (UAE RAK)`
        : parsed.emirate === 'FUJAIRAH'
          ? `Fujairah${codeSuffixEn} (UAE FUJ)`
          : parsed.emirate === 'AJMAN'
            ? `Ajman${codeSuffixEn} (UAE AJM)`
            : parsed.emirate === 'SHARJAH'
              ? `Sharjah${catSuffixEn} (UAE SHJ)`
              : parsed.emirate === 'UMM_AL_QUWAIN'
                ? `Umm Al Quwain${codeSuffixEn} (UAE UAQ)`
                : parsed.emirate === 'DUBAI'
                  ? `Dubai${codeSuffixEn} (White/Black)`
                  : `UAE Plate${codeSuffixEn}`;
  const emirateLabelAr =
    parsed.emirate === 'ABU_DHABI'
      ? `أبوظبي${catSuffixAr} (اللوحة الحمراء)`
      : `${parsed.emirateNameAr}${codeSuffixAr}`;

  const normPlate = (p: string) => p.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const spacePlateKey = space.plate ? normPlate(space.plate) : '';

  const caseMatchesPlate =
    Boolean(linkedCase) &&
    Boolean(spacePlateKey) &&
    normPlate(linkedCase!.plate) === spacePlateKey;
  const matchedCasePhoto = caseMatchesPlate
    ? linkedCase?.repeatObservation?.imageUrl || linkedCase?.initialObservation?.imageUrl
    : undefined;

  const realPhotoUrl = (() => {
    if (space.status === 'free' && !space.plate) return '';
    const localFirst =
      space.photoUrl?.startsWith('data:image/')
        ? space.photoUrl
        : matchedCasePhoto?.startsWith('data:image/')
          ? matchedCasePhoto
          : space.photoUrl || matchedCasePhoto || '';
    if (
      !localFirst ||
      /(violation_evidence_|anpr_camera_feed_|robot_patrol_feed_|mobile_anpr_patrol_)/i.test(localFirst)
    ) {
      return '';
    }
    return localFirst;
  })();

  const isViolation = space.status === 'violation';
  const hasCase = Boolean(linkedCase && caseMatchesPlate) || space.status === 'awaiting_review';
  const realUnpaidFinesCount =
    spacePlateKey && Array.isArray(allCases)
      ? allCases.filter(
          (c) =>
            normPlate(c.plate) === spacePlateKey &&
            c.stage !== 'rejected' &&
            (!c.settlementStatus || c.settlementStatus === 'unpaid')
        ).length
      : linkedCase && caseMatchesPlate && linkedCase.stage !== 'rejected' && (!linkedCase.settlementStatus || linkedCase.settlementStatus === 'unpaid')
        ? 1
        : 0;

  // 1. Unified Real Customer Database Match (ALWAYS takes priority — zero fake/hardcoded overrides!)
  const registered =
    spacePlateKey && Array.isArray(registeredVehicles)
      ? registeredVehicles.find((rv) => normPlate(rv.plate) === spacePlateKey)
      : undefined;

  if (registered) {
    return {
      ownerNameEn: registered.ownerNameEn,
      ownerNameAr: registered.ownerNameAr,
      trafficFileNo: registered.ownerId || `CUST-${parsed.shortCode}`,
      emirateLabelEn,
      emirateLabelAr,
      vehicleMakeModel: registered.model || registered.vehicleType || space.vehicleType || 'Registered Vehicle',
      vehicleColorEn: registered.color || '—',
      vehicleColorAr: registered.color || '—',
      vehicleYear: new Date().getFullYear(),
      securityStatus: isViolation ? 'WANTED' : hasCase ? 'ACTIVE_CASE' : 'CLEAR',
      warrantTitleEn: isViolation
        ? 'ENFORCEMENT ALERT · Active Violation'
        : hasCase
          ? 'Compliance Case Under Review'
          : 'Registered Customer · Record Clear',
      warrantTitleAr: isViolation
        ? 'تنبيه مخالفة · مخالفة وقوف نشطة'
        : hasCase
          ? 'حالة امتثال قيد المراجعة'
          : 'عميل مسجل · السجل سليم',
      warrantDetailEn: isViolation
        ? `Confirmed non-compliance in Slot ${space.code} (${registered.ownerNameEn}).`
        : hasCase
          ? `Observed in Slot ${space.code} (${space.paymentStatus}) · Customer ID ${registered.ownerId}.`
          : `Verified registered customer vehicle (${registered.category}) in Slot ${space.code}.`,
      warrantDetailAr: isViolation
        ? `مخالفة مؤكدة في الموقف ${space.code} (${registered.ownerNameAr}).`
        : hasCase
          ? `مرصود في الموقف ${space.code} (${space.paymentStatus}) · رقم العميل ${registered.ownerId}.`
          : `مركبة عميل مسجل (${registered.category}) في الموقف ${space.code}.`,
      unpaidFinesCount: Math.max(registered.unpaidFinesCount, realUnpaidFinesCount),
      blackPoints: 0,
      photoUrl: realPhotoUrl,
    };
  }

  // 2. Unregistered / External Vehicle (show ONLY real observed telemetry — no invented fake names or fake fines!)
  const hasRealVehicleType =
    space.vehicleType && !/^UAE\s*\([A-Z]+\)$/i.test(space.vehicleType.trim());
  return {
    ownerNameEn: 'Unregistered Customer (Walk-In / External)',
    ownerNameAr: 'مركبة غير مسجلة في تطبيق العميل',
    trafficFileNo: space.sourceId ? `SRC-${space.sourceId}` : `UNREG-${parsed.shortCode || 'UAE'}`,
    emirateLabelEn,
    emirateLabelAr,
    vehicleMakeModel: hasRealVehicleType ? space.vehicleType! : `Observed Vehicle (${emirateLabelEn})`,
    vehicleColorEn: 'Not recorded',
    vehicleColorAr: 'غير مسجل',
    vehicleYear: new Date().getFullYear(),
    securityStatus: isViolation ? 'WANTED' : hasCase ? 'ACTIVE_CASE' : 'CLEAR',
    warrantTitleEn: isViolation
      ? 'ENFORCEMENT ALERT · Bay Violation'
      : hasCase
        ? 'Active Compliance Case Under Review'
        : 'Observed Vehicle · No Open Violation',
    warrantTitleAr: isViolation
      ? 'تنبيه مخالفة · مخالفة وقوف'
      : hasCase
        ? 'حالة امتثال نشطة قيد المراجعة'
        : 'مركبة مرصودة · لا توجد مخالفات',
    warrantDetailEn: isViolation
      ? `Non-compliance flagged in Slot ${space.code} (${space.sourceSystem}).`
      : hasCase
        ? `Observed in Slot ${space.code} (${space.paymentStatus}) via ${space.sourceSystem}.`
        : `Observed in Slot ${space.code} (${space.paymentStatus}) via ${space.sourceSystem}.`,
    warrantDetailAr: isViolation
      ? `تم رصد مخالفة في الموقف ${space.code} عبر ${space.sourceSystem}.`
      : hasCase
        ? `مرصود في الموقف ${space.code} (${space.paymentStatus}) عبر ${space.sourceSystem}.`
        : `مرصود في الموقف ${space.code} (${space.paymentStatus}) عبر ${space.sourceSystem}.`,
    unpaidFinesCount: realUnpaidFinesCount,
    blackPoints: 0,
    photoUrl: realPhotoUrl,
  };
}

export function SlotVehicleProfileModal({
  space,
  zone,
  linkedCase,
  registeredVehicles,
  allCases,
  lang,
  onClose,
  onDispatchRobot,
  onSimulateAnpr,
  onOpenCase,
  busyAction,
}: {
  space: ParkingSpace;
  zone?: ParkingZone;
  linkedCase?: InspectionCase | null;
  registeredVehicles?: RegisteredVehicleRecord[];
  allCases?: InspectionCase[];
  lang: Language;
  onClose: () => void;
  onDispatchRobot: (spaceId: string) => void;
  onSimulateAnpr: (spaceId: string, plate: string) => void;
  onOpenCase: (caseId: string) => void;
  busyAction: string | null;
}) {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const isRtl = isRtlLanguage(lang);
  const [inspectingSecurity, setInspectingSecurity] = useState(false);
  const [securityVerified, setSecurityVerified] = useState(false);

  const isOccupied = space.status !== 'free' && Boolean(space.plate);
  const profile = isOccupied
    ? getVehicleProfileForSpace(space, linkedCase, registeredVehicles, allCases)
    : null;
  const confPct = space.confidence <= 1 ? space.confidence * 100 : space.confidence;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleRunSecurityCheck = () => {
    setInspectingSecurity(true);
    setTimeout(() => {
      setInspectingSecurity(false);
      setSecurityVerified(true);
    }, 650);
  };

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="fixed inset-0 z-[100] bg-slate-950/45 dark:bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <motion.div
        dir={isRtl ? 'rtl' : 'ltr'}
        initial={{ opacity: 0, scale: 0.94, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 14 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.9 }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl p-[1.5px] rounded-[28px] shadow-[0_32px_90px_rgba(15,23,42,0.26)] ${
          !isOccupied
            ? 'bg-gradient-to-br from-emerald-400/70 via-white/95 to-sky-400/65 dark:from-emerald-500/45 dark:via-slate-700 dark:to-sky-500/40'
            : profile?.securityStatus === 'WANTED'
              ? 'bg-gradient-to-br from-[#E11D48]/80 via-white/95 to-amber-400/70 dark:from-rose-500/60 dark:via-slate-700 dark:to-amber-500/45'
              : 'bg-gradient-to-br from-[#0054A6]/70 via-white/95 to-teal-400/65 dark:from-sky-500/50 dark:via-slate-700 dark:to-emerald-500/45'
        }`}
      >
        <div className="rounded-[26.5px] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-2xl overflow-hidden flex flex-col max-h-[90vh]">
          {/* Clean Translucent Header — Zero Heavy Dark Background Block */}
          <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/75 dark:border-slate-800/80 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center font-mono text-sm font-black shrink-0 border ${
                  !isOccupied
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : profile?.securityStatus === 'WANTED'
                      ? 'bg-rose-500/12 border-rose-500/35 text-[#E11D48] dark:text-rose-300'
                      : profile?.securityStatus === 'ACTIVE_CASE'
                        ? 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300'
                        : 'bg-[#0054A6]/10 border-[#0054A6]/25 text-[#0054A6] dark:bg-sky-500/15 dark:border-sky-400/30 dark:text-sky-300'
                }`}
              >
                {space.code}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                    {isOccupied ? t.popupOccupiedTitle : t.popupEmptyTitle}
                  </h3>
                  <span
                    className={`text-[10px] font-mono font-extrabold uppercase px-2 py-0.5 rounded-lg border ${
                      !isOccupied
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-[#0054A6]/10 text-[#0054A6] dark:bg-sky-500/15 dark:text-sky-300 border-[#0054A6]/20 dark:border-sky-400/25'
                    }`}
                  >
                    {isOccupied ? t.popupSlotOccupiedBadge : t.popupSlotEmptyBadge}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap font-medium">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400" />
                    <span>{zone ? `${zone.code} · ${zone.name}` : space.zoneId}</span>
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 font-semibold">
                    {pickLang(lang, {
                      en: `Tariff: AED ${zone?.tariffPeakAed || 4}/hr`,
                      ar: `تعرفة الذروة: ${zone?.tariffPeakAed || 4} درهم/ساعة`,
                      ur: `ٹیرف: AED ${zone?.tariffPeakAed || 4}/گھنٹہ`,
                      ru: `Тариф: AED ${zone?.tariffPeakAed || 4}/ч`,
                    })}
                  </span>
                </div>
              </div>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.08, rotate: 90 }}
              whileTap={{ scale: 0.92 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              aria-label={t.popupCloseBtn}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </motion.button>
          </div>

          {/* Modal Body */}
          {isOccupied && profile ? (
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              {/* Row 1: UAE Plate + Owner Identity + Optical Capture Card */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                {/* Left 7 cols: Plate + Confidence + Owner & Vehicle Details */}
                <div className="md:col-span-7 rounded-2xl bg-slate-50/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between gap-3.5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        {t.recognizedPlate}
                      </div>
                      <UaeLicensePlate plate={space.plate} size="lg" />
                    </div>

                    <div className="text-end space-y-1.5">
                      <SpaceStatusLabel status={space.status} lang={lang} />
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          ANPR{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {confPct.toFixed(1)}%
                          </strong>
                        </div>
                        <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden ms-auto">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-emerald-500"
                            style={{ width: `${Math.min(100, confPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {t.popupOwnerLabel}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#0054A6] dark:text-sky-400 shrink-0" />
                        <span className="truncate">
                          {isAr ? profile.ownerNameAr : profile.ownerNameEn}
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {t.popupTrafficFileLabel}
                      </div>
                      <div className="font-mono font-bold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                        {profile.trafficFileNo}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {t.popupVehicleSpecLabel}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate">
                          {profile.vehicleMakeModel} ({isAr ? profile.vehicleColorAr : profile.vehicleColorEn})
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {t.popupEmirateLabel}
                      </div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 mt-1 truncate">
                        {isAr ? profile.emirateLabelAr : profile.emirateLabelEn}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 5 cols: Optical Camera Capture (hidden when slot is Free & Available) & Clean Session Telemetry */}
                <div className="md:col-span-5 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 flex flex-col justify-between">
                  {space.status !== 'free' && (
                    <div className="relative h-40 overflow-hidden bg-slate-200 dark:bg-slate-800">
                      {profile.photoUrl ? (
                        <>
                          <img
                            src={profile.photoUrl}
                            alt={space.plate || space.code}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />
                        </>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
                          <Camera className="w-6 h-6" />
                          <span className="text-[11px] font-medium">
                            {isAr ? 'لا توجد صورة مركبة' : 'No vehicle photo captured'}
                          </span>
                        </div>
                      )}
                      <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/88 dark:bg-slate-900/88 backdrop-blur-md text-slate-900 dark:text-white font-mono text-[10px] font-bold shadow-xs">
                          <Camera className="w-3 h-3 text-[#0054A6] dark:text-sky-400" />
                          <span>{space.sourceId || 'CAM-A01'}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500 text-white font-mono font-bold text-[10px] shadow-xs">
                          {space.code}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 text-[11px] font-medium">
                        {t.popupParkedSinceLabel}
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-sky-300 tabular-nums">
                        {new Date(space.lastObservedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="h-px bg-slate-200/70 dark:bg-slate-800" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 text-[11px] font-medium">
                        {t.popupEntitlementLabel}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                          space.paymentStatus === 'paid' || space.paymentStatus === 'permit'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : space.paymentStatus === 'expired' || space.paymentStatus === 'unpaid'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {space.paymentStatus === 'expired'
                          ? isAr
                            ? 'تذكرة منتهية'
                            : 'EXPIRED TICKET'
                          : space.paymentStatus.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Security, Wanted & Case Inspection Box */}
              <div
                className={`rounded-2xl border p-4 transition-all ${
                  profile.securityStatus === 'WANTED'
                    ? 'bg-white dark:bg-slate-900 border-rose-400/80 dark:border-rose-700'
                    : profile.securityStatus === 'ACTIVE_CASE'
                      ? 'bg-amber-50/85 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/70'
                      : 'bg-emerald-50/75 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-3 flex-wrap mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        profile.securityStatus === 'WANTED'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : profile.securityStatus === 'ACTIVE_CASE'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {profile.securityStatus === 'WANTED' ? (
                        <ShieldAlert className="w-5 h-5" />
                      ) : profile.securityStatus === 'ACTIVE_CASE' ? (
                        <AlertTriangle className="w-5 h-5" />
                      ) : (
                        <ShieldCheck className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {t.popupSecurityTitle}
                      </div>
                      <h4
                        className={`text-sm font-extrabold ${
                          profile.securityStatus === 'WANTED'
                            ? 'text-rose-700 dark:text-rose-300'
                            : profile.securityStatus === 'ACTIVE_CASE'
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {isAr ? profile.warrantTitleAr : profile.warrantTitleEn}
                      </h4>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ y: -1, scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleRunSecurityCheck}
                    disabled={inspectingSecurity}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer ${
                      profile.securityStatus !== 'CLEAR'
                        ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <FileSearch className={`w-3.5 h-3.5 ${inspectingSecurity ? 'animate-pulse' : ''}`} />
                    <span>{inspectingSecurity ? t.popupRunningCheckBtn : t.popupRunDeepCheckBtn}</span>
                  </motion.button>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {isAr ? profile.warrantDetailAr : profile.warrantDetailEn}
                </p>

                {/* Extra Ledger Counters when inspected or if wanted */}
                {(securityVerified || profile.securityStatus !== 'CLEAR' || linkedCase) && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs"
                  >
                    <div className="bg-white/90 dark:bg-slate-900/80 rounded-xl p-2.5 border border-slate-200/60 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {pickLang(lang, { en: 'Wanted Status', ar: 'حالة التعميم', ur: 'مطلوب اسٹیٹس', ru: 'Статус розыска' })}
                      </div>
                      <div
                        className={`font-mono font-bold mt-0.5 ${
                          profile.securityStatus === 'WANTED'
                            ? 'text-[#E11D48]'
                            : profile.securityStatus === 'ACTIVE_CASE'
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                        }`}
                      >
                        {profile.securityStatus === 'WANTED'
                          ? pickLang(lang, { en: 'WANTED / FLAGGED', ar: 'مطلوب أمنياً', ur: 'مطلوب / الرٹ', ru: 'В РОЗЫСКЕ' })
                          : profile.securityStatus === 'ACTIVE_CASE'
                            ? pickLang(lang, { en: 'ACTIVE CASE', ar: 'حالة نشطة', ur: 'فعال کیس', ru: 'АКТИВНОЕ ДЕЛО' })
                            : pickLang(lang, { en: 'CLEAR', ar: 'سجل نظيف', ur: 'کلیئر', ru: 'ЧИСТО' })}
                      </div>
                    </div>
                    <div className="bg-white/90 dark:bg-slate-900/80 rounded-xl p-2.5 border border-slate-200/60 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {pickLang(lang, { en: 'Unpaid Citations', ar: 'مخالفات غير مسددة', ur: 'غیر ادا شدہ جرمانے', ru: 'Неоплаченные' })}
                      </div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                        {profile.unpaidFinesCount}{' '}
                        {pickLang(lang, { en: 'fines', ar: 'مخالفات', ur: 'جرمانے', ru: 'штр.' })}
                      </div>
                    </div>
                    <div className="bg-white/90 dark:bg-slate-900/80 rounded-xl p-2.5 border border-slate-200/60 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {pickLang(lang, { en: 'Traffic Points', ar: 'النقاط المرورية', ur: 'ٹریفک پوائنٹس', ru: 'Штрафные баллы' })}
                      </div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                        {profile.blackPoints} {pickLang(lang, { en: 'pts', ar: 'نقطة', ur: 'پوائنٹس', ru: 'б.' })}
                      </div>
                    </div>
                    <div className="bg-white/90 dark:bg-slate-900/80 rounded-xl p-2.5 border border-slate-200/60 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase font-bold">
                        {pickLang(lang, { en: 'Linked Case ID', ar: 'رقم ملف الحالة', ur: 'متعلقہ کیس', ru: 'Связанное дело' })}
                      </div>
                      <div className="font-mono font-bold text-[#0054A6] dark:text-sky-400 mt-0.5">
                        {linkedCase ? linkedCase.id : pickLang(lang, { en: 'None', ar: 'لا يوجد', ur: 'کوئی نہیں', ru: 'Нет' })}
                        {linkedCase && typeof linkedCase.fineAed === 'number' && (
                          <span className="ms-1.5 text-rose-600 dark:text-rose-400">
                            (AED {linkedCase.fineAed})
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Clean Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-200/75 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1, scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onDispatchRobot(space.id)}
                    disabled={busyAction === 'robot'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-sm shadow-[#0054A6]/20 cursor-pointer"
                  >
                    <Bot className="w-4 h-4" />
                    <span>{busyAction === 'robot' ? t.dispatchingRobotBtn : t.dispatchRobotBtn}</span>
                  </motion.button>

                  {linkedCase && (
                    <motion.button
                      type="button"
                      whileHover={{ y: -1, scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => {
                        onClose();
                        onOpenCase(linkedCase.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-sm shadow-rose-500/20 cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      <span>
                        {t.reviewCaseBtn} ({linkedCase.id})
                      </span>
                    </motion.button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {t.popupCloseBtn}
                </button>
              </div>
            </div>
          ) : (
            /* Empty / Available Slot View */
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div className="bg-emerald-50/75 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {t.parkingSpace} {space.code} — {t.statusFree}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t.popupEmptyDesc}</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/50 px-2.5 py-1 rounded-xl">
                  100% {pickLang(lang, { en: 'READY', ar: 'متاح', ur: 'دستیاب', ru: 'ГОТОВО' })}
                </span>
              </div>

              {/* Quick Simulation of Abu Dhabi (Red) or Dubai Plate Arrival */}
              <div className="bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                  <span>
                    {pickLang(lang, {
                      en: 'Simulate Vehicle Arrival & ANPR Plate Read (Abu Dhabi Red or Dubai):',
                      ar: 'محاكاة دخول مركبة ورصد لوحة (أبوظبي الحمراء أو دبي):',
                      ur: 'گاڑی کی آمد اور ANPR پلیٹ ریڈ سمولیٹ کریں:',
                      ru: 'Симуляция въезда автомобиля и считывания ANPR:',
                    })}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onSimulateAnpr(space.id, 'AD 5 88321')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-400 transition-all flex items-center justify-between gap-2 cursor-pointer text-start shadow-2xs"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {t.popupSimulateAdArrival}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">AD 5 88321 · Nissan Patrol</div>
                    </div>
                    <UaeLicensePlate plate="AD 5 88321" size="sm" />
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onSimulateAnpr(space.id, 'DXB B 45019')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 transition-all flex items-center justify-between gap-2 cursor-pointer text-start shadow-2xs"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {t.popupSimulateDxbArrival}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">DXB B 45019 · Mercedes E300</div>
                    </div>
                    <UaeLicensePlate plate="DXB B 45019" size="sm" />
                  </motion.button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200/75 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onDispatchRobot(space.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white shadow-sm cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>{t.dispatchRobotBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {t.popupCloseBtn}
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}
