import { pickLang, type Language } from '../i18n/translations';
import type { InspectionCase, ParkingSpace } from '../types/parkingHub';

type LocalizedLabel = { en: string; ar: string; ur: string; ru: string };

const RAW_VIOLATION_LABELS: Record<string, LocalizedLabel> = {
  disabled_spot: {
    en: 'POD Bay Misuse',
    ar: 'إساءة استخدام موقف أصحاب الهمم',
    ur: 'معذورین بے کا غلط استعمال',
    ru: 'Нарушение места МГН',
  },
  accessible_without_permit: {
    en: 'POD Bay Without Permit',
    ar: 'الوقوف بموقف أصحاب الهمم بدون تصريح',
    ur: 'پرمٹ کے بغیر معذورین بے',
    ru: 'Место МГН без пропуска',
  },
  fire_hydrant: {
    en: 'Fire Hydrant Obstruction',
    ar: 'الوقوف أمام فوهة إطفاء',
    ur: 'فائر ہائیڈرنٹ میں رکاوٹ',
    ru: 'Парковка у пожарного гидранта',
  },
  fire_lane: {
    en: 'Fire Lane Obstruction',
    ar: 'الوقوف في مسار الإطفاء',
    ur: 'فائر لین میں رکاوٹ',
    ru: 'Парковка на пожарной полосе',
  },
  pedestrian_crossing: {
    en: 'Pedestrian Crossing',
    ar: 'الوقوف على معبر المشاة',
    ur: 'پیدل کراسنگ پر پارکنگ',
    ru: 'Парковка на переходе',
  },
  sidewalk_parking: {
    en: 'Sidewalk Parking',
    ar: 'الوقوف على الرصيف',
    ur: 'فٹ پاتھ پر پارکنگ',
    ru: 'Парковка на тротуаре',
  },
  blocking_entrance: {
    en: 'Blocking Entrance',
    ar: 'إغلاق مدخل أو مخرج',
    ur: 'داخلی راستہ بند کرنا',
    ru: 'Блокировка въезда',
  },
  multiple_slots: {
    en: 'Multi-Slot Parking',
    ar: 'إشغال أكثر من موقف',
    ur: 'ایک سے زیادہ بے پر پارکنگ',
    ru: 'Занятие нескольких мест',
  },
  multi_slot_occupation: {
    en: 'Multi-Slot Parking',
    ar: 'إشغال أكثر من موقف',
    ur: 'ایک سے زیادہ بے پر پارکنگ',
    ru: 'Занятие нескольких мест',
  },
  outside_parking_zone: {
    en: 'Outside Parking Zone',
    ar: 'الوقوف خارج المنطقة المخصصة',
    ur: 'پارکنگ زون سے باہر پارکنگ',
    ru: 'Вне зоны парковки',
  },
  no_markings: {
    en: 'Unmarked Area Parking',
    ar: 'الوقوف في منطقة غير مخططة',
    ur: 'غیر نشان زدہ جگہ پارکنگ',
    ru: 'Парковка без разметки',
  },
  wrong_parking: {
    en: 'Improper Parking',
    ar: 'الوقوف الخاطئ',
    ur: 'غلط پارکنگ',
    ru: 'Неправильная парковка',
  },
  ev_non_charging: {
    en: 'EV Bay Misuse',
    ar: 'إساءة استخدام شحن EV',
    ur: 'ای وی بے غلط استعمال',
    ru: 'Нарушение EV-места',
  },
  overstay: {
    en: 'Overstay',
    ar: 'تجاوز الوقت المسموح',
    ur: 'زائد وقت پارکنگ',
    ru: 'Превышение времени',
  },
  non_payment: {
    en: 'Non-Payment',
    ar: 'عدم دفع التعرفة',
    ur: 'عدم ادائیگی',
    ru: 'Неоплаченная парковка',
  },
  restricted_zone: {
    en: 'Restricted Zone',
    ar: 'الوقوف في منطقة محظورة',
    ur: 'ممنوعہ زون پارکنگ',
    ru: 'Запретная зона',
  },
  double_parking: {
    en: 'Double Parking (2 Bays)',
    ar: 'إشغال موقفين',
    ur: 'دو بے پر پارکنگ',
    ru: 'Двойная парковка (2 места)',
  },
};

// Specificity order so specific physical offenses take precedence over generic "wrong_parking"
const RAW_PRIORITY = [
  'disabled_spot',
  'accessible_without_permit',
  'fire_hydrant',
  'fire_lane',
  'pedestrian_crossing',
  'blocking_entrance',
  'sidewalk_parking',
  'multiple_slots',
  'multi_slot_occupation',
  'outside_parking_zone',
  'no_markings',
  'ev_non_charging',
  'restricted_zone',
  'overstay',
  'non_payment',
  'wrong_parking',
];

function formatUnknownRawCode(code: string): string {
  return code
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function labelForRawCode(rawCode: string, lang: Language): string {
  const key = rawCode.trim().toLowerCase();
  const entry = RAW_VIOLATION_LABELS[key];
  if (entry) return pickLang(lang, entry);
  return formatUnknownRawCode(rawCode);
}

export function getExactViolationTags(
  caseRecord?: InspectionCase | null,
  lang: Language = 'en'
): string[] {
  const raw = caseRecord?.rmsMeta?.rawViolationTypes;
  if (!raw || raw.length === 0) return [];
  const normalized = Array.from(
    new Set(raw.map((r) => String(r || '').trim().toLowerCase()).filter(Boolean))
  );
  // Drop generic "wrong_parking" if a more specific physical violation is also tagged
  const filtered =
    normalized.length > 1 ? normalized.filter((r) => r !== 'wrong_parking') : normalized;
  filtered.sort((a, b) => {
    const ia = RAW_PRIORITY.indexOf(a);
    const ib = RAW_PRIORITY.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  return Array.from(new Set(filtered.map((code) => labelForRawCode(code, lang))));
}

export function getExactViolationLabel(
  caseRecord?: InspectionCase | null,
  spaceType?: ParkingSpace['type'],
  lang: Language = 'en'
): string {
  const tags = getExactViolationTags(caseRecord, lang);
  if (tags.length > 0) {
    return tags[0];
  }

  const vt = caseRecord?.violationType;
  if (vt === 'POD misuse' || (!vt && spaceType === 'POD')) {
    return pickLang(lang, RAW_VIOLATION_LABELS.disabled_spot);
  }
  if (vt === 'EV non-charging' || (!vt && spaceType === 'EV')) {
    return pickLang(lang, RAW_VIOLATION_LABELS.ev_non_charging);
  }
  if (vt === 'Double parking') {
    return pickLang(lang, RAW_VIOLATION_LABELS.double_parking);
  }
  if (vt === 'Restricted zone' || (!vt && spaceType === 'Restricted')) {
    return pickLang(lang, RAW_VIOLATION_LABELS.restricted_zone);
  }
  if (vt === 'Overstay') {
    return pickLang(lang, RAW_VIOLATION_LABELS.overstay);
  }
  return pickLang(lang, RAW_VIOLATION_LABELS.non_payment);
}
