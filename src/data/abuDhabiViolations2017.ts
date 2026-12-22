import type {
  InspectionCase,
  ParkingSystemConfig,
  ViolationCategory,
  ViolationProcedurePolicy,
  ViolationRuleConfig,
} from '../types/parkingHub';

const PROC_3D_24H_AR =
  'لصق إنذار بقطر المركبة لدى تجاوز مدة الوقوف ثلاثة أيام من تاريخ المخالفة الأولى، وتقطر بعد أربع وعشرين ساعة إضافية على الإنذار الملصق بالقطر.';
const PROC_3D_24H_EN =
  'Affix towing warning sticker if parked over 3 days from first citation; tow 24 hours after warning sticker.';
const PROC_IMM_TOW_AR = 'قطر المركبة فورًا';
const PROC_IMM_TOW_EN = 'Immediate vehicle tow';
const PROC_HOLDER_REQ_AR =
  'قطر المركبة فورًا (تتم المخالفة بناءً على طلب صاحب تصريح الحجز وبعد التأكد)';
const PROC_HOLDER_REQ_EN =
  'Immediate vehicle tow (issued only upon request by reserved-permit holder after verification)';

/**
 * Reference transcription of Abu Dhabi Parking Violations Schedule (2017 PDF).
 * Current legal applicability is not independently verified and remains fully configurable
 * in the PMS System Configurator for any municipal or private parking deployment.
 * Note: Item #16's additional procedure appeared as garbled '#' symbols in the source scan.
 */
