import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  ShieldAlert,
  Wifi,
  WifiOff,
  ImageOff,
} from 'lucide-react';
import type { SpaceStatus } from '../types/parkingHub';
import { pickLang, type Language } from '../i18n/translations';

export function SpaceStatusLabel({
  status,
  lang = 'en',
}: {
  status: SpaceStatus;
  lang?: Language;
}) {
  switch (status) {
    case 'free':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{pickLang(lang, { en: 'Free', ar: 'موقف شاغر', ur: 'خالی', ru: 'Свободно' })}</span>
        </span>
      );
    case 'occupied':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{pickLang(lang, { en: 'Occupied', ar: 'مشغول (مسدد)', ur: 'مصروف', ru: 'Занято' })}</span>
        </span>
      );
    case 'awaiting_review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{pickLang(lang, { en: 'Awaiting review', ar: 'قيد المراجعة', ur: 'زیرِ جائزہ', ru: 'Проверка' })}</span>
        </span>
      );
    case 'violation':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>{pickLang(lang, { en: 'Confirmed violation', ar: 'مخالفة مؤكدة', ur: 'تصدیق شدہ خلاف ورزی', ru: 'Нарушение' })}</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{pickLang(lang, { en: 'Unknown', ar: 'قيد الفحص', ur: 'جانچ', ru: 'Неизвестно' })}</span>
        </span>
      );
  }
}

const CONNECTION_MAP: Record<string, { en: string; ar: string; ur: string; ru: string }> = {
  online: { en: 'online', ar: 'متصل', ur: 'آن لائن', ru: 'онлайн' },
  connected: { en: 'connected', ar: 'مرتبط', ur: 'منسلک', ru: 'подключено' },
  patrolling: { en: 'patrolling', ar: 'في دورية', ur: 'گشت جاری', ru: 'в патруле' },
  reinspecting: { en: 'reinspecting', ar: 'إعادة فحص', ur: 'دوبارہ معائنہ', ru: 'проверка' },
  standby: { en: 'standby', ar: 'استعداد', ur: 'تیار', ru: 'ожидание' },
  charging: { en: 'charging', ar: 'قيد الشحن', ur: 'چارجنگ', ru: 'зарядка' },
  degraded: { en: 'degraded', ar: 'أداء منخفض', ur: 'کم کارکردگی', ru: 'снижено' },
  maintenance: { en: 'maintenance', ar: 'صيانة', ur: 'مرمت', ru: 'обслуживание' },
  offline: { en: 'offline', ar: 'غير متصل', ur: 'آف لائن', ru: 'офлайн' },
  disconnected: { en: 'disconnected', ar: 'مقطوع', ur: 'منقطع', ru: 'отключено' },
};

export function ConnectionStatusLabel({
  status,
  lang = 'en',
}: {
  status: 'online' | 'connected' | 'patrolling' | 'reinspecting' | 'standby' | 'charging' | 'degraded' | 'maintenance' | 'offline' | 'disconnected';
  lang?: Language;
}) {
  const entry = CONNECTION_MAP[status];
  const label = entry ? pickLang(lang, entry) : status;
  if (status === 'online' || status === 'connected' || status === 'patrolling' || status === 'reinspecting') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 capitalize whitespace-nowrap">
        <Wifi className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'standby' || status === 'charging' || status === 'degraded' || status === 'maintenance') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 capitalize whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 capitalize whitespace-nowrap">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function ResilientImage({
  src,
  fallbackSrc,
  alt,
  className = '',
}: {
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}) {
  const [activeSrc, setActiveSrc] = React.useState(src);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setActiveSrc(src);
    setFailed(false);
  }, [src]);

  if (failed || !activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 ${className}`}
      >
        <ImageOff className="w-6 h-6 mb-1.5 opacity-70" />
        <span className="text-xs font-medium px-3 text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (fallbackSrc && activeSrc !== fallbackSrc) {
          setActiveSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
}
