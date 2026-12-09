import * as XLSX from 'xlsx';
import type { AnprRead, ParkingHubState } from '../types/parkingHub';

function fitColumnWidths(rows: Array<Record<string, unknown>>): Array<{ wch: number }> {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    const maxCell = rows.reduce((max, row) => {
      const val = row[key];
      const len = val === null || val === undefined ? 0 : String(val).length;
      return Math.max(max, len);
    }, key.length);
    return { wch: Math.min(44, Math.max(11, maxCell + 3)) };
  });
}

function appendFormattedSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
  rows: Array<Record<string, unknown>>
) {
  const safeRows = rows.length ? rows : [{ Status: 'No records' }];
  const sheet = XLSX.utils.json_to_sheet(safeRows);
  sheet['!cols'] = fitColumnWidths(safeRows);
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName.slice(0, 31));
}

function formatDateTag(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}_${hh}${min}`;
}

export function exportDashboardToExcel(state: ParkingHubState, filenamePrefix = 'SAAED_SmartParking_Dashboard'): string {
  const wb = XLSX.utils.book_new();

  const freeCount = state.spaces.filter((s) => s.status === 'free').length;
  const occupiedCount = state.spaces.filter((s) => s.status === 'occupied').length;
  const reviewCount = state.spaces.filter((s) => s.status === 'awaiting_review').length;
  const violationCount = state.spaces.filter((s) => s.status === 'violation').length;
  const avgBattery = state.robots.length
    ? Math.round(state.robots.reduce((acc, r) => acc + r.battery1, 0) / state.robots.length)
    : 0;

  // Sheet 1: Executive Overview KPIs
  const overviewRows = [
    { Metric: 'Report Generated At', Value: new Date().toISOString(), Unit: 'UTC' },
    { Metric: 'Hub Snapshot Updated At', Value: state.updatedAt, Unit: 'UTC' },
    { Metric: 'Active Config Profile', Value: state.activeConfigId, Unit: 'Profile ID' },
    { Metric: 'Total Parking Bays', Value: state.spaces.length, Unit: 'Bays' },
    { Metric: 'Free Bays', Value: freeCount, Unit: 'Bays' },
    { Metric: 'Compliant Occupied Bays', Value: occupiedCount, Unit: 'Bays' },
    { Metric: 'Grace / Review Bays', Value: reviewCount, Unit: 'Bays' },
    { Metric: 'Confirmed Violation Bays', Value: violationCount, Unit: 'Bays' },
    { Metric: 'Occupancy Rate', Value: Number(state.analytics.occupancyRatePct.toFixed(2)), Unit: '%' },
    { Metric: 'Occupancy Detection Accuracy', Value: Number(state.analytics.occupancyDetectionAccuracy.toFixed(2)), Unit: '%' },
    { Metric: 'Stationary Classification Accuracy', Value: Number(state.analytics.stationaryClassificationAccuracy.toFixed(2)), Unit: '%' },
    { Metric: 'Spatial Assignment Accuracy', Value: Number(state.analytics.spaceAssignmentAccuracy.toFixed(2)), Unit: '%' },
    { Metric: 'ANPR Exact Match Rate', Value: Number(state.analytics.anprExactMatchRate.toFixed(2)), Unit: '%' },
    { Metric: 'Inspection Coverage', Value: Number(state.analytics.inspectionCoveragePct.toFixed(2)), Unit: '%' },
    { Metric: 'Daily Revenue', Value: state.analytics.dailyRevenueAed, Unit: 'AED' },
    { Metric: 'RMS Fleet Count', Value: state.robots.length, Unit: 'Robots' },
    { Metric: 'RMS Average Battery', Value: avgBattery, Unit: '%' },
    { Metric: 'Active Cameras', Value: state.cameras.filter((c) => c.status === 'online').length, Unit: 'Cameras' },
  ];
  appendFormattedSheet(wb, 'Overview KPIs', overviewRows);

  // Sheet 2: Parking Zones Summary
  const zoneRows = state.zones.map((z) => {
    const zSpaces = state.spaces.filter((s) => s.zoneId === z.id);
    const zFree = zSpaces.filter((s) => s.status === 'free').length;
    const zPaid = zSpaces.filter((s) => s.status === 'occupied').length;
    const zGrace = zSpaces.filter((s) => s.status === 'awaiting_review').length;
    const zViol = zSpaces.filter((s) => s.status === 'violation').length;
    const total = Math.max(1, zSpaces.length);
    const za = state.analytics.zoneAnalytics?.find((item) => item.zoneId === z.id);
    return {
      'Zone Code': z.code,
      'Zone Name': z.name,
      Category: z.category,
      'Assigned Entity': z.entityName || za?.entityName || '-',
      'Entity Type': z.entityType || za?.entityType || '-',
      'Revenue Share %': za?.revenueSharePct ?? '-',
      'Total Bays': zSpaces.length,
      'Free Bays': zFree,
      'Paid Occupied': zPaid,
      'Grace / Review': zGrace,
      Violations: zViol,
      'Utilization %': Number((((total - zFree) / total) * 100).toFixed(1)),
      'Est. Daily Revenue (AED)': za?.estimatedDailyRevenueAed ?? '-',
      'Entity Payout (AED)': za?.entityShareAed ?? '-',
      'Peak Tariff (AED/hr)': z.tariffPeakAed,
      'Off-Peak Tariff (AED/hr)': z.tariffOffPeakAed,
      'Max Stay (hrs)': z.maxDurationHours,
      'Grace Period (min)': z.gracePeriodMinutes,
      Latitude: z.lat ?? '-',
      Longitude: z.lng ?? '-',
    };
  });
  appendFormattedSheet(wb, 'Parking Zones', zoneRows);

  // Sheet 2B: Entity Portfolio & Revenue Share Analysis
  if (state.analytics.entityAnalytics?.length) {
    const entityRows = state.analytics.entityAnalytics.map((ent) => ({
      'Entity Code': ent.code,
      'Entity Name': ent.name,
      Type: ent.type,
      'Revenue Share %': ent.revenueSharePct,
      'Assigned Zones': ent.zoneCount,
      'Total Bays': ent.totalBays,
      'Occupied Bays': ent.occupiedBays,
      'Free Bays': ent.freeBays,
      'Occupancy %': ent.occupancyPct,
      'Open Cases': ent.openCasesCount,
      'Daily Gross Revenue (AED)': ent.dailyGrossRevenueAed,
      'Entity Payout (AED)': ent.entityPayoutAed,
      'Operator Net (AED)': ent.operatorNetAed,
    }));
    appendFormattedSheet(wb, 'Entity Analysis', entityRows);
  }

  // Sheet 3: All Parking Bays Inventory
  const spaceRows = state.spaces.map((s) => ({
    'Bay Code': s.code,
    'Zone ID': s.zoneId,
    'Bay Type': s.type,
    Status: s.status,
    'License Plate': s.plate || '-',
    'Vehicle Type': s.vehicleType || '-',
    'Payment Compliance': s.paymentStatus,
    'Motion State': s.motionState,
    'Detection System': s.sourceSystem,
    'Source Unit': s.sourceId,
    'ANPR Confidence %': Number((s.confidence * 100).toFixed(1)),
    'Last Observed At': s.lastObservedAt,
  }));
  appendFormattedSheet(wb, 'Parking Bays', spaceRows);

  // Sheet 4: Violation & Inspection Cases
  const caseRows = state.cases.map((c) => ({
    'Case ID': c.id,
    'Zone ID': c.zoneId,
    'Bay Code': c.spaceId,
    'Plate Number': c.plate,
    'Raw ANPR Plate': c.rawPlate,
    'Violation Type': c.violationType,
    Stage: c.stage,
    'Fine (AED)': c.fineAed ?? 0,
    'Settlement Status': c.settlementStatus || 'unpaid',
    'Settled Amount (AED)': c.settledAmountAed ?? 0,
    'Initial Confidence %': Number((c.initialObservation.confidence * 100).toFixed(1)),
    'Initial Source': `${c.initialObservation.sourceType} (${c.initialObservation.sourceId})`,
    'Assigned Robot': c.assignedRobotId || '-',
    'Grace Remaining (sec)': c.graceRemainingSec,
    'Payment Summary': c.paymentCheckSummary,
    'Decision By': c.decisionBy || '-',
    'Decision At': c.decisionAt || '-',
    Notes: c.notes || '',
  }));
  appendFormattedSheet(wb, 'Violation Cases', caseRows);

  // Sheet 5: ANPR Vehicle Reads
  const readRows = state.anprReads.map((r) => ({
    'Read ID': r.id,
    Timestamp: r.timestamp,
    'Plate Number': r.correctedPlate || r.rawPlate,
    'Raw Plate': r.rawPlate,
    'Exact Match Verified': r.exactMatchVerified ? 'Yes' : 'Corrected',
    'Confidence %': Number((r.confidence * 100).toFixed(1)),
    'Vehicle Type': r.vehicleType,
    'Zone ID': r.zoneId,
    'Bay Code': r.spaceId || '-',
    'Source Type': r.sourceType,
    'Source ID': r.sourceId,
    'Payment Check': r.paymentCheck,
  }));
  appendFormattedSheet(wb, 'ANPR Captures', readRows);

  // Sheet 6: RMS Fleet & Cameras
  const fleetRows = [
    ...state.robots.map((r) => ({
      'Asset ID': r.id,
      System: 'RMS Patrol Robot',
      Name: r.name,
      Model: r.model,
      'Zone ID': r.zoneId,
      Status: r.status,
      'Primary Metric': `Bat ${r.battery1}% / ${r.battery2}%`,
      'Secondary Metric': `${r.gpsFix} · ${r.speedMps.toFixed(1)} m/s`,
      'Current Task': r.currentTask,
      'Last Heartbeat': r.lastHeartbeat,
    })),
    ...state.cameras.map((c) => ({
      'Asset ID': c.id,
      System: 'ANPR Camera',
      Name: c.name,
      Model: c.kind,
      'Zone ID': c.zoneId,
      Status: c.status,
      'Primary Metric': `${c.fps} FPS`,
      'Secondary Metric': `${c.bitrateKbps} kbps`,
      'Current Task': c.anprEnabled ? 'ANPR Active' : 'ANPR Paused',
      'Last Heartbeat': c.lastFrameAt,
    })),
  ];
  appendFormattedSheet(wb, 'RMS & Cameras', fleetRows);

  const fileName = `${filenamePrefix}_${formatDateTag()}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportVehicleReadsToExcel(
  reads: AnprRead[],
  filenamePrefix = 'SAAED_Vehicle_Registry'
): string {
  const wb = XLSX.utils.book_new();
  const rows = reads.map((r) => ({
    'Read ID': r.id,
    'Timestamp (UTC)': r.timestamp,
    'Plate Number': r.correctedPlate || r.rawPlate,
    'Raw Plate': r.rawPlate,
    'Verified Match': r.exactMatchVerified ? 'Exact' : 'Corrected',
    'Confidence %': Number((r.confidence * 100).toFixed(1)),
    'Vehicle Type': r.vehicleType,
    'Zone ID': r.zoneId,
    'Bay Code': r.spaceId || '-',
    'Source System': r.sourceType,
    'Source Unit': r.sourceId,
    'Payment / Permit Check': r.paymentCheck,
  }));
  appendFormattedSheet(wb, 'Vehicles Registry', rows);
  const fileName = `${filenamePrefix}_${formatDateTag()}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
