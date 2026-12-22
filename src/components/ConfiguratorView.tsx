import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  CopyPlus,
  DollarSign,
  Globe,
  Minus,
  Plus,
  RotateCcw,
  Save,
  ScanLine,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { ParkingHubState, ParkingSystemConfig } from '../types/parkingHub';
import { ViolationScheduleEditor } from './ViolationScheduleEditor';
import {
  LANGUAGE_OPTIONS,
  TRANSLATIONS,
  isRtlLanguage,
  pickLang,
  type Language,
} from '../i18n/translations';

interface ConfiguratorViewProps {
  state: ParkingHubState;
  lang: Language;
  operatorName: string;
  onChangeLang: (lang: Language) => void;
  onSaveConfig: (payload: {
    config: ParkingSystemConfig;
    confirmAndApply: boolean;
    actor: string;
  }) => Promise<void>;
  onActivateConfig: (payload: { configId: string; actor: string }) => Promise<void>;
}

type ConfigSection = 'tariffs' | 'fines' | 'enforcement' | 'system';

interface ConfigDiffItem {
  label: string;
  before: string;
  after: string;
}

function cloneConfig(cfg: ParkingSystemConfig): ParkingSystemConfig {
  return JSON.parse(JSON.stringify(cfg)) as ParkingSystemConfig;
}