export const ABU_DHABI_VIOLATIONS_2017: ViolationRuleConfig[] = [
  {
    code: 'AD-01',
    itemNumber: 1,
    titleAr: 'عدم وجود تذكرة أو تصريح وقوف',
    titleEn: 'No parking ticket or valid permit',
    fineAed: 200,
    category: 'ticket_permit',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Non-payment',
  },
  {
    code: 'AD-02',
    itemNumber: 2,
    titleAr:
      'عدم وضع التذكرة أو التصريح بشكل بارز للمفتش أو عدم إدخال البيانات بشكل صحيح بالسداد الإلكتروني',
    titleEn:
      'Ticket/permit not visibly displayed or incorrect details entered in electronic payment',
    fineAed: 200,
    category: 'ticket_permit',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Non-payment',
  },
  {
    code: 'AD-03',
    itemNumber: 3,
    titleAr: 'استخدام تذكرة غير مخصصة لمنطقة الوقوف',
    titleEn: 'Using a ticket not valid for the parking zone',
    fineAed: 100,
    category: 'ticket_permit',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Non-payment',
  },
  {
    code: 'AD-04',
    itemNumber: 4,
    titleAr: 'استخدام تصريح غير مخصص لمنطقة الوقوف',
    titleEn: 'Using a permit not valid for the parking zone',
    fineAed: 200,
    category: 'ticket_permit',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Non-payment',
  },
  {
    code: 'AD-05',
    itemNumber: 5,
    titleAr: 'فقدان تذكرة أو تصريح الوقوف في المواقف التي تعمل بنظام الحاجز',
    titleEn: 'Lost parking ticket or permit in barrier-controlled parking',
    fineAed: 200,
    category: 'barrier_fraud',
    towPolicy: 'add_unpaid_fees',
    addsParkingFees: true,
    procedureAr: 'إضافة إلى سداد الرسوم المقررة',
    procedureEn: 'In addition to applicable parking fees',
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Non-payment',
  },
  {
    code: 'AD-06',
    itemNumber: 6,
    titleAr:
      'التهرب بطرق غير قانونية من سداد الرسوم المقررة للمركبات في المواقف أو المساهمة في ارتكاب المخالفة',
    titleEn:
      'Unlawful evasion of parking fees or assisting in committing the violation',
    fineAed: 1000,
    category: 'barrier_fraud',
    towPolicy: 'add_unpaid_fees',
    addsParkingFees: true,
    procedureAr: 'بالإضافة إلى سداد الرسوم المترتبة على وقوف المركبة',
    procedureEn: 'In addition to all accrued unpaid parking fees',
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-07',
    itemNumber: 7,
    titleAr: 'استعمال تذكرة أو تصريح محرفين',
    titleEn: 'Use of a forged or tampered parking ticket or permit',
    fineAed: 10000,
    category: 'barrier_fraud',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-08',
    itemNumber: 8,
    titleAr: 'تجاوز مدة الوقوف المسموح بها المبينة في التذكرة',
    titleEn: 'Exceeding the allowed parking duration shown on the ticket',
    fineAed: 100,
    category: 'duration_bay',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Overstay',
  },
  {
    code: 'AD-09',
    itemNumber: 9,
    titleAr: 'تجاوز الحد الأقصى لمدة الوقوف المقررة',
    titleEn: 'Exceeding the maximum permitted parking duration',
    fineAed: 100,
    category: 'duration_bay',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Overstay',
  },
  {
    code: 'AD-10',
    itemNumber: 10,
    titleAr: 'إشغال موقفين أو أكثر',
    titleEn: 'Occupying two or more parking bays',
    fineAed: 200,
    category: 'duration_bay',
    towPolicy: 'after_3d_plus_24h_notice',
    noticeAfterDays: 3,
    towAfterNoticeHours: 24,
    procedureAr: PROC_3D_24H_AR,
    procedureEn: PROC_3D_24H_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Double parking',
  },
  {
    code: 'AD-11',
    itemNumber: 11,
    titleAr:
      'إيقاف المركبة في السكك والممرات والأرصفة المؤدية للمواقف وعرقلة انسيابية الدخول إلى المواقف والخروج منها',
    titleEn:
      'Parking in access lanes/aisles blocking entry or exit to parking bays',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Double parking',
  },
  {
    code: 'AD-12',
    itemNumber: 12,
    titleAr: 'الوقوف خلف أو أمام أو بجانب المركبات وإعاقة حركتها',
    titleEn:
      'Parking behind, in front of, or beside vehicles obstructing their movement',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Double parking',
  },
  {
    code: 'AD-13',
    itemNumber: 13,
    titleAr: 'الوقوف على ممر المشاة',
    titleEn: 'Parking on a pedestrian crossing',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-14',
    itemNumber: 14,
    titleAr: 'الوقوف على الرصيف',
    titleEn: 'Parking on the sidewalk/pavement',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-15',
    itemNumber: 15,
    titleAr: 'الوقوف على الخطوط ومربعات المنع',
    titleEn: 'Parking on hatched lines or no-stopping boxes',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-16',
    itemNumber: 16,
    titleAr: 'الصعود على الرصيف للوقوف في الساحات أو المساحات الرملية',
    titleEn: 'Driving over curb to park in plazas or sandy open areas',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'unspecified',
    procedureAr: 'غير ظاهر في الصورة المرفقة (ظهر على شكل رموز #) — قابل للضبط من الإعدادات',
    procedureEn: 'Not legible in source image (# symbols) — configurable by operator',
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
    sourceNote: 'Original 2017 source image showed # symbols for additional procedure.',
  },
  {
    code: 'AD-17',
    itemNumber: 17,
    titleAr: 'الوقوف بموقف ذوي الاحتياجات الخاصة',
    titleEn: 'Parking in a People of Determination (POD) bay without permit',
    fineAed: 1000,
    category: 'safety_priority',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'POD misuse',
  },
  {
    code: 'AD-18',
    itemNumber: 18,
    titleAr: 'الوقوف أمام فوهة الحريق (الدفاع المدني)',
    titleEn: 'Parking in front of a fire hydrant (Civil Defense)',
    fineAed: 1000,
    category: 'safety_priority',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-19',
    itemNumber: 19,
    titleAr: 'الوقوف في المواقف المخصصة لسيارات الإسعاف',
    titleEn: 'Parking in designated ambulance bays',
    fineAed: 1000,
    category: 'safety_priority',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-20',
    itemNumber: 20,
    titleAr: 'إيقاف المركبة في مواقف الحافلات وسيارات الأجرة العامة',
    titleEn: 'Parking in bus or public taxi stands',
    fineAed: 500,
    category: 'safety_priority',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-21',
    itemNumber: 21,
    titleAr: 'إيقاف المركبة في المواقف المخصصة للمصارف',
    titleEn: 'Parking in reserved bank bays',
    fineAed: 500,
    category: 'reserved_holder',
    towPolicy: 'immediate',
    requiresHolderRequest: true,
    procedureAr: PROC_HOLDER_REQ_AR,
    procedureEn: PROC_HOLDER_REQ_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-22',
    itemNumber: 22,
    titleAr:
      'إيقاف المركبة في المواقف المخصصة للدوائر الحكومية والسياسية والقنصلية والمنظمات',
    titleEn:
      'Parking in reserved government, diplomatic, consular, or organization bays',
    fineAed: 500,
    category: 'reserved_holder',
    towPolicy: 'immediate',
    requiresHolderRequest: true,
    procedureAr: PROC_HOLDER_REQ_AR,
    procedureEn: PROC_HOLDER_REQ_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-23',
    itemNumber: 23,
    titleAr: 'الوقوف بأماكن حاويات النفايات',
    titleEn: 'Parking in waste container bays',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-24',
    itemNumber: 24,
    titleAr: 'إيقاف المركبة في مواقف التحميل والتنزيل',
    titleEn: 'Parking in loading and unloading zones',
    fineAed: 500,
    category: 'obstruction',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-25',
    itemNumber: 25,
    titleAr: 'الوقوف في أماكن ممنوع الوقوف فيها بموجب علامات أو لوحات أو ألوان دالة على ذلك',
    titleEn: 'Parking in no-parking zones marked by signs, boards, or curb colors',
    fineAed: 500,
    category: 'safety_priority',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-26',
    itemNumber: 26,
    titleAr: 'إيقاف المركبة في المواقف المخصصة للفنادق',
    titleEn: 'Parking in reserved hotel bays',
    fineAed: 500,
    category: 'reserved_holder',
    towPolicy: 'immediate',
    requiresHolderRequest: true,
    procedureAr: PROC_HOLDER_REQ_AR,
    procedureEn: PROC_HOLDER_REQ_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-27',
    itemNumber: 27,
    titleAr: 'إيقاف المركبة في المواقف والأماكن المخصصة لمواقع الإنشاءات',
    titleEn: 'Parking in reserved construction site areas',
    fineAed: 500,
    category: 'reserved_holder',
    towPolicy: 'immediate',
    requiresHolderRequest: true,
    procedureAr: PROC_HOLDER_REQ_AR,
    procedureEn: PROC_HOLDER_REQ_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-28',
    itemNumber: 28,
    titleAr: 'إيقاف المركبة في المواقف المخصصة لدور العبادة أو أئمة ومؤذني المساجد',
    titleEn:
      'Parking in reserved places of worship or Imam/Muezzin bays',
    fineAed: 500,
    category: 'reserved_holder',
    towPolicy: 'immediate',
    requiresHolderRequest: true,
    procedureAr: PROC_HOLDER_REQ_AR,
    procedureEn: PROC_HOLDER_REQ_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-29',
    itemNumber: 29,
    titleAr: 'إيقاف المركبة في المواقف والأماكن المخصصة للسكان',
    titleEn: 'Parking in designated resident-only parking bays',
    fineAed: 200,
    category: 'reserved_holder',
    towPolicy: 'after_hours',
    towDelayHours: 4,
    procedureAr: 'قطر المركبة بعد مرور (4) ساعات من تحرير المخالفة',
    procedureEn: 'Vehicle towed 4 hours after citation issuance',
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-30',
    itemNumber: 30,
    titleAr: 'إيقاف المركبة دون لوحات مرورية في مناطق التنظيم',
    titleEn: 'Parking a vehicle without license plates in regulated zones',
    fineAed: 1000,
    category: 'abandoned_plates',
    towPolicy: 'immediate',
    procedureAr: PROC_IMM_TOW_AR,
    procedureEn: PROC_IMM_TOW_EN,
    zeroGrace: true,
    enabled: true,
    linkedViolationType: 'Restricted zone',
  },
  {
    code: 'AD-65',
    itemNumber: 65,
    titleAr:
      'ترك المركبة مهملة في المواقف العامة غير الخاضعة للرسوم أو في الساحات داخل مناطق التنظيم',
    titleEn:
      'Leaving an abandoned vehicle in free public parking or open plazas within regulated zones',
    fineAed: 200,
    category: 'abandoned_plates',
    towPolicy: 'abandoned_7d_plus_15d_notice',
    noticeAfterDays: 7,
    towAfterNoticeDays: 15,
    procedureAr:
      'لصق إنذار بقطر المركبة المهملة لدى ثبوت وقوفها لمدة تتجاوز أسبوع (وتحتسب المدة من تاريخ أول كشف عليها)، ومن ثم يجري قطرها بعد (15) يوم من لصق الإنذار بالقطر',
    procedureEn:
      'Affix towing warning after vehicle remains abandoned > 7 days from first inspection; tow 15 days after sticker warning',
    zeroGrace: false,
    enabled: true,
    linkedViolationType: 'Overstay',
  },
];

