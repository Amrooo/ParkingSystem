import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  ScanLine,
  ShieldCheck,
  User,
} from 'lucide-react';
import { SaaedLogo } from './BrandLogos';
import { ResilientImage } from './StatusText';
import { LanguageDropdown } from './LanguageDropdown';
import { TRANSLATIONS, isRtlLanguage, pickLang, type Language } from '../i18n/translations';
import type { AuthSessionUser } from '../types/parkingHub';
import { setAuthSession } from '../utils/authClient';

import {
  heroParkingBanner,
  iconAnprPng,
  iconRobotPng,
  mobilePatrolVehicle,
  robotPatrolFeed,
} from '../assets/media';

const HERO_BG = heroParkingBanner;
const ROBOT_PHOTO = robotPatrolFeed;
const PATROL_SUV_PHOTO = mobilePatrolVehicle;

export type AuthenticatedOperator = AuthSessionUser;

interface LoginScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onLoginSuccess: (operator: AuthSessionUser) => void;
}

const HANDBOOK_ROLES: Array<{
  email: string;
  titleEn: string;
  titleAr: string;
  shortEn: string;
  shortAr: string;
}> = [
  {
    email: 'admin@saaed.ae',
    titleEn: 'System Admin',
    titleAr: 'مدير النظام',
    shortEn: 'Full · KPI, Tariffs & ANPR',
    shortAr: 'شامل · الإيرادات والتعرفة وANPR',
  },
  {
    email: 'ops@saaed.ae',
    titleEn: 'Operations',
    titleAr: 'العمليات',
    shortEn: 'Control & Robots',
    shortAr: 'التحكم والروبوتات',
  },
  {
    email: 'inspector1@saaed.ae',
    titleEn: 'Field Inspector',
    titleAr: 'المفتش الميداني',
    shortEn: 'Mobile Field App',
    shortAr: 'تطبيق المفتش',
  },
  {
    email: 'towing@saaed.ae',
    titleEn: 'Towing Manager',
    titleAr: 'مدير السحب والونش',
    shortEn: 'Towing Dispatch & Fleet',
    shortAr: 'طلبات السحب وتوجيه الونش',
  },
  {
    email: 'customer@saaed.ae',
    titleEn: 'Customer',
    titleAr: 'العميل',
    shortEn: 'ParkPay Mobile',
    shortAr: 'تطبيق العميل',
  },
];

