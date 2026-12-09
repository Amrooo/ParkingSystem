import type {
  CityIntelligenceSummary,
  InspectionCase,
  ParkingSpace,
  ParkingZone,
} from '../types/parkingHub';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

// Realistic UAE urban parking demand curve (hours 0..23)
const BASE_HOUR_CURVE = [
  16, 12, 10, 9, 10, 14, 24, 42, 66, 82, 91, 94, 88, 79, 76, 81, 86, 92, 95, 87, 74, 56, 38, 24,
];

const DAY_MULTIPLIER = [0.76, 1.02, 1.04, 1.05, 1.08, 0.88, 0.92]; // Sun..Sat

export function computeCityIntelligence(params: {
  zones: ParkingZone[];
  spaces: ParkingSpace[];
  cases: InspectionCase[];
}): CityIntelligenceSummary {
  const { zones, spaces, cases } = params;
  const totalBays = Math.max(1, spaces.length);
  const occupiedBays = spaces.filter((s) => s.status !== 'free').length;
  const liveOccupancyPct = Math.round((occupiedBays / totalBays) * 1000) / 10;

  // Scale heatmap gently around live occupancy while keeping realistic weekday/hour dynamics
  const liveScale = Math.max(0.65, Math.min(1.25, liveOccupancyPct / 68));

  const heatmap = DAYS.map((day, dIdx) => ({
    day,
    hours: BASE_HOUR_CURVE.map((base, hIdx) => {
      const jitter = ((dIdx * 7 + hIdx * 13) % 7) - 3;
      const pct = Math.max(5, Math.min(99, Math.round(base * DAY_MULTIPLIER[dIdx] * liveScale + jitter)));
      return { hour: hIdx, occupancyPct: pct };
    }),
  }));

  // 24-hour blended forecast starting from current UAE hour
  const uaeNowHour = (new Date().getUTCHours() + 4) % 24;
  const uaeDayIdx = new Date(Date.now() + 4 * 3600_000).getUTCDay();
  const forecast24h = Array.from({ length: 24 }, (_, offset) => {
    const hour = (uaeNowHour + offset) % 24;
    const dayIdx = (uaeDayIdx + Math.floor((uaeNowHour + offset) / 24)) % 7;
    const historicalPct = Math.round(BASE_HOUR_CURVE[hour] * DAY_MULTIPLIER[dayIdx]);
    // Weight live occupancy heavily for near-term hours, blending into historical curve
    const liveWeight = Math.max(0, 1 - offset / 6);
    const predictedPct = Math.max(
      6,
      Math.min(99, Math.round(liveOccupancyPct * liveWeight + historicalPct * (1 - liveWeight)))
    );
    return {
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      predictedOccupancyPct: predictedPct,
      historicalAvgPct: historicalPct,
    };
  });

  // Revenue Leakage & Dynamic Pricing per Zone
  const zoneLeakage: CityIntelligenceSummary['revenueLeakageByZone'] = [];
  const pricingRecommendations: CityIntelligenceSummary['pricingRecommendations'] = [];
  const enforcementHotspots: CityIntelligenceSummary['enforcementHotspots'] = [];

  for (const z of zones) {
    const zSpaces = spaces.filter((s) => s.zoneId === z.id);
    const zTotal = Math.max(1, zSpaces.length);
    const zOcc = zSpaces.filter((s) => s.status !== 'free').length;
    const zUnpaid = zSpaces.filter(
      (s) => s.status === 'violation' || s.status === 'awaiting_review' || s.paymentStatus === 'unpaid'
    ).length;
    const zOccPct = Math.round((zOcc / zTotal) * 1000) / 10;

    const zCases = cases.filter((c) => c.zoneId === z.id);
    const confirmedCases = zCases.filter((c) => c.stage === 'confirmed').length;
    const pendingCases = zCases.filter((c) => c.stage === 'awaiting_review' || c.stage === 'returned').length;

    // Estimated uncollected parking tariff + unrecovered violation revenue per day (AED)
    const unpaidRatio = zOcc > 0 ? zUnpaid / zOcc : 0;
    const dailyLeakageAed = Math.round(
      zUnpaid * z.tariffPeakAed * 4.5 + pendingCases * 35
    );

    zoneLeakage.push({
      zoneId: z.id,
      zoneCode: z.code,
      zoneName: z.name,
      occupancyPct: zOccPct,
      unpaidBays: zUnpaid,
      unpaidPct: Math.round(unpaidRatio * 1000) / 10,
      estimatedDailyLeakageAed: dailyLeakageAed,
    });

    if (zOccPct >= 88) {
      const suggested = Math.round((z.tariffPeakAed + 1) * 10) / 10;
      pricingRecommendations.push({
        zoneId: z.id,
        zoneCode: z.code,
        zoneName: z.name,
        occupancyPct: zOccPct,
        currentPeakAed: z.tariffPeakAed,
        suggestedPeakAed: suggested,
        direction: 'increase',
        deltaLabel: '+1 AED/h',
      });
    } else if (zOccPct <= 40 && z.tariffPeakAed > 2) {
      const suggested = Math.max(2, Math.round(z.tariffPeakAed * 0.75 * 10) / 10);
      pricingRecommendations.push({
        zoneId: z.id,
        zoneCode: z.code,
        zoneName: z.name,
        occupancyPct: zOccPct,
        currentPeakAed: z.tariffPeakAed,
        suggestedPeakAed: suggested,
        direction: 'decrease',
        deltaLabel: '-25%',
      });
    }

    enforcementHotspots.push({
      zoneId: z.id,
      zoneCode: z.code,
      zoneName: z.name,
      totalCases: zCases.length,
      confirmedCases,
      pendingCases,
      violationRatePct: zOcc > 0 ? Math.round((zUnpaid / zOcc) * 1000) / 10 : 0,
    });
  }

  zoneLeakage.sort((a, b) => b.estimatedDailyLeakageAed - a.estimatedDailyLeakageAed);
  enforcementHotspots.sort((a, b) => b.totalCases - a.totalCases || b.violationRatePct - a.violationRatePct);

  const totalDailyLeakageAed = zoneLeakage.reduce((acc, z) => acc + z.estimatedDailyLeakageAed, 0);

  return {
    generatedAt: new Date().toISOString(),
    totalDailyLeakageAed,
    monthlyProjectedLeakageAed: totalDailyLeakageAed * 30,
    heatmap,
    forecast24h,
    revenueLeakageByZone: zoneLeakage.slice(0, 8),
    pricingRecommendations,
    enforcementHotspots: enforcementHotspots.slice(0, 6),
  };
}