function clamp(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function StepperControl({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  accentClass = 'text-slate-900 dark:text-white',
  compact = false,
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accentClass?: string;
  compact?: boolean;
}) {
  const decimals = step < 1 ? 1 : 0;
  const roundVal = (n: number) => Number(n.toFixed(decimals));

  return (
    <div
      dir="ltr"
      className={`inline-flex items-center rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-slate-50/90 dark:bg-slate-800/80 shadow-2xs ${
        compact ? 'h-8' : 'h-9'
      }`}
    >
      <button
        type="button"
        onClick={() => onChange(roundVal(clamp(value - step, min, max)))}
        disabled={value <= min}
        aria-label="Decrease"
        className={`${
          compact ? 'w-7' : 'w-8'
        } h-full flex items-center justify-center rounded-s-[10px] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer`}
      >
        <Minus className="w-3 h-3" />
      </button>

      <div className="flex items-center justify-center px-1 min-w-[54px]">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) {
              onChange(roundVal(clamp(parsed, min, max)));
            }
          }}
          className={`w-12 bg-transparent text-center font-mono text-xs font-extrabold tabular-nums focus:outline-none ${accentClass}`}
        />
        {unit && (
          <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 me-0.5 select-none">
            {unit}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => onChange(roundVal(clamp(value + step, min, max)))}
        disabled={value >= max}
        aria-label="Increase"
        className={`${
          compact ? 'w-7' : 'w-8'
        } h-full flex items-center justify-center rounded-e-[10px] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer`}
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  tone = 'blue',
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  tone?: 'blue' | 'emerald' | 'rose';
  label: string;
}) {
  const activeBg =
    tone === 'emerald'
      ? 'bg-emerald-600'
      : tone === 'rose'
        ? 'bg-rose-600'
        : 'bg-[#0054A6]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      dir="ltr"
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0054A6] ${
        checked ? activeBg : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function computeConfigDiffs(
  base: ParkingSystemConfig | undefined,
  draft: ParkingSystemConfig,
  lang: Language
): ConfigDiffItem[] {
  if (!base) return [];
  const diffs: ConfigDiffItem[] = [];

  if (base.id !== draft.id) {
    diffs.push({
      label: pickLang(lang, { en: 'Profile ID', ar: 'معرف الإعداد', ur: 'پروفائل آئی ڈی', ru: 'ID профиля' }),
      before: base.id,
      after: draft.id,
    });
  }
  if (base.name !== draft.name) {
    diffs.push({
      label: pickLang(lang, { en: 'Profile Name', ar: 'اسم الإعداد', ur: 'پروفائل نام', ru: 'Название' }),
      before: base.name,
      after: draft.name,
    });
  }
  if (base.defaultAdminLanguage !== draft.defaultAdminLanguage) {
    diffs.push({
      label: pickLang(lang, { en: 'Admin Language', ar: 'لغة الإدارة', ur: 'ایڈمن زبان', ru: 'Язык панели' }),
      before: base.defaultAdminLanguage.toUpperCase(),
      after: draft.defaultAdminLanguage.toUpperCase(),
    });
  }

  for (const zoneId of Object.keys(draft.zoneConfigs)) {
    const b = base.zoneConfigs[zoneId];
    const d = draft.zoneConfigs[zoneId];
    if (!b || !d) continue;
    if (b.tariffPeakAed !== d.tariffPeakAed) {
      diffs.push({
        label: `${zoneId} ${pickLang(lang, { en: 'Peak', ar: 'الذروة', ur: 'پیک', ru: 'Пик' })}`,
        before: `${b.tariffPeakAed} AED/h`,
        after: `${d.tariffPeakAed} AED/h`,
      });
    }
    if (b.tariffOffPeakAed !== d.tariffOffPeakAed) {
      diffs.push({
        label: `${zoneId} ${pickLang(lang, { en: 'Off-Peak', ar: 'خارج الذروة', ur: 'آف پیک', ru: 'Вне пика' })}`,
        before: `${b.tariffOffPeakAed} AED/h`,
        after: `${d.tariffOffPeakAed} AED/h`,
      });
    }
    if (b.maxDurationHours !== d.maxDurationHours) {
      diffs.push({
        label: `${zoneId} ${pickLang(lang, { en: 'Max Stay', ar: 'أقصى مدة', ur: 'زیادہ وقت', ru: 'Макс. срок' })}`,
        before: `${b.maxDurationHours}h`,
        after: `${d.maxDurationHours}h`,
      });
    }
    if (b.gracePeriodMinutes !== d.gracePeriodMinutes) {
      diffs.push({
        label: `${zoneId} ${pickLang(lang, { en: 'Grace', ar: 'مهلة', ur: 'گریس', ru: 'Льгота' })}`,
        before: `${b.gracePeriodMinutes}m`,
        after: `${d.gracePeriodMinutes}m`,
      });
    }
    if (b.evSurchargePct !== d.evSurchargePct) {
      diffs.push({
        label: `${zoneId} EV %`,
        before: `${b.evSurchargePct}%`,
        after: `${d.evSurchargePct}%`,
      });
    }
    if ((b.operatingHours ?? '08:00-22:00') !== (d.operatingHours ?? '08:00-22:00')) {
      diffs.push({
        label: `${zoneId} ${pickLang(lang, { en: 'Hours', ar: 'الساعات', ur: 'اوقات', ru: 'Часы' })}`,
        before: b.operatingHours ?? '08:00-22:00',
        after: d.operatingHours ?? '08:00-22:00',
      });
    }
  }

  const fineFields: Array<{ key: keyof ParkingSystemConfig['fines']; label: string; suffix: string }> = [
    { key: 'nonPaymentAed', label: pickLang(lang, { en: 'Non-Payment Fine', ar: 'غرامة عدم السداد', ur: 'عدم ادائیگی جرمانہ', ru: 'Штраф: неоплата' }), suffix: ' AED' },
    { key: 'overstayAed', label: pickLang(lang, { en: 'Overstay Fine', ar: 'غرامة تجاوز الوقت', ur: 'زائد وقت جرمانہ', ru: 'Штраф: перестой' }), suffix: ' AED' },
    { key: 'podMisuseAed', label: pickLang(lang, { en: 'POD Misuse Fine', ar: 'غرامة أصحاب الهمم', ur: 'POD جرمانہ', ru: 'Штраф: МГН (POD)' }), suffix: ' AED' },
    { key: 'evNonChargingAed', label: pickLang(lang, { en: 'EV Non-Charging Fine', ar: 'غرامة موقف الشحن', ur: 'EV جرمانہ', ru: 'Штраф: EV' }), suffix: ' AED' },
    { key: 'restrictedZoneAed', label: pickLang(lang, { en: 'Restricted Zone Fine', ar: 'غرامة المنطقة المحظورة', ur: 'ممنوعہ زون جرمانہ', ru: 'Штраф: запр. зона' }), suffix: ' AED' },
    { key: 'repeatOffenderMultiplier', label: pickLang(lang, { en: 'Repeat Multiplier', ar: 'معامل التكرار', ur: 'مکرر ملٹی پلائر', ru: 'Множитель повтора' }), suffix: 'x' },
    { key: 'earlyPaymentDiscountPct', label: pickLang(lang, { en: 'Early Discount', ar: 'خصم السداد المبكر', ur: 'قبل از وقت رعایت', ru: 'Скидка быстр. опл.' }), suffix: '%' },
  ];

  for (const ff of fineFields) {
    if (base.fines[ff.key] !== draft.fines[ff.key]) {
      diffs.push({
        label: ff.label,
        before: `${base.fines[ff.key]}${ff.suffix}`,
        after: `${draft.fines[ff.key]}${ff.suffix}`,
      });
    }
  }

  const baseCat = base.violationCatalog || [];
  const draftCat = draft.violationCatalog || [];
  if (JSON.stringify(baseCat) !== JSON.stringify(draftCat)) {
    diffs.push({
      label: pickLang(lang, {
        en: 'Violation Schedule Rules',
        ar: 'بنود جدول المخالفات',
        ur: 'خلاف ورزی فہرست',
        ru: 'Каталог нарушений',
      }),
      before: `${baseCat.filter((r) => r.enabled).length}/${baseCat.length} active`,
      after: `${draftCat.filter((r) => r.enabled).length}/${draftCat.length} active`,
    });
  }

  if (base.enforcement.initialGraceMin !== draft.enforcement.initialGraceMin) {
    diffs.push({
      label: pickLang(lang, { en: 'Initial Grace', ar: 'المهلة الأولية', ur: 'ابتدائی گریس', ru: 'Нач. льгота' }),
      before: `${base.enforcement.initialGraceMin}m`,
      after: `${draft.enforcement.initialGraceMin}m`,
    });
  }
  if (base.enforcement.systemRecheckMin !== draft.enforcement.systemRecheckMin) {
    diffs.push({
      label: pickLang(lang, { en: 'System Recheck', ar: 'إعادة الفحص', ur: 'سسٹم ری چیک', ru: 'Перепроверка' }),
      before: `${base.enforcement.systemRecheckMin}m`,
      after: `${draft.enforcement.systemRecheckMin}m`,
    });
  }
  if (base.enforcement.robotReinspectMin !== draft.enforcement.robotReinspectMin) {
    diffs.push({
      label: pickLang(lang, { en: 'Robot Re-Inspect', ar: 'إرسال الروبوت', ur: 'روبوٹ معائنہ', ru: 'Выезд робота' }),
      before: `${base.enforcement.robotReinspectMin}m`,
      after: `${draft.enforcement.robotReinspectMin}m`,
    });
  }
  if (base.enforcement.anprConfidenceThresholdPct !== draft.enforcement.anprConfidenceThresholdPct) {
    diffs.push({
      label: 'ANPR Threshold',
      before: `${base.enforcement.anprConfidenceThresholdPct}%`,
      after: `${draft.enforcement.anprConfidenceThresholdPct}%`,
    });
  }
  if (base.enforcement.autoDispatchRobotOnUnpaid !== draft.enforcement.autoDispatchRobotOnUnpaid) {
    diffs.push({
      label: pickLang(lang, { en: 'Auto-Dispatch Robot', ar: 'إرسال الروبوت تلقائياً', ur: 'خودکار روبوٹ', ru: 'Автоотправка RMS' }),
      before: base.enforcement.autoDispatchRobotOnUnpaid ? 'ON' : 'OFF',
      after: draft.enforcement.autoDispatchRobotOnUnpaid ? 'ON' : 'OFF',
    });
  }
  if (base.enforcement.autoConfirmRestrictedZone !== draft.enforcement.autoConfirmRestrictedZone) {
    diffs.push({
      label: pickLang(lang, { en: 'Auto-Confirm Restricted', ar: 'تأكيد المنطقة المحظورة', ur: 'ممنوعہ زون آٹو', ru: 'Автоподтв. запр. зоны' }),
      before: base.enforcement.autoConfirmRestrictedZone ? 'ON' : 'OFF',
      after: draft.enforcement.autoConfirmRestrictedZone ? 'ON' : 'OFF',
    });
  }
  if (base.enforcement.speedPatrolMps !== draft.enforcement.speedPatrolMps) {
    diffs.push({
      label: pickLang(lang, { en: 'Patrol Speed', ar: 'سرعة الدورية', ur: 'گشت رفتار', ru: 'Скорость робота' }),
      before: `${base.enforcement.speedPatrolMps} m/s`,
      after: `${draft.enforcement.speedPatrolMps} m/s`,
    });
  }
  if (base.enforcement.batteryReturnThresholdPct !== draft.enforcement.batteryReturnThresholdPct) {
    diffs.push({
      label: pickLang(lang, { en: 'Auto-Dock Battery', ar: 'شحن البطارية', ur: 'آٹو ڈاک بیٹری', ru: 'Порог батареи' }),
      before: `${base.enforcement.batteryReturnThresholdPct}%`,
      after: `${draft.enforcement.batteryReturnThresholdPct}%`,
    });
  }

  if (
    base.operations.peakStartHour !== draft.operations.peakStartHour ||
    base.operations.peakEndHour !== draft.operations.peakEndHour
  ) {
    diffs.push({
      label: pickLang(lang, { en: 'Peak Window', ar: 'فترة الذروة', ur: 'پیک اوقات', ru: 'Часы пик' }),
      before: `${String(base.operations.peakStartHour).padStart(2, '0')}:00–${String(base.operations.peakEndHour).padStart(2, '0')}:00`,
      after: `${String(draft.operations.peakStartHour).padStart(2, '0')}:00–${String(draft.operations.peakEndHour).padStart(2, '0')}:00`,
    });
  }
  if (base.operations.vatPct !== draft.operations.vatPct) {
    diffs.push({
      label: 'VAT',
      before: `${base.operations.vatPct}%`,
      after: `${draft.operations.vatPct}%`,
    });
  }
  if (base.operations.serviceFeeAed !== draft.operations.serviceFeeAed) {
    diffs.push({
      label: pickLang(lang, { en: 'Service Fee', ar: 'رسوم الخدمة', ur: 'سروس فیس', ru: 'Сервис. сбор' }),
      before: `${base.operations.serviceFeeAed} AED`,
      after: `${draft.operations.serviceFeeAed} AED`,
    });
  }
  if (base.operations.targetOccupancyCeilingPct !== draft.operations.targetOccupancyCeilingPct) {
    diffs.push({
      label: pickLang(lang, { en: 'Occ. Ceiling', ar: 'سقف الإشغال', ur: 'گنجائش حد', ru: 'Лимит загр.' }),
      before: `${base.operations.targetOccupancyCeilingPct}%`,
      after: `${draft.operations.targetOccupancyCeilingPct}%`,
    });
  }
  if (base.operations.dynamicGuidanceEnabled !== draft.operations.dynamicGuidanceEnabled) {
    diffs.push({
      label: pickLang(lang, { en: 'Dynamic Guidance', ar: 'التوجيه الديناميكي', ur: 'ڈائنامک رہنمائی', ru: 'Динам. навигация' }),
      before: base.operations.dynamicGuidanceEnabled ? 'ON' : 'OFF',
      after: draft.operations.dynamicGuidanceEnabled ? 'ON' : 'OFF',
    });
  }
  if (base.operations.nightFreeParking !== draft.operations.nightFreeParking) {
    diffs.push({
      label: pickLang(lang, { en: 'Night Free Courtesy', ar: 'إعفاء ليلي', ur: 'رات مفت پارکنگ', ru: 'Ночной льготный режим' }),
      before: base.operations.nightFreeParking ? 'ON' : 'OFF',
      after: draft.operations.nightFreeParking ? 'ON' : 'OFF',
    });
  }

  return diffs;
}

export function ConfiguratorView({
  state,
  lang,
  operatorName,
  onChangeLang,
  onSaveConfig,
  onActivateConfig,
}: ConfiguratorViewProps) {
  const t = TRANSLATIONS[lang];
  const isRtl = isRtlLanguage(lang);

  const configs = state.configs || [];
  const activeConfig = useMemo(
    () => configs.find((c) => c.id === state.activeConfigId) || configs[0],
    [configs, state.activeConfigId]
  );

  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    state.activeConfigId || configs[0]?.id || 'CFG-STD-2026'
  );
  const [draft, setDraft] = useState<ParkingSystemConfig | null>(() =>
    activeConfig ? cloneConfig(activeConfig) : null
  );
  const [section, setSection] = useState<ConfigSection>('tariffs');
  const [creatingNew, setCreatingNew] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [applyAdminLangOnConfirm, setApplyAdminLangOnConfirm] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const selectedSource = useMemo(
    () => configs.find((c) => c.id === selectedProfileId) || activeConfig,
    [configs, selectedProfileId, activeConfig]
  );

  const diffs = useMemo(() => {
    if (!draft) return [];
    return computeConfigDiffs(selectedSource, draft, lang);
  }, [selectedSource, draft, lang]);

  const isDirty = useMemo(() => {
    if (!draft || !selectedSource) return creatingNew;
    return creatingNew || JSON.stringify(draft) !== JSON.stringify(selectedSource);
  }, [draft, selectedSource, creatingNew]);

  useEffect(() => {
    if (!draft && activeConfig) {
      setDraft(cloneConfig(activeConfig));
      setSelectedProfileId(activeConfig.id);
    }
  }, [activeConfig, draft]);

  useEffect(() => {
    if (!showConfirmModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) setShowConfirmModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showConfirmModal, busy]);

  const handleSelectProfile = (profileId: string) => {
    const found = configs.find((c) => c.id === profileId);
    if (!found) return;
    setCreatingNew(false);
    setSelectedProfileId(found.id);
    setDraft(cloneConfig(found));
    setFeedbackBanner(null);
  };

  const handleStartCloneNew = () => {
    const base = draft || activeConfig;
    if (!base) return;
    const suffix = String(configs.length + 1).padStart(2, '0');
    const cloned = cloneConfig(base);
    cloned.id = `CFG-CUSTOM-${suffix}`;
    cloned.name = pickLang(lang, {
      en: `${base.name} (Custom ${suffix})`,
      ar: `${base.name} (نسخة ${suffix})`,
      ur: `${base.name} (کسٹم ${suffix})`,
      ru: `${base.name} (Копия ${suffix})`,
    });
    cloned.description = pickLang(lang, {
      en: 'Custom PMS policy profile cloned for tailored tariffs & enforcement.',
      ar: 'ملف سياسة مواقف مخصص ومستنسخ لتعديل التعرفة والغرامات.',
      ur: 'حسبِ ضرورت ٹیرف اور نفاذ کے لیے کلون کردہ پالیسی پروفائل۔',
      ru: 'Пользовательский профиль политики для настройки тарифов и штрафов.',
    });
    setCreatingNew(true);
    setDraft(cloned);
    setFeedbackBanner(null);
  };

  const handleResetDraft = () => {
    if (selectedSource) {
      setCreatingNew(false);
      setDraft(cloneConfig(selectedSource));
      setFeedbackBanner(null);
    }
  };

  const handleConfirmSaveAndApply = async () => {
    if (!draft || !draft.id.trim() || !draft.name.trim()) return;
    setBusy(true);
    setErrorBanner(null);
    setFeedbackBanner(null);
    try {
      await onSaveConfig({
        config: draft,
        confirmAndApply: true,
        actor: operatorName,
      });
      if (applyAdminLangOnConfirm && draft.defaultAdminLanguage) {
        onChangeLang(draft.defaultAdminLanguage);
      }
      const normalizedId = draft.id.trim().toUpperCase().replace(/\s+/g, '-');
      setSelectedProfileId(normalizedId);
      setCreatingNew(false);
      setShowConfirmModal(false);
      setFeedbackBanner(
        pickLang(draft.defaultAdminLanguage || lang, {
          en: `Configuration ${normalizedId} (${draft.name}) saved, confirmed & applied system-wide.`,
          ar: `تم حفظ وتأكيد وتطبيق الإعداد ${normalizedId} (${draft.name}) على كامل المنظومة.`,
          ur: `کنفیگریشن ${normalizedId} (${draft.name}) محفوظ، تصدیق اور پورے سسٹم پر لاگو ہو گئی۔`,
          ru: `Конфигурация ${normalizedId} (${draft.name}) сохранена, подтверждена и применена ко всей системе.`,
        })
      );
    } catch (err) {
      setShowConfirmModal(false);
      setErrorBanner(
        err instanceof Error
          ? err.message
          : pickLang(lang, {
              en: 'Configuration validation failed. Check operating hours format (HH:MM-HH:MM).',
              ar: 'فشل التحقق من الإعدادات. يرجى استخدام صيغة ساعات العمل HH:MM-HH:MM (مثل 08:00-22:00).',
              ur: 'کنفیگریشن کی تصدیق ناکام ہو گئی۔',
              ru: 'Ошибка валидации конфигурации.',
            })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDirectActivateSelected = async (profileId: string) => {
    const found = configs.find((c) => c.id === profileId);
    if (!found) return;
    setBusy(true);
    setErrorBanner(null);
    try {
      await onActivateConfig({ configId: profileId, actor: operatorName });
      if (applyAdminLangOnConfirm && found.defaultAdminLanguage) {
        onChangeLang(found.defaultAdminLanguage);
      }
      setSelectedProfileId(profileId);
      setDraft(cloneConfig(found));
      setCreatingNew(false);
      setFeedbackBanner(
        pickLang(found.defaultAdminLanguage || lang, {
          en: `Switched & applied active configuration ${found.id} (${found.name}) across PMS, RMS & ANPR.`,
          ar: `تم تفعيل وتطبيق الإعداد ${found.id} (${found.name}) على المواقف والروبوتات والغرامات.`,
          ur: `فعال کنفیگریشن ${found.id} (${found.name}) پورے سسٹم پر لاگو کر دی گئی۔`,
          ru: `Активирован и применён профиль ${found.id} (${found.name}) для всей системы.`,
        })
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to activate configuration');
    } finally {
      setBusy(false);
    }
  };

  if (!draft) {
    return (
      <div className="p-6 rounded-2xl bg-white/85 dark:bg-slate-900/85 text-sm text-slate-600 dark:text-slate-300">
        Loading system configuration profiles...
      </div>
    );
  }

  const avgPeakTariff =
    Object.values(draft.zoneConfigs).reduce((acc, z) => acc + z.tariffPeakAed, 0) /
    Math.max(1, Object.keys(draft.zoneConfigs).length);
  const projectedDailyRevenue = Math.round(
    (11800 +
      state.spaces.filter((s) => s.status !== 'free').length * avgPeakTariff * 6.2 +
      draft.operations.serviceFeeAed * 120) *
      (1 + draft.operations.vatPct / 100)
  );

  const bulkAdjustZones = (deltaPeak: number, fixedGrace?: number) => {
    const nextZoneConfigs = { ...draft.zoneConfigs };
    for (const z of state.zones) {
      const cur = nextZoneConfigs[z.id] || {
        tariffPeakAed: z.tariffPeakAed,
        tariffOffPeakAed: z.tariffOffPeakAed,
        maxDurationHours: z.maxDurationHours,
        gracePeriodMinutes: z.gracePeriodMinutes,
        evSurchargePct: 0,
      };
      nextZoneConfigs[z.id] = {
        ...cur,
        tariffPeakAed: Number(clamp(cur.tariffPeakAed + deltaPeak, 0, 100).toFixed(1)),
        gracePeriodMinutes: fixedGrace !== undefined ? fixedGrace : cur.gracePeriodMinutes,
      };
    }
    setDraft({ ...draft, zoneConfigs: nextZoneConfigs });
  };

  const peakStartPct = (draft.operations.peakStartHour / 24) * 100;
  const peakEndPct = (draft.operations.peakEndHour / 24) * 100;
  const peakWidthPct = Math.max(4, peakEndPct >= peakStartPct ? peakEndPct - peakStartPct : 100 - peakStartPct);

  const isViewingLive = !creatingNew && selectedProfileId === state.activeConfigId && !isDirty;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="pb-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT RAIL: Profile Directory (ID + Name + Instant Switch) */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-2 p-[1.5px] rounded-[22px] bg-gradient-to-br from-sky-300/75 via-slate-200/70 to-emerald-300/65 dark:from-sky-500/40 dark:via-slate-700/80 dark:to-emerald-500/40 shadow-sm">
          <div className="rounded-[20.5px] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/75 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0F2942] to-[#0054A6] text-white flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {t.cfgTitle}
                  </h1>
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {configs.length}{' '}
                    {pickLang(lang, { en: 'Profiles', ar: 'ملفات', ur: 'پروفائلز', ru: 'Профилей' })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartCloneNew}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-[#0054A6] text-slate-800 hover:text-white dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-sky-500 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                <span>{pickLang(lang, { en: 'Clone', ar: 'نسخ', ur: 'کلون', ru: 'Копия' })}</span>
              </button>
            </div>

            <div className="space-y-2">
              {creatingNew && (
                <div className="p-2.5 rounded-xl border-2 border-amber-400/80 bg-amber-50/75 dark:bg-amber-950/25 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-extrabold">
                      {draft.id}
                    </span>
                    <span className="text-[9.5px] font-bold uppercase text-amber-700 dark:text-amber-300">
                      {pickLang(lang, { en: 'New Draft', ar: 'مسودة جديدة', ur: 'نیا مسودہ', ru: 'Черновик' })}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {draft.name}
                  </div>
                </div>
              )}

              {configs.map((cfg) => {
                const isSelected = !creatingNew && cfg.id === selectedProfileId;
                const isLive = cfg.id === state.activeConfigId;
                return (
                  <div
                    key={cfg.id}
                    onClick={() => handleSelectProfile(cfg.id)}
                    className={`rounded-xl p-2.5 border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-[#0054A6] bg-sky-50/85 dark:bg-sky-950/30 shadow-xs'
                        : isLive
                          ? 'border-emerald-400/70 bg-emerald-50/35 dark:bg-emerald-950/15 hover:bg-emerald-50/60'
                          : 'border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-800 text-white dark:text-sky-300 font-mono text-[10px] font-extrabold">
                            {cfg.id}
                          </span>
                          {isLive && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9.5px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-200" />
                              <span>{pickLang(lang, { en: 'LIVE', ar: 'نشط', ur: 'لائیو', ru: 'АКТ' })}</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-1.5 truncate">
                          {cfg.name}
                        </div>
                      </div>

                      {!isLive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDirectActivateSelected(cfg.id);
                          }}
                          className="px-2 py-1 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6] text-[#0054A6] hover:text-white dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500 dark:hover:text-white text-[10px] font-bold transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          {pickLang(lang, { en: 'Apply', ar: 'تطبيق', ur: 'لاگو', ru: 'Прим.' })}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
                      <span>
                        A1 {cfg.zoneConfigs.PZ_A1?.tariffPeakAed} · B2 {cfg.zoneConfigs.PZ_B2?.tariffPeakAed} AED
                      </span>
                      <span>
                        {cfg.fines.nonPaymentAed} AED · {cfg.defaultAdminLanguage.toUpperCase()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {pickLang(lang, {
                en: 'Select any profile to edit its ID, tariffs, fines, ANPR & robot rules, then Confirm & Apply across the entire parking system.',
                ar: 'اختر أي ملف لتعديل التعرفة والغرامات ومعايير ANPR والروبوت، ثم أكّد لتطبيقه فوراً على كامل المنظومة.',
                ur: 'کسی بھی پروفائل کو منتخب کر کے ٹیرف، جرمانے اور اصول تبدیل کریں اور پورے سسٹم پر لاگو کریں۔',
                ru: 'Выберите профиль для редактирования тарифов, штрафов и правил ANPR/RMS, затем подтвердите применение.',
              })}
            </div>
          </div>
        </aside>

        {/* RIGHT WORKSPACE: Compact Header + Section Studio */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-3.5 min-w-0">
          {/* Compact Top Action & Identity Bar */}
          <div className="p-[1.5px] rounded-[22px] bg-gradient-to-br from-[#0054A6]/65 via-sky-300/75 to-emerald-400/65 dark:from-sky-500/45 dark:via-slate-700 dark:to-emerald-500/40 shadow-sm">
            <div className="rounded-[20.5px] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-2xl p-4 space-y-3">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                {/* Inline Editable Identity */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                  <div className="shrink-0">
                    <label className="sr-only">{t.cfgProfileId}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.id}
                      onChange={(e) =>
                        setDraft({ ...draft, id: e.target.value.toUpperCase().replace(/\s+/g, '-') })
                      }
                      placeholder="CFG-CUSTOM-01"
                      className="w-36 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 font-mono text-xs font-extrabold text-[#0054A6] dark:text-sky-300 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label className="sr-only">{t.cfgProfileName}</label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder="Configuration Profile Name"
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                    />
                  </div>
                </div>

                {/* Live Compact Metrics + Primary Save & Confirm CTA */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="text-slate-400 me-1">Rev</span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {projectedDailyRevenue.toLocaleString()}
                      </span>
                    </div>
                    <span className="text-slate-300 dark:text-slate-600">|</span>
                    <div>
                      <span className="text-slate-400 me-1">Grace</span>
                      <span className="font-extrabold text-amber-600 dark:text-amber-400">
                        {draft.enforcement.initialGraceMin}m
                      </span>
                    </div>
                    <span className="text-slate-300 dark:text-slate-600">|</span>
                    <div>
                      <span className="text-slate-400 me-1">Fine</span>
                      <span className="font-extrabold text-rose-600 dark:text-rose-400">
                        {draft.fines.nonPaymentAed}
                      </span>
                    </div>
                  </div>

                  {isDirty && (
                    <button
                      type="button"
                      onClick={handleResetDraft}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t.cfgResetDraft}</span>
                    </button>
                  )}

                  {!creatingNew && selectedProfileId !== state.activeConfigId && !isDirty && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDirectActivateSelected(selectedProfileId)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.cfgActivateProfile}</span>
                    </button>
                  )}

                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.985 }}
                    disabled={busy}
                    onClick={() => setShowConfirmModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:from-[#004488] hover:to-[#0369A1] text-white text-xs font-bold shadow-md shadow-[#0054A6]/20 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{t.cfgSaveConfirm}</span>
                    {diffs.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-white/20 font-mono text-[10px] font-extrabold tabular-nums">
                        {diffs.length}
                      </span>
                    )}
                  </motion.button>
                </div>
              </div>

              {/* Subtle Description Input + Active/Dirty Status Row */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder={t.cfgProfileDesc}
                  className="flex-1 px-2.5 py-1 rounded-lg bg-slate-50/80 dark:bg-slate-800/50 border border-transparent focus:border-slate-300 dark:focus:border-slate-700 text-xs text-slate-600 dark:text-slate-300 focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0 text-[11px]">
                  {isViewingLive ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t.cfgAppliedLive}</span>
                    </span>
                  ) : isDirty ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>
                        {t.cfgUnsavedChanges} ({diffs.length})
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      <span>
                        {pickLang(lang, {
                          en: 'Saved standby profile',
                          ar: 'ملف محفوظ غير مفعّل',
                          ur: 'محفوظ شدہ غیر فعال پروفائل',
                          ru: 'Сохранённый резервный профиль',
                        })}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {errorBanner && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-800 dark:text-rose-200 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>{errorBanner}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    className="p-1 rounded-lg hover:bg-rose-500/15 cursor-pointer"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {feedbackBanner && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{feedbackBanner}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeedbackBanner(null)}
                    className="p-1 rounded-lg hover:bg-emerald-500/15 cursor-pointer"
                    aria-label="Dismiss"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Segmented Category Navigation */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 backdrop-blur-xl">
            {(
              [
                { id: 'tariffs', label: t.cfgSectionTariffs, icon: DollarSign },
                { id: 'fines', label: t.cfgSectionFines, icon: ShieldAlert },
                { id: 'enforcement', label: t.cfgSectionEnforcement, icon: Bot },
                { id: 'system', label: t.cfgSectionSystem, icon: Globe },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSection(tab.id)}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* SECTION 1: ZONE TARIFFS MATRIX & BILLING */}
          {section === 'tariffs' && (
            <div className="space-y-3.5">
              {/* Interactive Zone Tariff Matrix Table */}
              <div className="p-[1.5px] rounded-2xl bg-gradient-to-br from-sky-300/70 via-white to-teal-300/60 dark:from-sky-500/35 dark:via-slate-800 dark:to-emerald-500/35">
                <div className="rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/75 dark:border-slate-800">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {pickLang(lang, {
                          en: 'Zone Tariffs & Duration Matrix',
                          ar: 'مصفوفة تعرفة المناطق والمدد القصوى',
                          ur: 'زون ٹیرف اور دورانیہ میٹرکس',
                          ru: 'Матрица тарифов и лимитов по зонам',
                        })}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pickLang(lang, {
                          en: 'Adjust hourly rates, stay limits, grace windows, and EV charging surcharges per zone.',
                          ar: 'عدّل تعرفة الذروة وخارج الذروة وأقصى مدة ومهلة السماح لكل منطقة.',
                          ur: 'ہر زون کے لیے پیک/آف پیک ریٹ، زیادہ سے زیادہ قیام اور EV سرچارج سیٹ کریں۔',
                          ru: 'Настройте почасовые ставки, макс. время, льготу и надбавку за EV.',
                        })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => bulkAdjustZones(1)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                      >
                        +1 AED {pickLang(lang, { en: 'Peak', ar: 'ذروة', ur: 'پیک', ru: 'Пик' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => bulkAdjustZones(-1)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                      >
                        -1 AED {pickLang(lang, { en: 'Peak', ar: 'ذروة', ur: 'پیک', ru: 'Пик' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => bulkAdjustZones(0, 10)}
                        className="px-2.5 py-1 rounded-lg bg-[#0054A6]/10 hover:bg-[#0054A6]/20 text-[11px] font-bold text-[#0054A6] dark:text-sky-300 transition-colors cursor-pointer"
                      >
                        {pickLang(lang, { en: 'Unify 10m Grace', ar: 'توحيد مهلة 10د', ur: '10م گریس یکساں', ru: 'Льгота 10м всем' })}
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse">
                      <thead>
                        <tr className="bg-slate-50/90 dark:bg-slate-800/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/75 dark:border-slate-800">
                          <th className="py-2.5 px-4 text-start">
                            {pickLang(lang, { en: 'Zone', ar: 'المنطقة', ur: 'زون', ru: 'Зона' })}
                          </th>
                          <th className="py-2.5 px-3 text-center">
                            {pickLang(lang, { en: 'Peak (AED/h)', ar: 'الذروة', ur: 'پیک (AED)', ru: 'Пик (AED)' })}
                          </th>
                          <th className="py-2.5 px-3 text-center">
                            {pickLang(lang, { en: 'Off-Peak', ar: 'خارج الذروة', ur: 'آف پیک', ru: 'Вне пика' })}
                          </th>
                          <th className="py-2.5 px-3 text-center">
                            {pickLang(lang, { en: 'Max Stay', ar: 'أقصى مدة', ur: 'زیادہ وقت', ru: 'Макс. ч' })}
                          </th>
                          <th className="py-2.5 px-3 text-center">
                            {pickLang(lang, { en: 'Grace', ar: 'المهلة', ur: 'گریس', ru: 'Льгота' })}
                          </th>
                          <th className="py-2.5 px-3 text-center">
                            {pickLang(lang, { en: 'EV Surcharge', ar: 'رسوم EV', ur: 'EV سرچارج', ru: 'EV %' })}
                          </th>
                          <th className="py-2.5 px-3 text-center">
                            {pickLang(lang, { en: 'Hours (HH:MM-HH:MM)', ar: 'ساعات العمل', ur: 'اوقات', ru: 'Часы' })}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                        {state.zones.map((zone) => {
                          const zc = draft.zoneConfigs[zone.id] || {
                            tariffPeakAed: zone.tariffPeakAed,
                            tariffOffPeakAed: zone.tariffOffPeakAed,
                            maxDurationHours: zone.maxDurationHours,
                            gracePeriodMinutes: zone.gracePeriodMinutes,
                            evSurchargePct: 0,
                          };
                          const updateZone = (patch: Partial<typeof zc>) => {
                            setDraft({
                              ...draft,
                              zoneConfigs: {
                                ...draft.zoneConfigs,
                                [zone.id]: { ...zc, ...patch },
                              },
                            });
                          };
                          return (
                            <tr
                              key={zone.id}
                              className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="px-1.5 py-0.5 rounded bg-[#0054A6]/10 text-[#0054A6] dark:bg-sky-500/20 dark:text-sky-300 font-mono text-[10px] font-extrabold">
                                    {zone.code}
                                  </span>
                                  <div>
                                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                                      {zone.name}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                      {zone.category}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.tariffPeakAed}
                                  min={0}
                                  max={100}
                                  step={0.5}
                                  unit="AED"
                                  accentClass="text-[#0054A6] dark:text-sky-300"
                                  onChange={(v) => updateZone({ tariffPeakAed: v })}
                                />
                              </td>
                              <td className="py-3 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.tariffOffPeakAed}
                                  min={0}
                                  max={100}
                                  step={0.5}
                                  unit="AED"
                                  onChange={(v) => updateZone({ tariffOffPeakAed: v })}
                                />
                              </td>
                              <td className="py-3 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.maxDurationHours}
                                  min={1}
                                  max={24}
                                  step={1}
                                  unit="h"
                                  onChange={(v) => updateZone({ maxDurationHours: v })}
                                />
                              </td>
                              <td className="py-3 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.gracePeriodMinutes}
                                  min={0}
                                  max={60}
                                  step={1}
                                  unit="m"
                                  accentClass="text-amber-600 dark:text-amber-400"
                                  onChange={(v) => updateZone({ gracePeriodMinutes: v })}
                                />
                              </td>
                              <td className="py-3 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.evSurchargePct}
                                  min={0}
                                  max={50}
                                  step={5}
                                  unit="%"
                                  accentClass="text-emerald-600 dark:text-emerald-400"
                                  onChange={(v) => updateZone({ evSurchargePct: v })}
                                />
                              </td>
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="text"
                                  dir="ltr"
                                  aria-label={`Operating hours for ${zone.code}`}
                                  value={zc.operatingHours ?? '08:00-22:00'}
                                  onChange={(e) => updateZone({ operatingHours: e.target.value })}
                                  placeholder="08:00-22:00"
                                  className="w-28 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 font-mono text-[11px] font-bold text-center text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0054A6]"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Daily Automated Scanning & Patrol Rounds per Area (Inspector, Patrol, Robot, Drone) */}
              <div className="p-[1.5px] rounded-2xl bg-gradient-to-br from-emerald-300/65 via-white to-sky-300/65 dark:from-emerald-500/35 dark:via-slate-800 dark:to-sky-500/35">
                <div className="rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        {pickLang(lang, {
                          en: 'Daily Automated Scanning & Patrol Rounds per Area',
                          ar: 'جدول جولات المسح والتفتيش اليومية لكل منطقة',
                        })}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pickLang(lang, {
                          en: 'Configure how many scanning rounds per day each unit (Inspector, Patrol, Robot, Drone) executes automatically and track round coverage %.',
                          ar: 'حدد عدد جولات المسح اليومية التلقائية للمفتش والدورية والروبوت والدرون مع متابعة نسبة تغطية كل جولة.',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[10.5px] font-extrabold uppercase text-slate-500">
                          <th className="py-2 px-3 text-start">{pickLang(lang, { en: 'Parking Area / Zone', ar: 'المنطقة' })}</th>
                          <th className="py-2 px-3 text-center">{pickLang(lang, { en: 'Inspector / Day', ar: 'المفتش / يوم' })}</th>
                          <th className="py-2 px-3 text-center">{pickLang(lang, { en: 'Patrol / Day', ar: 'الدورية / يوم' })}</th>
                          <th className="py-2 px-3 text-center">{pickLang(lang, { en: 'Robot / Day', ar: 'الروبوت / يوم' })}</th>
                          <th className="py-2 px-3 text-center">{pickLang(lang, { en: 'Drone (Standby)', ar: 'الدرون (غير مفعل)' })}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {state.zones.map((zone) => {
                          const zc = draft.zoneConfigs[zone.id] || {
                            tariffPeakAed: zone.tariffPeakAed,
                            tariffOffPeakAed: zone.tariffOffPeakAed,
                            maxDurationHours: zone.maxDurationHours,
                            gracePeriodMinutes: zone.gracePeriodMinutes,
                            evSurchargePct: 15,
                            operatingHours: '08:00-22:00',
                            inspectorRoundsPerDay: 4,
                            patrolRoundsPerDay: 4,
                            robotRoundsPerDay: 6,
                            droneRoundsPerDay: 0,
                          };
                          const updateZoneRounds = (patch: Partial<ParkingSystemConfig['zoneConfigs'][string]>) => {
                            setDraft({
                              ...draft,
                              zoneConfigs: {
                                ...draft.zoneConfigs,
                                [zone.id]: { ...zc, ...patch },
                              },
                            });
                          };
                          return (
                            <tr key={`rounds-${zone.id}`}>
                              <td className="py-2.5 px-3">
                                <div className="font-extrabold text-slate-900 dark:text-white">{zone.name}</div>
                                <div className="font-mono text-[10px] text-slate-500">{zone.code}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.inspectorRoundsPerDay ?? 4}
                                  min={0}
                                  max={24}
                                  step={1}
                                  unit="x"
                                  accentClass="text-[#0054A6] dark:text-sky-300"
                                  onChange={(v) => updateZoneRounds({ inspectorRoundsPerDay: v })}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.patrolRoundsPerDay ?? 4}
                                  min={0}
                                  max={24}
                                  step={1}
                                  unit="x"
                                  accentClass="text-indigo-600 dark:text-indigo-300"
                                  onChange={(v) => updateZoneRounds({ patrolRoundsPerDay: v })}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <StepperControl
                                  compact
                                  value={zc.robotRoundsPerDay ?? 6}
                                  min={0}
                                  max={48}
                                  step={1}
                                  unit="x"
                                  accentClass="text-emerald-600 dark:text-emerald-400"
                                  onChange={(v) => updateZoneRounds({ robotRoundsPerDay: v })}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 font-mono text-[10.5px] font-bold">
                                  0x · {pickLang(lang, { en: 'Inactive', ar: 'غير مفعل' })}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Peak Schedule Timeline + Billing Taxes */}
              <div className="p-[1.5px] rounded-2xl bg-gradient-to-br from-indigo-300/65 via-white to-sky-300/65 dark:from-indigo-500/35 dark:via-slate-800 dark:to-sky-500/35">
                <div className="rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      {pickLang(lang, {
                        en: 'Peak Hours Window, VAT & Service Fee',
                        ar: 'فترة الذروة والضريبة ورسوم الخدمة',
                        ur: 'پیک اوقات، ٹیکس اور سروس فیس',
                        ru: 'Часы пик, НДС и сервисный сбор',
                      })}
                    </h3>
                    <span dir="ltr" className="font-mono text-xs font-bold text-[#0054A6] dark:text-sky-300">
                      {String(draft.operations.peakStartHour).padStart(2, '0')}:00 →{' '}
                      {String(draft.operations.peakEndHour).padStart(2, '0')}:00
                    </span>
                  </div>

                  {/* Visual 24-Hour Peak Bar */}
                  <div dir="ltr" className="space-y-1">
                    <div className="relative h-4 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200/80 dark:border-slate-700">
                      <div
                        style={{ left: `${peakStartPct}%`, width: `${peakWidthPct}%` }}
                        className="absolute inset-y-0 bg-gradient-to-r from-[#0054A6] via-sky-500 to-teal-500 rounded-md transition-all duration-300"
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-mono text-slate-400">
                      <span>00:00</span>
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>24:00</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Peak Start', ar: 'بداية الذروة', ur: 'پیک آغاز', ru: 'Начало пика' })}
                      </span>
                      <StepperControl
                        compact
                        value={draft.operations.peakStartHour}
                        min={0}
                        max={23}
                        unit="h"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            operations: { ...draft.operations, peakStartHour: v },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Peak End', ar: 'نهاية الذروة', ur: 'پیک اختتام', ru: 'Конец пика' })}
                      </span>
                      <StepperControl
                        compact
                        value={draft.operations.peakEndHour}
                        min={0}
                        max={23}
                        unit="h"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            operations: { ...draft.operations, peakEndHour: v },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'VAT Rate', ar: 'نسبة الضريبة', ur: 'VAT شرح', ru: 'Ставка НДС' })}
                      </span>
                      <StepperControl
                        compact
                        value={draft.operations.vatPct}
                        min={0}
                        max={25}
                        step={0.5}
                        unit="%"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            operations: { ...draft.operations, vatPct: v },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Service Fee', ar: 'رسوم الخدمة', ur: 'سروس فیس', ru: 'Серв. сбор' })}
                      </span>
                      <StepperControl
                        compact
                        value={draft.operations.serviceFeeAed}
                        min={0}
                        max={20}
                        step={0.5}
                        unit="AED"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            operations: { ...draft.operations, serviceFeeAed: v },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1 col-span-2 sm:col-span-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        <span>{pickLang(lang, { en: 'Occ. Target', ar: 'سقف الإشغال', ur: 'ہدف حد', ru: 'Лимит' })}</span>
                        <span className="font-mono text-[#0054A6] dark:text-sky-300">
                          {draft.operations.targetOccupancyCeilingPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={98}
                        value={draft.operations.targetOccupancyCeilingPct}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            operations: {
                              ...draft.operations,
                              targetOccupancyCeilingPct: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full accent-[#0054A6] mt-2 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Configurable Towing & Roadside Service Fees (AED) */}
                  <div className="pt-3 mt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0054A6] dark:text-sky-400">
                      {pickLang(lang, {
                        en: 'Towing & Roadside Service Fees (AED)',
                        ar: 'رسوم خدمات السحب والمساعدة على الطريق (درهم)',
                      })}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          { key: 'towing' as const, en: 'Flatbed Towing', ar: 'سحب وونش', def: 250, max: 1000 },
                          { key: 'battery' as const, en: 'Battery Jump', ar: 'شحن بطارية', def: 85, max: 500 },
                          { key: 'tire' as const, en: 'Flat Tire Change', ar: 'تبديل إطار', def: 95, max: 500 },
                          { key: 'fuel' as const, en: 'Emergency Fuel', ar: 'تزويد وقود', def: 75, max: 500 },
                          { key: 'lockout' as const, en: 'Lockout Unlock', ar: 'فتح المركبة', def: 120, max: 500 },
                        ] as const
                      ).map((item) => {
                        const curFees = draft.operations.towingFeesAed || {
                          towing: 250,
                          battery: 85,
                          tire: 95,
                          fuel: 75,
                          lockout: 120,
                        };
                        return (
                          <div key={item.key} className="space-y-1">
                            <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                              {lang === 'ar' ? item.ar : item.en}
                            </span>
                            <StepperControl
                              compact
                              value={curFees[item.key] ?? item.def}
                              min={0}
                              max={item.max}
                              step={5}
                              unit="AED"
                              onChange={(v) =>
                                setDraft({
                                  ...draft,
                                  operations: {
                                    ...draft.operations,
                                    towingFeesAed: { ...curFees, [item.key]: v },
                                  },
                                })
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: VIOLATIONS & FINES LEDGER */}
          {section === 'fines' && (
            <>
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
              <div className="xl:col-span-8 p-[1.5px] rounded-2xl bg-gradient-to-br from-rose-300/70 via-white to-amber-300/65 dark:from-rose-500/40 dark:via-slate-800 dark:to-amber-500/35">
                <div className="rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl divide-y divide-slate-200/70 dark:divide-slate-800">
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                      <span>{t.cfgSectionFines}</span>
                    </h2>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {pickLang(lang, {
                        en: 'Synced to Inspection Cases Queue',
                        ar: 'مربوطة مباشرة بطابور حالات التفتيش',
                        ur: 'انسپکشن کیسز سے براہ راست منسلک',
                        ru: 'Синхронизировано с очередью дел',
                      })}
                    </span>
                  </div>

                  {(
                    [
                      {
                        key: 'nonPaymentAed',
                        label: pickLang(lang, { en: 'Non-Payment Violation', ar: 'مخالفة عدم سداد الرسوم', ur: 'عدم ادائیگی جرمانہ', ru: 'Неоплата парковки' }),
                        presets: [100, 150, 200],
                      },
                      {
                        key: 'overstayAed',
                        label: pickLang(lang, { en: 'Session Overstay Violation', ar: 'مخالفة تجاوز مدة الوقوف', ur: 'مقررہ وقت سے تجاوز', ru: 'Превышение времени' }),
                        presets: [100, 150, 250],
                      },
                      {
                        key: 'podMisuseAed',
                        label: pickLang(lang, { en: 'POD / Accessible Bay Misuse', ar: 'إشغال موقف أصحاب الهمم', ur: 'POD سلاٹ کا غلط استعمال', ru: 'Нарушение мест МГН (POD)' }),
                        presets: [500, 1000, 1500],
                      },
                      {
                        key: 'evNonChargingAed',
                        label: pickLang(lang, { en: 'EV Non-Charging / Blocking', ar: 'إشغال موقف شحن دون شحن', ur: 'EV چارجنگ کے بغیر پارکنگ', ru: 'Блокировка EV-зарядки' }),
                        presets: [200, 300, 500],
                      },
                      {
                        key: 'restrictedZoneAed',
                        label: pickLang(lang, { en: 'Restricted / Emergency Zone', ar: 'الوقوف في منطقة محظورة / طوارئ', ur: 'ممنوعہ / ایمرجنسی زون', ru: 'Запретная / экстренная зона' }),
                        presets: [300, 500, 1000],
                      },
                    ] as const
                  ).map((item) => {
                    const val = draft.fines[item.key];
                    const earlyVal = Math.round(
                      val * (1 - draft.fines.earlyPaymentDiscountPct / 100)
                    );
                    const repeatVal = Math.round(val * draft.fines.repeatOffenderMultiplier);
                    return (
                      <div
                        key={item.key}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {item.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono tabular-nums">
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              {pickLang(lang, { en: 'Early:', ar: 'مبكر:', ur: 'قبل:', ru: 'Скидка:' })} AED{' '}
                              {earlyVal}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {pickLang(lang, { en: 'Repeat:', ar: 'مكرر:', ur: 'مکرر:', ru: 'Повтор:' })} AED{' '}
                              {repeatVal}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="hidden md:flex items-center gap-1">
                            {item.presets.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() =>
                                  setDraft({
                                    ...draft,
                                    fines: { ...draft.fines, [item.key]: p },
                                  })
                                }
                                className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                                  val === p
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                                }`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                          <StepperControl
                            value={val}
                            min={0}
                            max={5000}
                            step={25}
                            unit="AED"
                            accentClass="text-rose-600 dark:text-rose-400"
                            onChange={(v) =>
                              setDraft({
                                ...draft,
                                fines: { ...draft.fines, [item.key]: v },
                              })
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modifiers & Settlement Card */}
              <div className="xl:col-span-4 p-[1.5px] rounded-2xl bg-gradient-to-br from-amber-300/70 via-white to-rose-300/60 dark:from-amber-500/35 dark:via-slate-800 dark:to-rose-500/35">
                <div className="h-full rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-5">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {pickLang(lang, {
                      en: 'Multipliers & Early Settlement',
                      ar: 'مضاعفات التكرار وخصم السداد المبكر',
                      ur: 'مکرر جرمانہ اور قبل از وقت رعایت',
                      ru: 'Коэффициенты и скидки',
                    })}
                  </h3>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>
                        {pickLang(lang, {
                          en: 'Repeat Offender Multiplier',
                          ar: 'معامل تكرار المخالفة',
                          ur: 'مکرر خلاف ورزی ملٹی پلائر',
                          ru: 'Множитель за повтор',
                        })}
                      </span>
                      <span className="font-mono text-rose-600 dark:text-rose-400 tabular-nums">
                        {draft.fines.repeatOffenderMultiplier.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.0}
                      max={3.0}
                      step={0.25}
                      value={draft.fines.repeatOffenderMultiplier}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          fines: {
                            ...draft.fines,
                            repeatOffenderMultiplier: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-rose-600 cursor-pointer"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>
                        {pickLang(lang, {
                          en: 'Early Settlement Discount (30d)',
                          ar: 'خصم السداد المبكر (30 يوماً)',
                          ur: 'قبل از وقت ادائیگی رعایت',
                          ru: 'Скидка за оплату (30д)',
                        })}
                      </span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {draft.fines.earlyPaymentDiscountPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={draft.fines.earlyPaymentDiscountPct}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          fines: {
                            ...draft.fines,
                            earlyPaymentDiscountPct: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-3.5">
              <ViolationScheduleEditor draft={draft} lang={lang} onChange={setDraft} />
            </div>
            </>
          )}

          {/* SECTION 3: GRACE TIMELINE, ANPR & RMS */}
          {section === 'enforcement' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {/* Grace Engine Pipeline + Automation Toggles */}
              <div className="p-[1.5px] rounded-2xl bg-gradient-to-br from-amber-300/70 via-white to-sky-300/65 dark:from-amber-500/35 dark:via-slate-800 dark:to-sky-500/35">
                <div className="h-full rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-4">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>
                      {pickLang(lang, {
                        en: 'Automated Grace Engine Pipeline',
                        ar: 'مسار محرك المهلة التلقائي',
                        ur: 'خودکار گریس انجن ٹائم لائن',
                        ru: 'Конвейер льготного периода',
                      })}
                    </span>
                  </h2>

                  {/* Visual Pipeline Flow */}
                  <div dir="ltr" className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-center">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Step 1 · Capture</div>
                      <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white mt-0.5">
                        0m → {draft.enforcement.initialGraceMin}m
                      </div>
                    </div>
                    <div className="border-x border-slate-200 dark:border-slate-700">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Step 2 · Recheck</div>
                      <div className="font-mono text-xs font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                        +{draft.enforcement.systemRecheckMin}m
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase">Step 3 · Robot</div>
                      <div className="font-mono text-xs font-extrabold text-[#0054A6] dark:text-sky-300 mt-0.5">
                        +{draft.enforcement.robotReinspectMin}m
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Initial Grace', ar: 'المهلة الأولية', ur: 'ابتدائی گریس', ru: 'Нач. льгота' })}
                      </span>
                      <StepperControl
                        value={draft.enforcement.initialGraceMin}
                        min={1}
                        max={60}
                        unit="m"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, initialGraceMin: v },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'System Recheck', ar: 'إعادة الفحص', ur: 'ری چیک', ru: 'Перепроверка' })}
                      </span>
                      <StepperControl
                        value={draft.enforcement.systemRecheckMin}
                        min={1}
                        max={30}
                        unit="m"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, systemRecheckMin: v },
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {pickLang(lang, { en: 'Robot Inspect', ar: 'معاينة الروبوت', ur: 'روبوٹ معائنہ', ru: 'Выезд робота' })}
                      </span>
                      <StepperControl
                        value={draft.enforcement.robotReinspectMin}
                        min={1}
                        max={60}
                        unit="m"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, robotReinspectMin: v },
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {pickLang(lang, {
                            en: 'Auto-Dispatch RMS Robot on Unpaid Read',
                            ar: 'إرسال روبوت RMS تلقائياً عند عدم السداد',
                            ur: 'عدم ادائیگی پر خودکار روبوٹ روانگی',
                            ru: 'Автоотправка робота RMS при неоплате',
                          })}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={draft.enforcement.autoDispatchRobotOnUnpaid}
                        label="Auto-Dispatch RMS Robot"
                        onChange={(next) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, autoDispatchRobotOnUnpaid: next },
                          })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {pickLang(lang, {
                            en: 'Auto-Confirm Restricted Zone Violations (Zero Grace)',
                            ar: 'تأكيد تلقائي لمخالفات المناطق المحظورة دون مهلة',
                            ur: 'ممنوعہ زون خلاف ورزی کی خودکار تصدیق',
                            ru: 'Автоподтверждение нарушений в запретной зоне',
                          })}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={draft.enforcement.autoConfirmRestrictedZone}
                        tone="rose"
                        label="Auto-Confirm Restricted Zone"
                        onChange={(next) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, autoConfirmRestrictedZone: next },
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* ANPR Accuracy & RMS Fleet Parameters */}
              <div className="p-[1.5px] rounded-2xl bg-gradient-to-br from-emerald-300/70 via-white to-sky-300/65 dark:from-emerald-500/35 dark:via-slate-800 dark:to-sky-500/35">
                <div className="h-full rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-4">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <ScanLine className="w-4 h-4 text-emerald-600" />
                    <span>
                      {pickLang(lang, {
                        en: 'ANPR Accuracy & RMS Fleet Parameters',
                        ar: 'عتبة دقة ANPR ومعايير حركة الروبوتات',
                        ur: 'ANPR درستگی اور RMS فلیٹ پیرامیٹرز',
                        ru: 'Пороги ANPR и параметры флота RMS',
                      })}
                    </span>
                  </h2>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>
                        {pickLang(lang, {
                          en: 'ANPR Exact-Match Confidence Threshold',
                          ar: 'عتبة الثقة لقراءة اللوحة التلقائية ANPR',
                          ur: 'ANPR درستگی اعتماد حد',
                          ru: 'Порог уверенности ANPR',
                        })}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0054A6]/10 text-[#0054A6] dark:text-sky-300 font-mono font-extrabold tabular-nums">
                        {draft.enforcement.anprConfidenceThresholdPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={75}
                      max={99}
                      step={1}
                      value={draft.enforcement.anprConfidenceThresholdPct}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          enforcement: {
                            ...draft.enforcement,
                            anprConfidenceThresholdPct: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#0054A6] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] font-mono text-slate-400">
                      <span>75% Permissive</span>
                      <span>90% Balanced</span>
                      <span>99% Strict</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2">
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                        {pickLang(lang, { en: 'Patrol Speed (m/s)', ar: 'سرعة الدورية (م/ث)', ur: 'گشت رفتار (m/s)', ru: 'Скорость (м/с)' })}
                      </span>
                      <StepperControl
                        value={draft.enforcement.speedPatrolMps}
                        min={0.5}
                        max={3.0}
                        step={0.1}
                        unit="m/s"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, speedPatrolMps: v },
                          })
                        }
                      />
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2">
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                        {pickLang(lang, { en: 'Auto-Dock Battery (%)', ar: 'الشحن التلقائي للبطارية', ur: 'آٹو ڈاک بیٹری (%)', ru: 'Возврат на заряд' })}
                      </span>
                      <StepperControl
                        value={draft.enforcement.batteryReturnThresholdPct}
                        min={10}
                        max={50}
                        step={5}
                        unit="%"
                        accentClass="text-emerald-600 dark:text-emerald-400"
                        onChange={(v) =>
                          setDraft({
                            ...draft,
                            enforcement: { ...draft.enforcement, batteryReturnThresholdPct: v },
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: ADMIN LANGUAGE & POLICY FLAGS */}
          {section === 'system' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
              <div className="xl:col-span-7 p-[1.5px] rounded-2xl bg-gradient-to-br from-sky-300/70 via-white to-indigo-300/65 dark:from-sky-500/35 dark:via-slate-800 dark:to-indigo-500/35">
                <div className="h-full rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <Globe className="w-4 h-4 text-[#0054A6] dark:text-sky-400" />
                      <span>
                        {pickLang(lang, {
                          en: 'Admin & Control Room Language',
                          ar: 'لغة لوحة الإدارة وغرفة العمليات',
                          ur: 'ایڈمن اور کنٹرول روم زبان',
                          ru: 'Язык панели администратора',
                        })}
                      </span>
                    </h2>
                    <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                      EN · AR · UR · RU
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const selected = draft.defaultAdminLanguage === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => {
                            setDraft({ ...draft, defaultAdminLanguage: opt.code });
                            onChangeLang(opt.code);
                          }}
                          className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                            selected
                              ? 'bg-gradient-to-br from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white border-[#0054A6] shadow-sm'
                              : 'bg-slate-50/80 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold ${
                                selected ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-700'
                              }`}
                            >
                              {opt.short}
                            </span>
                            <span className="text-[10px] font-mono uppercase opacity-75">{opt.dir}</span>
                          </div>
                          <div className="text-sm font-extrabold mt-2">{opt.nativeLabel}</div>
                          <div className={`text-[10px] ${selected ? 'text-sky-100' : 'text-slate-500'}`}>
                            {opt.englishLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {pickLang(lang, {
                        en: 'Switch live console language automatically on Apply',
                        ar: 'تحويل لغة لوحة التحكم تلقائياً عند تفعيل الإعداد',
                        ur: 'پروفائل لاگو کرتے وقت کنسول زبان خودکار تبدیل کریں',
                        ru: 'Переключать язык интерфейса при активации профиля',
                      })}
                    </span>
                    <ToggleSwitch
                      checked={applyAdminLangOnConfirm}
                      label="Auto-switch console language"
                      onChange={setApplyAdminLangOnConfirm}
                    />
                  </div>
                </div>
              </div>

              <div className="xl:col-span-5 p-[1.5px] rounded-2xl bg-gradient-to-br from-teal-300/70 via-white to-sky-300/65 dark:from-teal-500/35 dark:via-slate-800 dark:to-sky-500/35">
                <div className="h-full rounded-[14.5px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 space-y-3">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>
                      {pickLang(lang, {
                        en: 'System-Wide Policy Flags',
                        ar: 'خيارات التشغيل على مستوى المنظومة',
                        ur: 'سسٹم سطح کی پالیسی ترجیحات',
                        ru: 'Системные параметры политики',
                      })}
                    </span>
                  </h2>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {pickLang(lang, {
                          en: 'Dynamic Bay Guidance Signs',
                          ar: 'التوجيه الديناميكي للمناطق الشاغرة',
                          ur: 'ڈائنامک پارکنگ رہنمائی',
                          ru: 'Динамическая навигация по зонам',
                        })}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {pickLang(lang, {
                          en: 'Redirect incoming traffic away from saturated zones',
                          ar: 'توجيه المركبات تلقائياً للمناطق الأقل إشغالاً',
                          ur: 'مصروف زون سے خالی زون کی طرف رہنمائی',
                          ru: 'Перенаправление трафика из перегруженных зон',
                        })}
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={draft.operations.dynamicGuidanceEnabled}
                      label="Dynamic Bay Guidance Signs"
                      onChange={(next) =>
                        setDraft({
                          ...draft,
                          operations: { ...draft.operations, dynamicGuidanceEnabled: next },
                        })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {pickLang(lang, {
                          en: 'Free Night Parking Courtesy (00:00 – 06:00)',
                          ar: 'إعفاء ليلي مجاني للمواقف (12 ص – 6 ص)',
                          ur: 'رات کی مفت پارکنگ سہولت (00:00 – 06:00)',
                          ru: 'Бесплатная ночная парковка (00:00 – 06:00)',
                        })}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {pickLang(lang, {
                          en: 'Suspend automated billing outside operational hours',
                          ar: 'تعليق الفوترة التلقائية خلال ساعات الليل المحددة',
                          ur: 'رات کے اوقات میں خودکار بلنگ معطل رکھیں',
                          ru: 'Приостановка списаний в ночные часы',
                        })}
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={draft.operations.nightFreeParking}
                      tone="emerald"
                      label="Free Night Parking Courtesy"
                      onChange={(next) =>
                        setDraft({
                          ...draft,
                          operations: { ...draft.operations, nightFreeParking: next },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Portal-Rendered Confirmation & Diff Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showConfirmModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                dir={isRtl ? 'rtl' : 'ltr'}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-md"
                onClick={() => !busy && setShowConfirmModal(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xl p-[1.5px] rounded-[24px] bg-gradient-to-br from-[#0054A6] via-sky-400 to-emerald-400 shadow-2xl"
                >
                  <div className="rounded-[22.5px] bg-white/98 dark:bg-[#0F172A]/98 backdrop-blur-2xl p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F2942] to-[#0054A6] text-white flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                            {t.cfgConfirmTitle}
                          </h3>
                          <div className="text-xs font-mono font-bold text-[#0054A6] dark:text-sky-400 mt-0.5">
                            {draft.id} · {draft.name}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => !busy && setShowConfirmModal(false)}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 cursor-pointer transition-colors"
                        aria-label="Close"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t.cfgConfirmDesc}
                    </p>

                    {diffs.length > 0 ? (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 p-3 space-y-1.5 max-h-56 overflow-y-auto">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                          {pickLang(lang, {
                            en: `Modified Parameters (${diffs.length})`,
                            ar: `التعديلات المعتمدة (${diffs.length})`,
                            ur: `تبدیل شدہ ترتیبات (${diffs.length})`,
                            ru: `Изменённые параметры (${diffs.length})`,
                          })}
                        </div>
                        {diffs.map((item, idx) => (
                          <div
                            key={`${item.label}-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs py-1 border-b last:border-b-0 border-slate-200/60 dark:border-slate-700/60"
                          >
                            <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                              {item.label}
                            </span>
                            <div dir="ltr" className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                              <span className="text-slate-400 line-through">{item.before}</span>
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                              <span className="font-extrabold text-[#0054A6] dark:text-sky-300">
                                {item.after}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 p-3 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                        <div>
                          <span className="text-slate-500 block text-[10px]">PZ_A1 / PZ_B2 Peak</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {draft.zoneConfigs.PZ_A1?.tariffPeakAed} / {draft.zoneConfigs.PZ_B2?.tariffPeakAed} AED/h
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Non-Payment / Restricted</span>
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            {draft.fines.nonPaymentAed} / {draft.fines.restrictedZoneAed} AED
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setShowConfirmModal(false)}
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {t.cfgCancelBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleConfirmSaveAndApply}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.cfgConfirmApplyBtn}</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