export function LoginScreen({ lang, onChangeLang, onLoginSuccess }: LoginScreenProps) {
  const t = TRANSLATIONS[lang];
  const isRtl = isRtlLanguage(lang);

  const [authConfigured, setAuthConfigured] = useState<boolean | null>(null);
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);

  const [email, setEmail] = useState(() => {
    if (typeof window === 'undefined') return 'admin@saaed.ae';
    if (window.location.pathname.startsWith('/field')) return 'inspector1@saaed.ae';
    if (window.location.pathname.startsWith('/towing')) return 'towing@saaed.ae';
    return 'admin@saaed.ae';
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(() => {
    if (typeof window === 'undefined') return 0;
    if (window.location.pathname.startsWith('/field')) return 2;
    if (window.location.pathname.startsWith('/towing')) return 3;
    return 0;
  });
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then((data) => {
        if (active) setAuthConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (active) setAuthConfigured(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectRole = (idx: number) => {
    setSelectedRoleIdx(idx);
    setEmail(HANDBOOK_ROLES[idx].email);
    setErrorMsg(null);
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (setupPassword.length < 8) {
      setErrorMsg(
        pickLang(lang, {
          en: 'Password must be at least 8 characters.',
          ar: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.',
          ur: 'پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔',
          ru: 'Пароль должен содержать не менее 8 символов.',
        })
      );
      return;
    }
    if (setupPassword !== setupConfirm) {
      setErrorMsg(
        pickLang(lang, {
          en: 'Passwords do not match.',
          ar: 'كلمتا المرور غير متطابقتين.',
          ur: 'پاس ورڈ مماثل نہیں ہیں۔',
          ru: 'Пароли не совпадают.',
        })
      );
      return;
    }
    setSetupBusy(true);
    try {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: setupPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to initialize workspace password.');
        return;
      }
      setAuthConfigured(true);
      setPassword(setupPassword);
      setSetupPassword('');
      setSetupConfirm('');
      setInfoMsg(
        pickLang(lang, {
          en: 'Workspace password initialized. You can now sign in with any role account.',
          ar: 'تم تفعيل كلمة مرور المنظومة بنجاح. يمكنك الآن تسجيل الدخول بأي دور.',
          ur: 'ورک اسپیس پاس ورڈ سیٹ ہو گیا۔ اب آپ سائن ان کر سکتے ہیں۔',
          ru: 'Пароль рабочей области установлен. Теперь можно войти.',
        })
      );
    } catch {
      setErrorMsg('Network error while setting password.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg(
        pickLang(lang, {
          en: 'Please enter your email address and password.',
          ar: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.',
          ur: 'براہ کرم اپنا ای میل اور پاس ورڈ درج کریں۔',
          ru: 'Введите электронную почту и пароль.',
        })
      );
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setSigningIn(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token || !data?.user) {
        setErrorMsg(
          data?.error ||
            pickLang(lang, {
              en: 'Invalid credentials. Please verify your email and password.',
              ar: 'بيانات الدخول غير صحيحة. يرجى التحقق من البريد الإلكتروني وكلمة المرور.',
              ur: 'غلط ای میل یا پاس ورڈ۔ براہ کرم دوبارہ چیک کریں۔',
              ru: 'Неверные учетные данные.',
            })
        );
        return;
      }
      setAuthSession(data.token, data.user);
      onLoginSuccess(data.user);
    } catch {
      setErrorMsg(
        pickLang(lang, {
          en: 'Unable to reach authentication service. Please retry.',
          ar: 'تعذر الاتصال بخدمة المصادقة. يرجى المحاولة مرة أخرى.',
          ur: 'سروس سے رابطہ نہیں ہو سکا۔ دوبارہ کوشش کریں۔',
          ru: 'Не удалось подключиться к серверу авторизации.',
        })
      );
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="relative min-h-dvh lg:h-dvh w-full overflow-x-hidden overflow-y-auto lg:overflow-hidden flex flex-col justify-between bg-[#F0F5FA] text-slate-900 select-none"
    >
      {/* Full-Screen Smart Parking Photography + Multi-Stop Gradient Fade Backdrop */}
      <div className="absolute inset-0 z-0">
        <ResilientImage
          src={HERO_BG}
          alt="SAAED Smart Parking Waterfront Promenade"
          className="w-full h-full object-cover object-center scale-105 transition-transform duration-1000"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(115deg, rgba(255,255,255,0.93) 0%, rgba(240,247,255,0.85) 45%, rgba(0,84,166,0.46) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.45) 0%, rgba(15,41,66,0.32) 100%)',
          }}
        />
      </div>

      {/* Top Executive Brand Bar */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[1440px] mx-auto px-6 py-2.5 flex items-center justify-between gap-4 shrink-0"
      >
        <div className="flex items-center gap-3 bg-white/85 backdrop-blur-xl px-4 py-1.5 rounded-2xl shadow-sm border border-white/90">
          <SaaedLogo className="h-8" tone="brand" />
        </div>

        <LanguageDropdown lang={lang} onChangeLang={onChangeLang} variant="login" align="end" />
      </motion.header>

      {/* Center Login Card & Ecosystem Showcase */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-2">
        <div className="w-full max-w-[1140px] grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-center">
          {/* Left Column Showcase */}
          <motion.div
            initial={{ opacity: 0, x: isRtl ? 20 : -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="hidden lg:block lg:col-span-6 space-y-2.5 text-slate-900"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-white/75 backdrop-blur-md border border-white/80 text-[11px] font-bold tracking-wider text-[#0054A6] uppercase shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.heroBadge}</span>
            </div>

            <div className="pointer-events-none select-none flex items-end gap-4 xl:gap-6">
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ repeat: Infinity, duration: 4.2, ease: 'easeInOut' }}
                className="w-[136px] xl:w-[160px] shrink-0"
              >
                <img
                  src={iconRobotPng}
                  alt="Autonomous Inspection Robot"
                  className="w-full h-auto object-contain drop-shadow-[0_14px_20px_rgba(15,41,66,0.22)]"
                />
              </motion.div>

              <motion.div
                animate={{ y: [0, 6, 0] }}
                transition={{ repeat: Infinity, duration: 4.2, ease: 'easeInOut' }}
                className="w-[94px] xl:w-[112px] shrink-0 -mb-1"
              >
                <img
                  src={iconAnprPng}
                  alt="Smart ANPR Surveillance Camera"
                  className="w-full h-auto object-contain drop-shadow-[0_14px_20px_rgba(15,41,66,0.22)]"
                />
              </motion.div>
            </div>

            <h1
              className="font-display text-3xl xl:text-[38px] font-extrabold tracking-tight text-[#0F2942] leading-[1.1]"
              style={{ textWrap: 'balance' }}
            >
              {t.heroTitle}
            </h1>

            <p className="text-[13px] text-slate-700 leading-snug max-w-lg">{t.heroDesc}</p>

            <div className="grid grid-cols-2 gap-3 pt-0.5">
              <motion.div
                whileHover={{ y: -3, scale: 1.01 }}
                transition={{ duration: 0.2 }}
                className="bg-white/80 backdrop-blur-2xl rounded-2xl p-2.5 shadow-lg border border-white/90 overflow-hidden"
              >
                <div className="relative h-20 xl:h-24 rounded-xl overflow-hidden mb-1.5">
                  <ResilientImage
                    src={ROBOT_PHOTO}
                    alt="Autonomous Inspection Robot"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 px-2 py-0.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-[10px] font-mono text-white flex items-center justify-between">
                    <span>RMS · Lynx M20</span>
                    <span>≥98.8%</span>
                  </div>
                </div>
                <div className="text-xs font-bold text-[#0F2942] truncate">{t.robotCardTitle}</div>
              </motion.div>

              <motion.div
                whileHover={{ y: -3, scale: 1.01 }}
                transition={{ duration: 0.2 }}
                className="bg-white/80 backdrop-blur-2xl rounded-2xl p-2.5 shadow-lg border border-white/90 overflow-hidden"
              >
                <div className="relative h-20 xl:h-24 rounded-xl overflow-hidden mb-1.5">
                  <ResilientImage
                    src={PATROL_SUV_PHOTO}
                    alt="SAAED Mobile ANPR Patrol Vehicle"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 px-2 py-0.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-[10px] font-mono text-white flex items-center justify-between">
                    <span>ANPR · ONNX</span>
                    <span>Local Server</span>
                  </div>
                </div>
                <div className="text-xs font-bold text-[#0F2942] truncate">{t.anprCardTitle}</div>
              </motion.div>
            </div>
          </motion.div>

          {/* Right Column: Frosted-Glass Auth Portal Card */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 w-full max-w-md mx-auto"
          >
            <div className="bg-white/86 backdrop-blur-2xl rounded-[26px] shadow-[0_24px_80px_rgba(15,23,42,0.18)] border border-white/95 p-5 sm:p-5.5 space-y-3">
              <div className="flex flex-col items-center text-center space-y-1 border-b border-slate-200/60 pb-2.5">
                <SaaedLogo className="h-9" tone="brand" />
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F2942]">
                  {authConfigured === false
                    ? pickLang(lang, {
                        en: 'First-Run Security Setup',
                        ar: 'إعداد كلمة مرور المنظومة',
                        ur: 'پہلا سکیورٹی سیٹ اپ',
                        ru: 'Первичная настройка доступа',
                      })
                    : t.signInTitle}
                </h2>
              </div>

              {authConfigured === false ? (
                <form onSubmit={handleBootstrap} className="space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 leading-snug">
                    {pickLang(lang, {
                      en: 'Set the workspace password once to protect all 5 role portals (Admin, Operations, Owner, Field Inspector, Customer).',
                      ar: 'عيّن كلمة مرور المنظومة لمرة واحدة لحماية جميع بوابات الأدوار الخمسة (المدير، العمليات، المالك، المفتش، العميل).',
                      ur: 'تمام 5 پورٹلز کی حفاظت کے لیے ایک بار ورک اسپیس پاس ورڈ سیٹ کریں۔',
                      ru: 'Задайте пароль рабочей области один раз для защиты всех 5 ролей.',
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {pickLang(lang, { en: 'Workspace Password (min 8 chars)', ar: 'كلمة المرور (8 أحرف على الأقل)' })}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full ps-10 pe-10 py-2 text-sm font-medium rounded-xl bg-white border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {pickLang(lang, { en: 'Confirm Password', ar: 'تأكيد كلمة المرور' })}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        value={setupConfirm}
                        onChange={(e) => setSetupConfirm(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full ps-10 pe-4 py-2 text-sm font-medium rounded-xl bg-white border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                      {errorMsg}
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={setupBusy}
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    className="w-full py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white font-display font-bold text-sm shadow-lg shadow-[#0054A6]/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {setupBusy
                        ? pickLang(lang, { en: 'Saving...', ar: 'جاري الحفظ...' })
                        : pickLang(lang, { en: 'Activate Workspace Security', ar: 'تفعيل حماية المنظومة' })}
                    </span>
                  </motion.button>
                </form>
              ) : (
                <>
                  {/* 5 Handbook Role Selector */}
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 mb-1">
                      {t.selectProfile}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {HANDBOOK_ROLES.map((item, idx) => {
                        const active = selectedRoleIdx === idx && email.toLowerCase() === item.email;
                        return (
                          <button
                            key={item.email}
                            type="button"
                            onClick={() => handleSelectRole(idx)}
                            className={`px-2 py-1.5 rounded-xl text-start transition-all border cursor-pointer ${
                              active
                                ? 'bg-sky-50 border-[#0054A6] text-[#0F2942] shadow-2xs'
                                : 'bg-white/85 border-slate-200/85 text-slate-600 hover:border-sky-300 hover:bg-white'
                            }`}
                          >
                            <div className={`text-[11px] font-bold truncate leading-tight ${active ? 'text-[#0054A6]' : ''}`}>
                              {isRtl ? item.titleAr : item.titleEn}
                            </div>
                            <div className="text-[9.5px] truncate opacity-80 leading-tight mt-0.5">
                              {isRtl ? item.shortAr : item.shortEn}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {email.toLowerCase() === 'towing@saaed.ae' && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200/90 text-[11px] font-semibold text-amber-900 flex items-center justify-between gap-2">
                        <span>
                          {pickLang(lang, {
                            en: 'Towing Manager Password:',
                            ar: 'كلمة مرور مدير السحب:',
                          })}{' '}
                          <code className="font-mono font-black bg-white px-1.5 py-0.5 rounded border border-amber-300">
                            Towing@2026
                          </code>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPassword('Towing@2026')}
                          className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                        >
                          {pickLang(lang, { en: 'Use', ar: 'تعبئة' })}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Login Form */}
                  <form onSubmit={handleSubmit} className="space-y-2.5">
                    <div>
                      <label
                        htmlFor="login-username"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {t.usernameLabel}
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-username"
                          type="email"
                          dir="ltr"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@saaed.ae"
                          autoComplete="username"
                          className="w-full ps-10 pe-4 py-2 text-sm font-medium rounded-xl bg-white/90 border border-slate-200/90 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0054A6] focus:border-transparent transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {t.passwordLabel}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          dir="ltr"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••••••"
                          autoComplete="current-password"
                          className="w-full ps-10 pe-10 py-2 text-sm font-medium rounded-xl bg-white/90 border border-slate-200/90 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0054A6] focus:border-transparent transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {infoMsg && (
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{infoMsg}</span>
                      </div>
                    )}

                    {errorMsg && (
                      <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                        {errorMsg}
                      </div>
                    )}

                    <motion.button
                      type="submit"
                      disabled={signingIn}
                      whileHover={{ y: -2, scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      className="w-full py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:from-[#004488] hover:via-[#0284C7] hover:to-[#38BDF8] text-white font-display font-bold text-sm shadow-lg shadow-[#0054A6]/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                    >
                      <span>{signingIn ? t.signingInBtn : t.signInBtn}</span>
                      <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                    </motion.button>
                  </form>
                </>
              )}

              {/* Connected Hub Subsystems Footer inside Card */}
              <div className="pt-2.5 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Bot className="w-3.5 h-3.5 text-[#059669]" />
                  <span>{t.rmsReady}</span>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{t.vmsActive}</span>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <ScanLine className="w-3.5 h-3.5 text-rose-600" />
                  <span>{t.anprMatch}</span>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0054A6]" />
                  <span>{t.digitalTwinBadge}</span>
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-[1440px] mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-700 font-medium shrink-0">
        <span>{t.footerLeft}</span>
        <span>{t.footerRight}</span>
      </footer>
    </div>
  );
}
