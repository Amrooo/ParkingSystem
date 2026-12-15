import React from 'react';
import { motion } from 'motion/react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import { UAE_EMIRATE_OPTIONS, type EmirateShortCode } from './PlatePhotoScanner';

interface InteractiveUaePlateInputProps {
  emirate: EmirateShortCode;
  code: string;
  number: string;
  category: string;
  lang: Language;
  onChangeEmirate: (next: EmirateShortCode) => void;
  onChangeCode: (next: string) => void;
  onChangeNumber: (next: string) => void;
  onChangeCategory: (next: string) => void;
  onReset?: () => void;
  compact?: boolean;
}

interface EmiratePlateTheme {
  shortEn: string;
  nameEn: string;
  nameAr: string;
  codePlaceholder: string;
  /** Visual layout style matching each UAE Emirate's authentic physical plate */
  variant: 'ad_red_band' | 'dxb_stack' | 'shj_orange' | 'ajm_crimson' | 'rak_emblem' | 'uaq_royal' | 'fuj_classic';
  accentBg: string;
  accentText: string;
  borderTint: string;
}

const EMIRATE_THEMES: Record<EmirateShortCode, EmiratePlateTheme> = {
  AD: {
    shortEn: 'AD',
    nameEn: 'ABU DHABI',
    nameAr: 'أبوظبي',
    codePlaceholder: '5',
    variant: 'ad_red_band',
    accentBg: 'bg-[#C8102E]',
    accentText: 'text-white',
    borderTint: 'ring-[#C8102E]/25',
  },
  DXB: {
    shortEn: 'DXB',
    nameEn: 'DUBAI',
    nameAr: 'دبي',
    codePlaceholder: 'A',
    variant: 'dxb_stack',
    accentBg: 'bg-slate-900',
    accentText: 'text-slate-900',
    borderTint: 'ring-slate-900/20',
  },
  SHJ: {
    shortEn: 'SHJ',
    nameEn: 'SHARJAH',
    nameAr: 'الشارقة',
    codePlaceholder: '3',
    variant: 'shj_orange',
    accentBg: 'bg-[#EA580C]',
    accentText: 'text-[#EA580C]',
    borderTint: 'ring-[#EA580C]/25',
  },
  AJM: {
    shortEn: 'AJM',
    nameEn: 'AJMAN',
    nameAr: 'عجمان',
    codePlaceholder: 'H',
    variant: 'ajm_crimson',
    accentBg: 'bg-[#991B1B]',
    accentText: 'text-[#991B1B]',
    borderTint: 'ring-[#991B1B]/25',
  },
  RAK: {
    shortEn: 'RAK',
    nameEn: 'R.A.K',
    nameAr: 'رأس الخيمة',
    codePlaceholder: 'M',
    variant: 'rak_emblem',
    accentBg: 'bg-[#B91C1C]',
    accentText: 'text-[#B91C1C]',
    borderTint: 'ring-[#B91C1C]/25',
  },
  UAQ: {
    shortEn: 'UAQ',
    nameEn: 'U.A.Q',
    nameAr: 'أم القيوين',
    codePlaceholder: 'A',
    variant: 'uaq_royal',
    accentBg: 'bg-[#0369A1]',
    accentText: 'text-[#0369A1]',
    borderTint: 'ring-[#0369A1]/25',
  },
  FU: {
    shortEn: 'FU',
    nameEn: 'FUJAIRAH',
    nameAr: 'الفجيرة',
    codePlaceholder: 'B',
    variant: 'fuj_classic',
    accentBg: 'bg-[#0F766E]',
    accentText: 'text-[#0F766E]',
    borderTint: 'ring-[#0F766E]/25',
  },
  OTHER: {
    shortEn: 'GCC',
    nameEn: 'GCC / OTHER',
    nameAr: 'خليجي / أخرى',
    codePlaceholder: 'A',
    variant: 'fuj_classic',
    accentBg: 'bg-slate-700',
    accentText: 'text-slate-700',
    borderTint: 'ring-slate-500/20',
  },
};