export const VIOLATION_CATEGORIES: Array<{
  id: ViolationCategory | 'ALL';
  en: string;
  ar: string;
}> = [
  { id: 'ALL', en: 'All Rules', ar: 'جميع البنود' },
  { id: 'ticket_permit', en: 'Tickets & Permits', ar: 'التذاكر والتصاريح' },
  { id: 'duration_bay', en: 'Duration & Bays', ar: 'المدة والمواقف' },
  { id: 'obstruction', en: 'Obstruction', ar: 'العرقلة والأرصفة' },
  { id: 'safety_priority', en: 'Safety & POD', ar: 'السلامة والهمم' },
  { id: 'reserved_holder', en: 'Reserved / Resident', ar: 'المخصصة والسكان' },
  { id: 'barrier_fraud', en: 'Barrier & Fraud', ar: 'الحواجز والتزوير' },
  { id: 'abandoned_plates', en: 'Abandoned & Plates', ar: 'المهملة واللوحات' },
];

export const TOW_POLICY_LABELS: Record<
  ViolationProcedurePolicy,
  { en: string; ar: string; badgeClass: string }
> = {
  immediate: {
    en: 'Immediate Tow',
    ar: 'قطر فوري',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  after_hours: {
    en: 'Tow After Delay',
    ar: 'قطر بعد مهلة (ساعات)',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  },
  after_3d_plus_24h_notice: {
    en: 'Warn 3d → Tow +24h',
    ar: 'إنذار 3 أيام ← قطر 24س',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  abandoned_7d_plus_15d_notice: {
    en: 'Warn 7d → Tow +15d',
    ar: 'إنذار أسبوع ← قطر 15ي',
    badgeClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30',
  },
  add_unpaid_fees: {
    en: '+ Unpaid Fees',
    ar: '+ الرسوم المقررة',
    badgeClass: 'bg-purple-500/15 text-purple-800 dark:text-purple-300 border-purple-500/30',
  },
  unspecified: {
    en: 'Configurable / Unclear',
    ar: 'غير ظاهر (#) / قابل للضبط',
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
};

export function cloneViolationCatalog(
  source: ViolationRuleConfig[] = ABU_DHABI_VIOLATIONS_2017
): ViolationRuleConfig[] {
  return source.map((r) => ({ ...r }));
}

export function getShortProcedureBadge(
  ruleOrPolicy: {
    towPolicy?: ViolationProcedurePolicy | null;
    towDelayHours?: number | null;
    noticeAfterDays?: number | null;
    towAfterNoticeHours?: number | null;
    towAfterNoticeDays?: number | null;
    addsParkingFees?: boolean;
    requiresHolderRequest?: boolean;
  },
  isAr: boolean
): string {
  const parts: string[] = [];
  const policy = ruleOrPolicy.towPolicy;
  if (policy === 'immediate') {
    parts.push(isAr ? 'قطر فوري' : 'Immediate Tow');
  } else if (policy === 'after_hours') {
    const h = ruleOrPolicy.towDelayHours ?? 4;
    parts.push(isAr ? `قطر بعد ${h} ساعات` : `Tow after ${h}h`);
  } else if (policy === 'after_3d_plus_24h_notice') {
    const d = ruleOrPolicy.noticeAfterDays ?? 3;
    const h = ruleOrPolicy.towAfterNoticeHours ?? 24;
    parts.push(isAr ? `إنذار ${d}ي ← قطر ${h}س` : `Warn ${d}d → Tow +${h}h`);
  } else if (policy === 'abandoned_7d_plus_15d_notice') {
    const d = ruleOrPolicy.noticeAfterDays ?? 7;
    const td = ruleOrPolicy.towAfterNoticeDays ?? 15;
    parts.push(isAr ? `إنذار ${d}ي ← قطر ${td}ي` : `Warn ${d}d → Tow +${td}d`);
  } else if (policy === 'add_unpaid_fees' || ruleOrPolicy.addsParkingFees) {
    parts.push(isAr ? '+ الرسوم المقررة' : '+ Unpaid Fees');
  } else if (policy === 'unspecified') {
    parts.push(isAr ? 'إجراء غير محدد (#)' : 'Source Unclear (#)');
  }
  if (ruleOrPolicy.requiresHolderRequest) {
    parts.push(isAr ? 'بطلب صاحب التصريح' : 'Holder Req.');
  }
  return parts.join(' · ');
}

export function defaultCodeForViolationType(
  violationType: InspectionCase['violationType']
): string {
  switch (violationType) {
    case 'Non-payment':
      return 'AD-01';
    case 'Overstay':
      return 'AD-08';
    case 'POD misuse':
      return 'AD-17';
    case 'Double parking':
      return 'AD-12';
    case 'Restricted zone':
      return 'AD-25';
    case 'EV non-charging':
      return 'AD-25';
    default:
      return 'AD-01';
  }
}

export function syncSummaryFinesFromCatalog(
  catalog: ViolationRuleConfig[],
  current: ParkingSystemConfig['fines']
): ParkingSystemConfig['fines'] {
  const byCode = (code: string) => catalog.find((r) => r.code === code && r.enabled);
  const np = byCode('AD-01');
  const ov = byCode('AD-08');
  const pod = byCode('AD-17');
  const rz = byCode('AD-25') || byCode('AD-12') || byCode('AD-14');
  return {
    ...current,
    nonPaymentAed: np ? np.fineAed : current.nonPaymentAed,
    overstayAed: ov ? ov.fineAed : current.overstayAed,
    podMisuseAed: pod ? pod.fineAed : current.podMisuseAed,
    restrictedZoneAed: rz ? rz.fineAed : current.restrictedZoneAed,
  };
}
