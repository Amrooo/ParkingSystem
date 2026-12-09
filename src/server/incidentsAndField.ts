import type {
  FieldInspectorUnit,
  IncidentOutcome,
  IncidentStage,
  OpsIncident,
} from '../types/parkingHub';

const INSPECTOR_NAMES: Array<{ en: string; ar: string; areaId: string; lat: number; lng: number }> = [
  { en: 'Khalid Al Mansoori', ar: 'خالد المنصوري', areaId: 'PA-04', lat: 24.4926, lng: 54.3714 },
  { en: 'Salem Al Dhaheri', ar: 'سالم الظاهري', areaId: 'PA-04', lat: 24.4941, lng: 54.3698 },
  { en: 'Rashid Al Suwaidi', ar: 'راشد السويدي', areaId: 'PA-04', lat: 24.4912, lng: 54.3731 },
  { en: 'Hamdan Al Mazrouei', ar: 'حمدان المزروعي', areaId: 'PA-01', lat: 24.4878, lng: 54.3665 },
  { en: 'Mohammed Al Nuaimi', ar: 'محمد النعيمي', areaId: 'PA-01', lat: 24.4864, lng: 54.3642 },
  { en: 'Omar Al Kaabi', ar: 'عمر الكعبي', areaId: 'PA-02', lat: 24.4962, lng: 54.3779 },
  { en: 'Tariq Al Ameri', ar: 'طارق العامري', areaId: 'PA-02', lat: 24.4981, lng: 54.3802 },
  { en: 'Saeed Al Ketbi', ar: 'سعيد الكتبي', areaId: 'PA-03', lat: 24.4789, lng: 54.3568 },
  { en: 'Nasser Al Hosani', ar: 'ناصر الحوسني', areaId: 'PA-03', lat: 24.4765, lng: 54.3541 },
  { en: 'Faisal Al Shamsi', ar: 'فيصل الشامسي', areaId: 'PA-05', lat: 24.4694, lng: 54.3489 },
  { en: 'Sultan Al Muhairi', ar: 'سلطان المهيري', areaId: 'PA-04', lat: 24.4932, lng: 54.3722 },
  { en: 'Abdulla Al Rumaithi', ar: 'عبدالله الرميثي', areaId: 'PA-04', lat: 24.4905, lng: 54.3706 },
  { en: 'Majed Al Qubaisi', ar: 'ماجد القبيسي', areaId: 'PA-01', lat: 24.4889, lng: 54.3679 },
  { en: 'Yousef Al Zaabi', ar: 'يوسف الزعابي', areaId: 'PA-02', lat: 24.4955, lng: 54.3764 },
  { en: 'Mansoor Al Hashemi', ar: 'منصور الهاشمي', areaId: 'PA-03', lat: 24.4801, lng: 54.3585 },
  { en: 'Humaid Al Marri', ar: 'حميد المري', areaId: 'PA-05', lat: 24.4712, lng: 54.3502 },
  { en: 'Adel Al Bloushi', ar: 'عادل البلوشي', areaId: 'PA-04', lat: 24.4948, lng: 54.3741 },
  { en: 'Zayed Al Ahbabi', ar: 'زايد الأحبابي', areaId: 'PA-01', lat: 24.4852, lng: 54.3627 },
  { en: 'Ali Al Hashimi', ar: 'علي الهاشمي', areaId: 'PA-02', lat: 24.4974, lng: 54.3791 },
  { en: 'Badr Al Shehhi', ar: 'بدر الشحي', areaId: 'PA-03', lat: 24.4773, lng: 54.3552 },
  { en: 'Hassan Al Hammadi', ar: 'حسن الحمادي', areaId: 'PA-04', lat: 24.4919, lng: 54.3688 },
  { en: 'Saif Al Derei', ar: 'سيف الدرعي', areaId: 'PA-05', lat: 24.4681, lng: 54.3474 },
  { en: 'Waleed Al Naqbi', ar: 'وليد النقبي', areaId: 'PA-01', lat: 24.4895, lng: 54.3653 },
  { en: 'Mubarak Al Ghafli', ar: 'مبارك الغفلي', areaId: 'PA-02', lat: 24.4939, lng: 54.3752 },
  { en: 'Ibrahim Al Tunaiji', ar: 'إبراهيم الطنيجي', areaId: 'PA-03', lat: 24.4814, lng: 54.3596 },
  { en: 'Obaid Al Khoori', ar: 'عبيد الخوري', areaId: 'PA-04', lat: 24.4951, lng: 54.3711 },
  { en: 'Jassim Al Marzouqi', ar: 'جاسم المرزوقي', areaId: 'PA-05', lat: 24.4728, lng: 54.3519 },
  { en: 'Ahmed Al Yammahi', ar: 'أحمد اليماحي', areaId: 'PA-01', lat: 24.4847, lng: 54.3612 },
  { en: 'Rashed Al Kindi', ar: 'راشد الكندي', areaId: 'PA-02', lat: 24.4968, lng: 54.3814 },
  { en: 'Fahad Al Otaiba', ar: 'فهد العتيبة', areaId: 'PA-04', lat: 24.4923, lng: 54.3736 },
];