export function InteractiveUaePlateInput({
  emirate,
  code,
  number,
  category,
  lang,
  onChangeEmirate,
  onChangeCode,
  onChangeNumber,
  onChangeCategory,
  onReset,
  compact = false,
}: InteractiveUaePlateInputProps) {
  const isRtl = isRtlLanguage(lang);
  const theme = EMIRATE_THEMES[emirate] || EMIRATE_THEMES.AD;

  const isClassic = category === 'Classic';
  const isTaxi = category === 'Taxi';
  const plateBgClass = isClassic
    ? 'bg-gradient-to-b from-[#FEF3C7] via-[#FDE68A] to-[#FCD34D]'
    : isTaxi
      ? 'bg-gradient-to-b from-[#FFFBEB] via-[#FEF9C3] to-[#FEF08A]'
      : 'bg-gradient-to-b from-[#FFFFFF] via-[#F8FAFC] to-[#EEF2F6]';

  const isNumericCodeEmirate = emirate === 'AD' || emirate === 'SHJ';
  const codeOptions: string[] = isNumericCodeEmirate
    ? ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '50']
    : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];
  const normalizedCode = code.trim().toUpperCase();
  const effectiveCodeOptions =
    normalizedCode && !codeOptions.includes(normalizedCode)
      ? [normalizedCode, ...codeOptions]
      : codeOptions;

  return (
    <div className="space-y-3">
      {/* Top Controls: Clean Single-Row 3 Dropdowns (Emirate · Category · Code) + Compact Clear */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
            {pickLang(lang, {
              en: 'Select Emirate, Category & Plate Code',
              ar: 'اختر الإمارة والفئة ورمز اللوحة',
            })}
          </span>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title={pickLang(lang, { en: 'Clear plate fields', ar: 'مسح حقول اللوحة' })}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{pickLang(lang, { en: 'Clear', ar: 'مسح' })}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 items-end">
          {/* Dropdown 1: Emirate */}
          <div className="min-w-0">
            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 truncate">
              {pickLang(lang, { en: 'Emirate', ar: 'الإمارة' })}
            </label>
            <div className="relative group">
              <span
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 start-2.5 w-2 h-2 rounded-full ${theme.accentBg} ring-2 ring-white dark:ring-slate-900 shadow-xs`}
              />
              <select
                value={emirate}
                onChange={(e) => onChangeEmirate(e.target.value as EmirateShortCode)}
                className="w-full min-h-[42px] appearance-none ps-6 pe-6 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-[#0054A6]/60 focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 shadow-2xs text-[11px] sm:text-xs font-extrabold text-slate-900 dark:text-white transition-all cursor-pointer outline-none truncate"
              >
                {UAE_EMIRATE_OPTIONS.map((em) => (
                  <option key={em.code} value={em.code}>
                    {em.code} · {isRtl ? em.nameAr : em.nameEn}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400 group-hover:text-[#0054A6] transition-colors" />
            </div>
          </div>

          {/* Dropdown 2: Plate Category */}
          <div className="min-w-0">
            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 truncate">
              {pickLang(lang, { en: 'Category', ar: 'الفئة' })}
            </label>
            <div className="relative group">
              <select
                value={category}
                onChange={(e) => onChangeCategory(e.target.value)}
                className="w-full min-h-[42px] appearance-none ps-2.5 pe-6 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-[#0054A6]/60 focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 shadow-2xs text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white transition-all cursor-pointer outline-none truncate"
              >
                <option value="Private">{pickLang(lang, { en: 'Private', ar: 'خصوصي' })}</option>
                <option value="Commercial">{pickLang(lang, { en: 'Commercial', ar: 'تجاري' })}</option>
                <option value="Taxi">{pickLang(lang, { en: 'Taxi', ar: 'أجرة' })}</option>
                <option value="Government">{pickLang(lang, { en: 'Government', ar: 'حكومي' })}</option>
                <option value="Classic">{pickLang(lang, { en: 'Classic', ar: 'كلاسيكي' })}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400 group-hover:text-[#0054A6] transition-colors" />
            </div>
          </div>

          {/* Dropdown 3: Plate Code */}
          <div className="min-w-0">
            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 truncate">
              {pickLang(lang, { en: 'Plate Code', ar: 'الرمز' })}
            </label>
            <div className="relative group">
              <select
                value={normalizedCode}
                onChange={(e) => onChangeCode(e.target.value)}
                className="w-full min-h-[42px] appearance-none ps-2.5 pe-6 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:border-[#0054A6]/60 focus:border-[#0054A6] focus:ring-2 focus:ring-[#0054A6]/15 shadow-2xs text-[11px] sm:text-xs font-mono font-extrabold text-slate-900 dark:text-white transition-all cursor-pointer outline-none truncate"
              >
                <option value="">{pickLang(lang, { en: '— Code', ar: '— الرمز' })}</option>
                {effectiveCodeOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-2 w-3.5 h-3.5 text-slate-400 group-hover:text-[#0054A6] transition-colors" />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Physical Emirate License Plate Frame (Always LTR inside the plate) */}
      <div className={`flex flex-col items-center justify-center ${compact ? 'py-0.5' : 'py-2'}`}>
        <motion.div
          key={`${emirate}-${category}`}
          initial={{ scale: 0.97, opacity: 0.85 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          dir="ltr"
          className={`relative w-full ${compact ? 'max-w-[380px]' : 'max-w-[460px]'} rounded-[16px] p-[4px] bg-gradient-to-b from-slate-800 via-slate-950 to-slate-800 shadow-[0_10px_24px_rgba(15,23,42,0.18)] ring-2 ${theme.borderTint}`}
        >
          {/* Inner Aluminum Plate Body */}
          <div
            className={`relative overflow-hidden rounded-[12px] border-2 border-slate-900 ${plateBgClass} ${compact ? 'min-h-[76px]' : 'min-h-[104px] sm:min-h-[114px]'} flex items-stretch`}
          >
            {/* Subtle top metallic gloss highlight */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/55 to-transparent" />

            {/* Realistic Mounting Screw Holes */}
            <span className="pointer-events-none absolute top-2 left-2 w-2 h-2 rounded-full bg-slate-300 border border-slate-500/70 shadow-inner z-10" />
            <span className="pointer-events-none absolute top-2 right-2 w-2 h-2 rounded-full bg-slate-300 border border-slate-500/70 shadow-inner z-10" />

            {/* ===================== 1. ABU DHABI (Red Vertical Left Band) ===================== */}
            {theme.variant === 'ad_red_band' && (
              <>
                <div className="relative z-10 w-[104px] sm:w-[116px] shrink-0 bg-gradient-to-b from-[#D91636] via-[#C8102E] to-[#9F0B23] text-white flex flex-col items-center justify-between py-2 px-2 border-r-2 border-slate-900/20">
                  <div className="text-center leading-none">
                    <div className="text-[11px] font-extrabold tracking-tight">أبوظبي</div>
                    <div className="text-[8px] font-bold tracking-[0.14em] opacity-90 mt-0.5">U.A.E · AD</div>
                  </div>
                  <input
                    type="text"
                    inputMode="text"
                    aria-label="Abu Dhabi Plate Code"
                    value={code}
                    onChange={(e) => onChangeCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2))}
                    placeholder=""
                    maxLength={2}
                    className="w-14 h-11 text-center rounded-lg bg-white/15 hover:bg-white/25 focus:bg-white/30 border border-white/40 focus:border-white text-white placeholder:text-white/55 font-mono text-2xl sm:text-3xl font-black tracking-tight outline-none transition-colors"
                  />
                </div>
                <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 py-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    aria-label="Abu Dhabi Plate Number"
                    value={number}
                    onChange={(e) => onChangeNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6))}
                    placeholder=""
                    maxLength={6}
                    className="w-full text-center bg-transparent hover:bg-slate-900/[0.04] focus:bg-sky-500/[0.08] rounded-xl py-1.5 font-mono text-4xl sm:text-[44px] font-black tracking-[0.08em] text-slate-950 placeholder:text-slate-300 outline-none border border-transparent focus:border-[#0054A6]/40 transition-colors"
                  />
                </div>
              </>
            )}

            {/* ===================== 2. DUBAI (Stacked DUBAI + Letter Left, Digits Right) ===================== */}
            {theme.variant === 'dxb_stack' && (
              <>
                <div className="relative z-10 w-[124px] sm:w-[138px] shrink-0 flex flex-col items-center justify-between py-2.5 px-2.5 border-r border-slate-300/80">
                  <div className="text-center leading-none">
                    <div className="font-display text-lg sm:text-xl font-black tracking-[0.12em] text-slate-950">
                      DUBAI
                    </div>
                    <div className="text-[11px] font-extrabold text-slate-700 -mt-0.5">دبـي</div>
                  </div>
                  <input
                    type="text"
                    aria-label="Dubai Plate Code"
                    value={code}
                    onChange={(e) => onChangeCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2))}
                    placeholder=""
                    maxLength={2}
                    className="w-16 h-10 text-center rounded-lg bg-slate-900/[0.05] hover:bg-slate-900/[0.09] focus:bg-sky-500/10 border border-slate-300 focus:border-slate-900 text-slate-950 placeholder:text-slate-400 font-mono text-2xl sm:text-3xl font-black uppercase outline-none transition-colors"
                  />
                </div>
                <div className="relative z-10 flex-1 flex items-center justify-center px-3 py-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    aria-label="Dubai Plate Number"
                    value={number}
                    onChange={(e) => onChangeNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6))}
                    placeholder=""
                    maxLength={6}
                    className="w-full text-center bg-transparent hover:bg-slate-900/[0.04] focus:bg-sky-500/[0.08] rounded-xl py-1.5 font-mono text-4xl sm:text-[44px] font-black tracking-[0.08em] text-slate-950 placeholder:text-slate-300 outline-none border border-transparent focus:border-[#0054A6]/40 transition-colors"
                  />
                </div>
              </>
            )}

            {/* ===================== 3. SHARJAH (Orange Accent Band + Code Left + Number Right) ===================== */}
            {theme.variant === 'shj_orange' && (
              <div className="relative z-10 flex-1 flex flex-col justify-between px-3 py-2">
                <div className="flex items-center justify-between border-b-2 border-[#EA580C] pb-1 px-2">
                  <span className="text-[11px] font-black tracking-[0.14em] text-[#C2410C]">SHARJAH</span>
                  <span className="text-[10px] font-bold tracking-[0.18em] text-slate-500">U.A.E</span>
                  <span className="text-xs font-extrabold text-[#C2410C]">الشارقة</span>
                </div>
                <div className="flex items-center gap-2.5 pt-1.5">
                  <input
                    type="text"
                    aria-label="Sharjah Plate Code"
                    value={code}
                    onChange={(e) => onChangeCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2))}
                    placeholder=""
                    maxLength={2}
                    className="w-16 h-12 text-center rounded-xl bg-orange-500/10 hover:bg-orange-500/15 focus:bg-orange-500/20 border border-orange-400/70 focus:border-[#EA580C] text-[#9A3412] placeholder:text-orange-400/70 font-mono text-2xl sm:text-3xl font-black uppercase outline-none transition-colors shrink-0"
                  />
                  <span className="h-9 w-[2px] bg-slate-300 shrink-0" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    aria-label="Sharjah Plate Number"
                    value={number}
                    onChange={(e) => onChangeNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6))}
                    placeholder=""
                    maxLength={6}
                    className="w-full text-center bg-transparent hover:bg-slate-900/[0.04] focus:bg-orange-500/[0.08] rounded-xl py-1 font-mono text-4xl sm:text-[42px] font-black tracking-[0.08em] text-slate-950 placeholder:text-slate-300 outline-none border border-transparent focus:border-[#EA580C]/50 transition-colors"
                  />
                </div>
              </div>
            )}

            {/* ===================== 4–7. AJMAN / RAK / UAQ / FUJAIRAH (Distinct Top Header + Code + Number) ===================== */}
            {['ajm_crimson', 'rak_emblem', 'uaq_royal', 'fuj_classic'].includes(theme.variant) && (
              <div className="relative z-10 flex-1 flex flex-col justify-between px-3 py-2">
                <div className="flex items-center justify-between pb-1 px-2 border-b border-slate-300/90">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${theme.accentBg}`} />
                    <span className={`text-[11px] font-black tracking-[0.14em] ${theme.accentText}`}>
                      {theme.nameEn}
                    </span>
                  </div>
                  <span className="text-[9px] font-bold tracking-[0.2em] text-slate-500">U.A.E</span>
                  <span className={`text-xs font-extrabold ${theme.accentText}`}>{theme.nameAr}</span>
                </div>
                <div className="flex items-center gap-2.5 pt-1.5">
                  <input
                    type="text"
                    aria-label={`${theme.nameEn} Plate Code`}
                    value={code}
                    onChange={(e) => onChangeCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 2))}
                    placeholder=""
                    maxLength={2}
                    className="w-16 h-12 text-center rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.1] focus:bg-sky-500/10 border border-slate-300 focus:border-slate-900 text-slate-950 placeholder:text-slate-400 font-mono text-2xl sm:text-3xl font-black uppercase outline-none transition-colors shrink-0"
                  />
                  <span className="h-9 w-[2px] bg-slate-300 shrink-0" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    aria-label={`${theme.nameEn} Plate Number`}
                    value={number}
                    onChange={(e) => onChangeNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6))}
                    placeholder=""
                    maxLength={6}
                    className="w-full text-center bg-transparent hover:bg-slate-900/[0.04] focus:bg-sky-500/[0.08] rounded-xl py-1 font-mono text-4xl sm:text-[42px] font-black tracking-[0.08em] text-slate-950 placeholder:text-slate-300 outline-none border border-transparent focus:border-[#0054A6]/40 transition-colors"
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>

        {/* Helper Hint Below Plate */}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {pickLang(lang, {
              en: 'Tap directly inside the plate frame to type or correct the Code & Number',
              ar: 'اضغط مباشرة داخل إطار اللوحة لكتابة أو تصحيح الرمز والرقم',
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