export function createSeedFieldInspectors(): FieldInspectorUnit[] {
  const now = new Date().toISOString();
  return INSPECTOR_NAMES.map((item, idx) => {
    const n = idx + 1;
    const status: FieldInspectorUnit['status'] =
      n <= 18 ? 'available' : n <= 24 ? 'break' : 'off_duty';
    return {
      id: `INS-${String(n).padStart(2, '0')}`,
      email: `inspector${n}@saaed.ae`,
      name: item.en,
      nameAr: item.ar,
      status,
      lat: item.lat,
      lng: item.lng,
      areaId: item.areaId,
      lastGpsAt: now,
      completedToday: (n * 3) % 7,
    };
  });
}

export function createSeedOpsIncidents(): OpsIncident[] {
  const now = Date.now();
  return [
    {
      id: 'INC-2026-001',
      title: 'POD Bay Occupied Without Verified Permit',
      titleAr: 'إشغال موقف أصحاب الهمم بدون تصريح ساري',
      type: 'pod_misuse',
      severity: 'high',
      status: 'open',
      stage: 'open',
      areaId: 'PA-04',
      zoneId: 'PZ_K11',
      zoneName: 'Hamdan Pilot Sector K11',
      spaceId: 'AD-HAM02',
      plate: 'AD 12 44891',
      lat: 24.4928,
      lng: 54.3716,
      description: 'Robot capture flagged unmarked vehicle occupying POD bay AD-HAM02. Field visual confirmation requested.',
      descriptionAr: 'رصد الروبوت مركبة بدون تصريح في موقف أصحاب الهمم AD-HAM02. مطلوب تحقق ميداني.',
      createdAt: new Date(now - 18 * 60_000).toISOString(),
    },
    {
      id: 'INC-2026-002',
      title: 'Multi-Slot Obstruction Blocking Two Bays',
      titleAr: 'وقوف مزدوج يعيق موقفين متجاورين',
      type: 'obstruction',
      severity: 'medium',
      status: 'open',
      stage: 'open',
      areaId: 'PA-04',
      zoneId: 'PZ_K11',
      zoneName: 'Hamdan Pilot Sector K11',
      spaceId: 'AD-HAM04',
      plate: 'DXB K 78219',
      lat: 24.4934,
      lng: 54.3724,
      description: 'Vehicle parked across dividing line between AD-HAM04 and AD-HAM05 during peak tariff window.',
      descriptionAr: 'مركبة متوقفة على الخط الفاصل بين الموقفين AD-HAM04 و AD-HAM05 خلال ساعات الذروة.',
      createdAt: new Date(now - 34 * 60_000).toISOString(),
    },
    {
      id: 'INC-2026-003',
      title: 'Unpaid Cluster Follow-Up in Zone K11',
      titleAr: 'متابعة تجمع مركبات غير مدفوعة في المنطقة K11',
      type: 'unpaid_cluster',
      severity: 'medium',
      status: 'open',
      stage: 'open',
      areaId: 'PA-04',
      zoneId: 'PZ_K11',
      zoneName: 'Hamdan Pilot Sector K11',
      spaceId: 'AD-HAM01',
      plate: 'SHJ 3 61042',
      lat: 24.4921,
      lng: 54.3709,
      description: 'Three consecutive unpaid captures detected past 10-minute grace period along Hamdan Pilot corridor.',
      descriptionAr: 'رصد ثلاث مركبات غير مدفوعة بعد انتهاء فترة السماح 10 دقائق في ممر حمدان التجريبي.',
      createdAt: new Date(now - 52 * 60_000).toISOString(),
    },
    {
      id: 'INC-2026-004',
      title: 'ANPR Camera Lens Glare / Maintenance Check',
      titleAr: 'فحص صيانة وعدسة كاميرا قراءة اللوحات',
      type: 'camera_fault',
      severity: 'low',
      status: 'open',
      stage: 'open',
      areaId: 'PA-01',
      zoneId: 'Z1',
      zoneName: 'Corniche East Sector',
      spaceId: 'AD-HAM03',
      lat: 24.4879,
      lng: 54.3662,
      description: 'Intermittent low-confidence emirate reads on fixed pole camera; field alignment inspection queued.',
      descriptionAr: 'انخفاض متقطع في ثقة قراءة الإمارة على الكاميرا الثابتة؛ مطلوب فحص ميداني.',
      createdAt: new Date(now - 75 * 60_000).toISOString(),
    },
  ];
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestAvailableInspector(
  inspectors: FieldInspectorUnit[],
  lat: number,
  lng: number,
  preferredInspectorId?: string
): { inspector: FieldInspectorUnit; distanceMeters: number } | null {
  if (preferredInspectorId) {
    const exact = inspectors.find(
      (i) => i.id === preferredInspectorId || i.email === preferredInspectorId
    );
    if (exact) {
      return {
        inspector: exact,
        distanceMeters: Math.round(haversineMeters(lat, lng, exact.lat, exact.lng)),
      };
    }
  }
  const available = inspectors.filter((i) => i.status === 'available');
  const pool = available.length > 0 ? available : inspectors.filter((i) => i.status !== 'off_duty');
  if (pool.length === 0) return null;

  let best = pool[0];
  let bestDist = haversineMeters(lat, lng, best.lat, best.lng);
  for (let i = 1; i < pool.length; i += 1) {
    const d = haversineMeters(lat, lng, pool[i].lat, pool[i].lng);
    if (d < bestDist) {
      best = pool[i];
      bestDist = d;
    }
  }
  return { inspector: best, distanceMeters: Math.round(bestDist) };
}

export function advanceIncidentStage(
  incident: OpsIncident,
  nextStage: Extract<IncidentStage, 'accepted' | 'en_route' | 'arrived'>
): OpsIncident {
  const now = new Date().toISOString();
  incident.stage = nextStage;
  incident.status = 'in_progress';
  if (nextStage === 'accepted') incident.acceptedAt = now;
  if (nextStage === 'en_route') incident.enRouteAt = now;
  if (nextStage === 'arrived') incident.arrivedAt = now;
  return incident;
}

export function closeIncidentWithOutcome(
  incident: OpsIncident,
  outcome: IncidentOutcome,
  note: string,
  photoUrl?: string,
  linkedViolationId?: string
): OpsIncident {
  incident.stage = 'closed';
  incident.status = 'closed';
  incident.outcome = outcome;
  incident.closeNote = note;
  if (photoUrl) incident.closePhotoUrl = photoUrl;
  if (linkedViolationId) incident.linkedViolationId = linkedViolationId;
  incident.closedAt = new Date().toISOString();
  return incident;
}
