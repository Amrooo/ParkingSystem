import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Navigation,
  Phone,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import type { ParkingHubState } from '../types/parkingHub';
import { authFetch } from '../utils/authClient';
import { pickLang, type Language } from '../i18n/translations';
import {
  Icon3DAerialDrone,
  Icon3DAssetsGear,
  Icon3DInspectorFace,
  Icon3DPatrolCar,
  Icon3DRobotUnit,
  Icon3DTowingTruck,
} from './Rich3DIcons';
import { RobotsRmsView } from './RobotsRmsView';
import { OperationsSuiteView } from './OperationsSuiteView';
import { UaeLicensePlate } from './UaePlateAndDossier';
import { AdminTaskAssignModal } from './AdminTaskAssignModal';
import { mobilePatrolVehicle } from '../assets/media';

interface AssetItem {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  assetType: string;
  zoneId: string;
  bayCode?: string;
  locationNote?: string;
  photoUrl?: string;
  condition:
    | 'operational'
    | 'damaged'
    | 'broken'
    | 'offline'
    | 'issue_reported'
    | 'under_maintenance'
    | 'pending_verification';
}

interface AssetReportItem {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  zoneId: string;
  bayCode?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  issueTitle: string;
  issueDescription: string;
  reportedBy: string;
  reportedAt: string;
  beforePhotos: string[];
  stage: 'reported' | 'assigned_to_entity' | 'pending_verification' | 'verified_closed';
  assignedEntity?: string | null;
  assignedEntityAr?: string | null;
  entityNote?: string | null;
  fixSummary?: string | null;
  verifiedBy?: string | null;
  verificationNote?: string | null;
  verificationPhotos: string[];
}

type DriverDutyStatus = 'active' | 'on_break' | 'standby' | 'off_work';

interface PatrolShiftDriver {
  id: string;
  name: string;
  nameAr: string;
  badgeNo: string;
  shiftLabel: string;
  shiftStartHour: number;
  shiftEndHour: number;
  status: DriverDutyStatus;
}

interface PatrolCarUnit {
  id: string;
  plate: string;
  vehicleType: string;
  vehicleTypeAr: string;
  model: string;
  cameraRig: string;
  zoneId: string;
  status: 'patrolling' | 'standby' | 'en_route';
  fuelPct: number;
  anprHealthPct: number;
  scansToday: number;
  currentTask: string;
  activeShiftIdx: number;
  shifts: PatrolShiftDriver[];
}

interface DroneUnit {
  id: string;
  model: string;
  zoneId: string;
  status: 'airborne' | 'standby' | 'charging';
  batteryPct: number;
  linkQualityPct: number;
  altitudeM: number;
  currentTask: string;
}

interface TowingFleetUnit {
  id: string;
  name: string;
  nameAr: string;
  type: 'flatbed' | 'ev_flatbed' | 'roadside_van';
  plate: string;
  driverName: string;
  driverNameAr: string;
  phone: string;
  baseZone: string;
  status: 'available' | 'dispatched';
  activeRequestId?: string | null;
}

export type AssetsSubTab = 'robots' | 'patrols' | 'towing' | 'drones' | 'inspectors' | 'registry' | 'reports' | 'handovers';

export function AssetsManagementDashboardView({
  state,
  lang,
  initialSubTab = 'robots',
  onDispatchRobot,
  onToast,
}: {
  state: ParkingHubState;
  lang: Language;
  initialSubTab?: AssetsSubTab;
  onDispatchRobot: (payload: {
    robotId: string;
    taskType: 'patrol' | 'reinspect' | 'return_dock';
    targetZoneId: string;
    targetSpaceId?: string;
  }) => Promise<void>;
  onToast?: (tone: 'ok' | 'err', msg: string) => void;
}) {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<AssetsSubTab>(initialSubTab);
  const [selectedInspectorProfile, setSelectedInspectorProfile] = useState<any | null>(null);
  const [hrProfileTab, setHrProfileTab] = useState<'personal' | 'employment' | 'missions'>('personal');
  const [localAddedInspectors, setLocalAddedInspectors] = useState<any[]>([]);
  const [showAddInspectorModal, setShowAddInspectorModal] = useState(false);
  const [newInsName, setNewInsName] = useState('');
  const [newInsNameAr, setNewInsNameAr] = useState('');
  const [newInsEmail, setNewInsEmail] = useState('');
  const [newInsPhone, setNewInsPhone] = useState('');
  const [newInsZone, setNewInsZone] = useState(state.zones[0]?.id || 'PZ_A1');
  const [newInsStatus, setNewInsStatus] = useState<'available' | 'busy' | 'break' | 'off_duty'>('available');
  const [newInsPhoto, setNewInsPhoto] = useState<string>('');
  const [newInsDob, setNewInsDob] = useState('1994-05-15');
  const [newInsJoinDate, setNewInsJoinDate] = useState(new Date().toISOString().slice(0, 10));
  const [newInsNationality, setNewInsNationality] = useState('United Arab Emirates');
  const [newInsJobTitle, setNewInsJobTitle] = useState('Senior Parking Inspector');
  const [newInsDepartment, setNewInsDepartment] = useState('Field Enforcement Operations');
  const [newInsEmiratesId, setNewInsEmiratesId] = useState('');
  const [newInsContractType, setNewInsContractType] = useState<'Full-Time' | 'Contract'>('Full-Time');
  const [newInsAnnualLeaveTotal, setNewInsAnnualLeaveTotal] = useState('30');
  const [newInsAnnualLeaveUsed, setNewInsAnnualLeaveUsed] = useState('0');
  const [newInsEmergencyName, setNewInsEmergencyName] = useState('');
  const [newInsEmergencyPhone, setNewInsEmergencyPhone] = useState('');
  const [newInsCity, setNewInsCity] = useState('Abu Dhabi');

  // Deterministic HR profile enrichment so every inspector shows a complete, distinct HR record
  const buildInspectorHr = (ins: any) => {
    const seedStr = String(ins.id || ins.name || 'INS');
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
    const natPool = [
      { en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة' },
      { en: 'Egypt', ar: 'مصر' },
      { en: 'Jordan', ar: 'الأردن' },
      { en: 'India', ar: 'الهند' },
      { en: 'Pakistan', ar: 'باكستان' },
      { en: 'Philippines', ar: 'الفلبين' },
      { en: 'Morocco', ar: 'المغرب' },
    ];
    const titlePool = [
      { en: 'Senior Parking Inspector', ar: 'مفتش مواقف أول' },
      { en: 'Field Compliance Officer', ar: 'ضابط التزام ميداني' },
      { en: 'Smart Patrol Inspector', ar: 'مفتش دورية ذكية' },
      { en: 'Zone Enforcement Specialist', ar: 'أخصائي رقابة مناطق' },
    ];
    const cityPool = [
      { en: 'Abu Dhabi', ar: 'أبوظبي' },
      { en: 'Al Ain', ar: 'العين' },
      { en: 'Dubai', ar: 'دبي' },
      { en: 'Sharjah', ar: 'الشارقة' },
    ];
    const natPick = natPool[hash % natPool.length];
    const titlePick = titlePool[(hash >>> 3) % titlePool.length];
    const cityPick = cityPool[(hash >>> 5) % cityPool.length];
    const dobYear = 1984 + (hash % 15);
    const dobMonth = String(1 + ((hash >>> 2) % 12)).padStart(2, '0');
    const dobDay = String(1 + ((hash >>> 4) % 27)).padStart(2, '0');
    const joinYear = 2020 + (hash % 6);
    const joinMonth = String(1 + ((hash >>> 6) % 12)).padStart(2, '0');
    const joinDay = String(1 + ((hash >>> 7) % 27)).padStart(2, '0');

    const dateOfBirth = ins.dateOfBirth || `${dobYear}-${dobMonth}-${dobDay}`;
    const dateOfJoin = ins.dateOfJoin || `${joinYear}-${joinMonth}-${joinDay}`;
    const dobMs = new Date(dateOfBirth).getTime();
    const joinMs = new Date(dateOfJoin).getTime();
    const nowMs = Date.now();
    const age = Number.isFinite(dobMs) ? Math.max(20, Math.floor((nowMs - dobMs) / (365.25 * 86400_000))) : 30;
    const tenureMonthsTotal = Number.isFinite(joinMs) ? Math.max(0, Math.floor((nowMs - joinMs) / (30.4375 * 86400_000))) : 12;
    const tenureYears = Math.floor(tenureMonthsTotal / 12);
    const tenureMonths = tenureMonthsTotal % 12;
    const annualLeaveTotal = Number(ins.annualLeaveTotal ?? 30);
    const annualLeaveUsed = Number(ins.annualLeaveUsed ?? (hash % 14));
    const annualLeaveBalance = Math.max(0, annualLeaveTotal - annualLeaveUsed);
    const sickLeaveUsed = Number(ins.sickLeaveUsed ?? (hash % 4));
    const empSuffix = String(1000 + (hash % 8999));
    const eidRaw = String(ins.emiratesId || '').trim();
    const emiratesIdMasked = eidRaw
      ? eidRaw.length > 6
        ? `${eidRaw.slice(0, 8)}-*****-${eidRaw.slice(-1)}`
        : eidRaw
      : `784-${dobYear}-*****-${hash % 9}`;

    return {
      employeeId: ins.employeeId || `EMP-${empSuffix}`,
      jobTitle: ins.jobTitle || titlePick.en,
      jobTitleAr: ins.jobTitleAr || titlePick.ar,
      department: ins.department || 'Field Enforcement Operations',
      departmentAr: ins.departmentAr || 'عمليات الرقابة والتفتيش الميداني',
      dateOfBirth,
      age,
      dateOfJoin,
      tenureLabel: tenureYears > 0 ? `${tenureYears}y ${tenureMonths}m` : `${tenureMonths}m`,
      tenureLabelAr: tenureYears > 0 ? `${tenureYears} سنة و${tenureMonths} شهر` : `${tenureMonths} شهر`,
      nationality: ins.nationality || natPick.en,
      nationalityAr: ins.nationalityAr || (ins.nationality ? ins.nationality : natPick.ar),
      emiratesIdMasked,
      gender: ins.gender || 'Male',
      genderAr: ins.genderAr || 'ذكر',
      contractType: ins.contractType || 'Full-Time',
      contractTypeAr: ins.contractType === 'Contract' ? 'عقد مؤقت' : 'دوام كامل',
      grade: ins.grade || `G${5 + (hash % 4)}`,
      reportingManager: ins.reportingManager || 'Eng. Tariq Al Mansoori',
      reportingManagerAr: ins.reportingManagerAr || 'م. طارق المنصوري',
      homeCity: ins.homeCity || cityPick.en,
      homeCityAr: ins.homeCityAr || (ins.homeCity ? ins.homeCity : cityPick.ar),
      phone: ins.phone || `+971 50 ${String(100 + (hash % 899))} ${String(1000 + ((hash >>> 3) % 8999))}`,
      emergencyName: ins.emergencyContactName || (isAr ? 'أحمد المنصوري (قريب)' : 'Ahmed Al Mansoori (Next of Kin)'),
      emergencyPhone: ins.emergencyContactPhone || `+971 55 ${String(200 + (hash % 799))} ${String(1000 + ((hash >>> 4) % 8999))}`,
      annualLeaveTotal,
      annualLeaveUsed,
      annualLeaveBalance,
      sickLeaveUsed,
      nextLeaveDate: ins.nextLeaveDate || (ins.status === 'off_duty' ? (isAr ? 'في إجازة حالياً' : 'Currently on Leave') : '2027-02-10'),
      licenseNo: ins.licenseNo || `AUH-DL-${String(100000 + (hash % 899999))}`,
    };
  };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Coded Field Assets & Maintenance Reports state
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [reports, setReports] = useState<AssetReportItem[]>([]);
  const [assetTypes, setAssetTypes] = useState<Array<{ id: string; en: string; ar: string; prefix: string }>>([]);
  const [entities, setEntities] = useState<Array<{ id: string; en: string; ar: string }>>([]);
  const [selectedEntityByRep, setSelectedEntityByRep] = useState<Record<string, string>>({});
  const [entityNoteByRep, setEntityNoteByRep] = useState<Record<string, string>>({});
  const [fixSummaryByRep, setFixSummaryByRep] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  // Create Coded Asset Form
  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('signage');
  const [newZone, setNewZone] = useState(state.zones[0]?.id || 'PZ_A1');
  const [newBay, setNewBay] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [assignAssetTarget, setAssignAssetTarget] = useState<AssetItem | null>(null);
  const [previewAssetPhoto, setPreviewAssetPhoto] = useState<{ url: string; label: string } | null>(null);

  const handleDownloadCsvTemplate = () => {
    const csv = [
      'code,assetType,name,nameAr,zoneId,bayCode,locationNote,condition',
      'AST-SIGN-101,signage,Parking Sign North,لوحة مواقف الشمال,PZ_A1,PU_1,North Entry Curb,operational',
      'AST-CAM-102,anpr_camera,ANPR Camera Gate 2,كاميرا البوابة 2,PZ_A1,PU_4,Pole 4 Facing East,operational',
      'AST-MTR-103,payment_kiosk,Solar Meter K-103,جهاز دفع K-103,PZ_A1,PU_8,Sidewalk Plaza,damaged',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'saaed-parking-assets-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsvFile = async (file: File | undefined) => {
    if (!file) return;
    setImportingCsv(true);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        onToast?.('err', pickLang(lang, { en: 'File has no data rows.', ar: 'الملف لا يحتوي على صفوف بيانات.' }));
        return;
      }
      const sep = lines[0].includes('\t') ? '\t' : ',';
      const headers = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ''));
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i] || '';
        });
        return obj;
      });
      const res = await authFetch('/api/assets/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assets: rows }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Import failed');
      onToast?.(
        'ok',
        pickLang(lang, {
          en: `Imported ${data.importedCount} asset(s) (${data.skippedCount || 0} skipped).`,
          ar: `تم استيراد ${data.importedCount} أصل (تم تخطي ${data.skippedCount || 0}).`,
        })
      );
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Excel/CSV import failed');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleUploadAssetPhoto = (assetId: string, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:image/')) return;
      try {
        const res = await authFetch(`/api/assets/${encodeURIComponent(assetId)}/photo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photoUrl: dataUrl }),
        });
        if (!res.ok) throw new Error('Photo upload failed');
        setAssets((prev) => prev.map((a) => (a.id === assetId ? { ...a, photoUrl: dataUrl } : a)));
        onToast?.('ok', pickLang(lang, { en: 'Asset photo attached.', ar: 'تم إرفاق صورة الأصل.' }));
      } catch {
        onToast?.('err', pickLang(lang, { en: 'Could not save asset photo.', ar: 'تعذر حفظ صورة الأصل.' }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChangeAssetCondition = async (assetId: string, condition: AssetItem['condition']) => {
    try {
      const res = await authFetch(`/api/assets/${encodeURIComponent(assetId)}/condition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ condition }),
      });
      if (!res.ok) throw new Error('Condition update failed');
      setAssets((prev) => prev.map((a) => (a.id === assetId ? { ...a, condition } : a)));
      onToast?.('ok', pickLang(lang, { en: `Asset status updated to ${condition.replace(/_/g, ' ')}.`, ar: 'تم تحديث حالة الأصل.' }));
    } catch {
      onToast?.('err', pickLang(lang, { en: 'Failed to update asset condition.', ar: 'تعذر تحديث حالة الأصل.' }));
    }
  };

  // Mobile ANPR Patrol Vehicles (Full Vehicle Details + 4×6h Driver Shift Rotation)
  const defaultZoneId = state.zones[0]?.id || 'PZ_A1';
  const currentHourUae = Math.floor(((Date.now() + 4 * 3600_000) % 86_400_000) / 3600_000);
  const initialShiftIdx = Math.min(3, Math.floor(currentHourUae / 6));

  const buildShifts = (names: Array<[string, string, string]>): PatrolShiftDriver[] => {
    const windows: Array<[string, number, number]> = [
      ['00:00 – 06:00 (6h)', 0, 6],
      ['06:00 – 12:00 (6h)', 6, 12],
      ['12:00 – 18:00 (6h)', 12, 18],
      ['18:00 – 00:00 (6h)', 18, 24],
    ];
    return windows.map(([label, start, end], idx) => ({
      id: `DRV-SH-${names[idx][2]}`,
      name: names[idx][0],
      nameAr: names[idx][1],
      badgeNo: names[idx][2],
      shiftLabel: label,
      shiftStartHour: start,
      shiftEndHour: end,
      status:
        idx === initialShiftIdx
          ? 'active'
          : idx === (initialShiftIdx + 1) % 4
            ? 'standby'
            : 'off_work',
    }));
  };

  const [patrolUnits, setPatrolUnits] = useState<PatrolCarUnit[]>(() => [
    {
      id: 'PATROL-01',
      plate: 'AD 9 77101',
      vehicleType: 'SUV 4x4 · Dual Roof ANPR',
      vehicleTypeAr: 'دفع رباعي · كاميرات ANPR مزدوجة',
      model: 'Nissan Patrol Smart Scan-Car',
      cameraRig: 'Dual Left/Right IR+RGB LPR + QR',
      zoneId: defaultZoneId,
      status: 'patrolling',
      fuelPct: 86,
      anprHealthPct: 99,
      scansToday: 148,
      currentTask: 'Active curb-side ANPR + QR sweep (18 km/h)',
      activeShiftIdx: initialShiftIdx,
      shifts: buildShifts([
        ['Hamdan Al Suwaidi', 'حمدان السويدي', 'INS-101'],
        ['Rashid Al Nuaimi', 'راشد النعيمي', 'INS-102'],
        ['Omar Al Kaabi', 'عمر الكعبي', 'INS-103'],
        ['Saeed Al Mazrouei', 'سعيد المزروعي', 'INS-104'],
      ]),
    },
    {
      id: 'PATROL-02',
      plate: 'AD 9 77104',
      vehicleType: 'Electric Crossover · 360° LPR',
      vehicleTypeAr: 'مركبة كهربائية · مسح 360°',
      model: 'SAAED EV Smart Scan-Car',
      cameraRig: '4-Channel Edge AI ANPR + GPS RTK',
      zoneId: state.zones[1]?.id || defaultZoneId,
      status: 'standby',
      fuelPct: 94,
      anprHealthPct: 98,
      scansToday: 92,
      currentTask: 'Ready at Sector Staging Bay · Dual Roof LPR Online',
      activeShiftIdx: initialShiftIdx,
      shifts: buildShifts([
        ['Majid Al Shamsi', 'ماجد الشامسي', 'INS-201'],
        ['Ali Al Rumaithi', 'علي الرميثي', 'INS-202'],
        ['Khalifa Al Zaabi', 'خليفة الزعابي', 'INS-203'],
        ['Tariq Al Ketbi', 'طارق الكتبي', 'INS-204'],
      ]),
    },
    {
      id: 'PATROL-03',
      plate: 'AD 9 77109',
      vehicleType: 'Rapid Enforcement Van · Side-LPR',
      vehicleTypeAr: 'فان رقابة سريعة · كاميرات جانبية',
      model: 'SAAED Rapid Enforcement Patrol',
      cameraRig: 'High-Speed Curb ANPR + Windshield QR',
      zoneId: defaultZoneId,
      status: 'en_route',
      fuelPct: 71,
      anprHealthPct: 97,
      scansToday: 114,
      currentTask: 'En route for 2nd-pass grace expiry verification',
      activeShiftIdx: initialShiftIdx,
      shifts: buildShifts([
        ['Sultan Al Dhaheri', 'سلطان الظاهري', 'INS-301'],
        ['Nasser Al Muhairi', 'ناصر المهيري', 'INS-302'],
        ['Yousef Al Hashimi', 'يوسف الهاشمي', 'INS-303'],
        ['Faisal Al Ameri', 'فيصل العامري', 'INS-304'],
      ]),
    },
  ]);
  const [selectedPatrolId, setSelectedPatrolId] = useState('PATROL-01');
  const [patrolTargetZone, setPatrolTargetZone] = useState(defaultZoneId);
  const [patrolMission, setPatrolMission] = useState<'sweep' | 'reinspect' | 'standby'>('sweep');

  // Aerial Drones Fleet (RMS-style telemetry & command)
  const [droneUnits, setDroneUnits] = useState<DroneUnit[]>([
    {
      id: 'DRONE-01',
      model: 'SAAED SkyEye Autonomous Quad (4K ANPR + Thermal)',
      zoneId: defaultZoneId,
      status: 'airborne',
      batteryPct: 82,
      linkQualityPct: 97,
      altitudeM: 38,
      currentTask: 'Aerial occupancy & restricted-zone sweep · 38m AGL',
    },
    {
      id: 'DRONE-02',
      model: 'SAAED Docked Recon Drone (Nest-02)',
      zoneId: state.zones[1]?.id || defaultZoneId,
      status: 'standby',
      batteryPct: 100,
      linkQualityPct: 99,
      altitudeM: 0,
      currentTask: 'Ready on Automated Nest Pad · Fast Launch Armed',
    },
  ]);
  const [selectedDroneId, setSelectedDroneId] = useState('DRONE-01');
  const [droneTargetZone, setDroneTargetZone] = useState(defaultZoneId);
  const [droneMission, setDroneMission] = useState<'aerial_sweep' | 'spot_verify' | 'rth'>('aerial_sweep');

  // Live Towing Vehicles Fleet (synced from /api/towing/requests)
  const [towingFleet, setTowingFleet] = useState<TowingFleetUnit[]>([]);
  const [selectedTowId, setSelectedTowId] = useState('TOW-01');
  const [towTargetZone, setTowTargetZone] = useState(defaultZoneId);
  const [towServiceKey, setTowServiceKey] = useState<'towing' | 'battery' | 'tire' | 'fuel' | 'lockout'>('towing');
  const [towPlate, setTowPlate] = useState('');
  const [towNote, setTowNote] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [assetsRes, towRes] = await Promise.all([
        authFetch('/api/assets'),
        authFetch('/api/towing/requests'),
      ]);
      const d = await assetsRes.json();
      if (Array.isArray(d.assets)) setAssets(d.assets);
      if (Array.isArray(d.reports)) setReports(d.reports);
      if (Array.isArray(d.assetTypes)) setAssetTypes(d.assetTypes);
      if (Array.isArray(d.entities)) setEntities(d.entities);
      const td = await towRes.json().catch(() => ({}));
      if (Array.isArray(td.fleet)) {
        setTowingFleet(td.fleet);
        setSelectedTowId((prev) => (td.fleet.some((f: TowingFleetUnit) => f.id === prev) ? prev : td.fleet[0]?.id || 'TOW-01'));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadData();
    const t = window.setInterval(() => void loadData(), 6000);
    return () => window.clearInterval(t);
  }, [loadData]);

  const stats = useMemo(() => {
    const robotsTotal = state.robots.length;
    const patrolsTotal = patrolUnits.length;
    const towingTotal = towingFleet.length || 3;
    const dronesTotal = droneUnits.length;
    const fieldTotal = assets.length;
    const openReports = reports.filter((r) => r.stage !== 'verified_closed').length;
    return { robotsTotal, patrolsTotal, towingTotal, dronesTotal, fieldTotal, openReports };
  }, [state.robots.length, patrolUnits.length, towingFleet.length, droneUnits.length, assets.length, reports]);

  const handleDispatchTowingUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const zObj = state.zones.find((z) => z.id === towTargetZone) || state.zones[0];
    setBusy(true);
    try {
      const createRes = await authFetch('/api/hub/towing/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: towPlate.trim().toUpperCase() || 'OPS-TOW-TARGET',
          serviceKey: towServiceKey,
          pickupLat: zObj?.lat ?? 24.4945,
          pickupLng: zObj?.lng ?? 54.3695,
          pickupAddress: zObj ? `${zObj.code} — ${zObj.name}` : towTargetZone,
          notes: towNote.trim() || `Dispatched from Assets Management (${selectedTowId})`,
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok || !created?.request?.id) throw new Error(created?.error || 'Unable to create towing mission');
      const assignRes = await authFetch(`/api/hub/towing/${encodeURIComponent(created.request.id)}/approve-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ truckId: selectedTowId, etaMin: 12, dispatchNote: towNote.trim() || undefined }),
      });
      if (!assignRes.ok) throw new Error('Unable to assign towing vehicle');
      onToast?.(
        'ok',
        pickLang(lang, {
          en: `Dispatched ${selectedTowId} to ${zObj?.code || towTargetZone} (${created.request.id}).`,
          ar: `تم توجيه مركبة القطر ${selectedTowId} إلى ${zObj?.code || towTargetZone}.`,
        })
      );
      setTowPlate('');
      setTowNote('');
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to dispatch towing vehicle');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchPatrol = (e: React.FormEvent) => {
    e.preventDefault();
    const zName = state.zones.find((z) => z.id === patrolTargetZone)?.name || patrolTargetZone;
    setPatrolUnits((prev) =>
      prev.map((u) =>
        u.id !== selectedPatrolId
          ? u
          : {
              ...u,
              zoneId: patrolTargetZone,
              status: patrolMission === 'standby' ? 'standby' : patrolMission === 'reinspect' ? 'en_route' : 'patrolling',
              currentTask:
                patrolMission === 'standby'
                  ? 'Returned to Sector Staging Bay · Standby'
                  : patrolMission === 'reinspect'
                    ? `Dispatched to ${zName} for 2nd-pass grace verification`
                    : `Active ANPR + QR patrol sweep in ${zName}`,
            }
      )
    );
    onToast?.(
      'ok',
      pickLang(lang, {
        en: `${selectedPatrolId} dispatched to ${zName} (${patrolMission}).`,
        ar: `تم توجيه الدورية ${selectedPatrolId} إلى ${zName}.`,
      })
    );
  };

  const handleDispatchDrone = (e: React.FormEvent) => {
    e.preventDefault();
    const zName = state.zones.find((z) => z.id === droneTargetZone)?.name || droneTargetZone;
    setDroneUnits((prev) =>
      prev.map((d) =>
        d.id !== selectedDroneId
          ? d
          : {
              ...d,
              zoneId: droneTargetZone,
              status: droneMission === 'rth' ? 'charging' : 'airborne',
              altitudeM: droneMission === 'rth' ? 0 : droneMission === 'spot_verify' ? 24 : 42,
              currentTask:
                droneMission === 'rth'
                  ? 'Returning to Automated Nest Pad (RTH) · Charging'
                  : droneMission === 'spot_verify'
                    ? `Hovering over ${zName} (24m AGL) for live visual verification`
                    : `Airborne occupancy & ANPR sweep over ${zName} (42m AGL)`,
            }
      )
    );
    onToast?.(
      'ok',
      pickLang(lang, {
        en: `${selectedDroneId} command sent: ${droneMission.replace('_', ' ')} (${zName}).`,
        ar: `تم إرسال أمر التشغيل للدرون ${selectedDroneId} (${zName}).`,
      })
    );
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newCode.trim() || undefined,
          name: newName.trim(),
          nameAr: newName.trim(),
          assetType: newType,
          zoneId: newZone.trim() || defaultZoneId,
          bayCode: newBay.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to define asset');
      onToast?.('ok', pickLang(lang, { en: `Asset ${d.asset.code} registered.`, ar: `تم تعريف وترقيم الأصل ${d.asset.code}.` }));
      setNewCode('');
      setNewName('');
      setNewBay('');
      setShowCreate(false);
      setSubTab('registry');
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to register asset');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignEntity = async (repId: string) => {
    const entityId = selectedEntityByRep[repId] || entities[0]?.id;
    setBusy(true);
    try {
      const res = await authFetch(`/api/assets/reports/${encodeURIComponent(repId)}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityId, entityNote: entityNoteByRep[repId] || undefined }),
      });
      if (!res.ok) throw new Error('Assignment failed');
      onToast?.('ok', pickLang(lang, { en: `Assigned ${repId} to responsible entity.`, ar: `تم إسناد البلاغ ${repId} للجهة المعنية.` }));
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to assign');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkFixed = async (repId: string) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/assets/reports/${encodeURIComponent(repId)}/mark-fixed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fixSummary: fixSummaryByRep[repId] || undefined }),
      });
      if (!res.ok) throw new Error('Update failed');
      onToast?.('ok', pickLang(lang, { en: 'Marked fixed — Field Inspector notified for on-site verification.', ar: 'تم تأكيد الإصلاح وإشعار المفتش للتحقق الميداني.' }));
      await loadData();
    } catch (err) {
      onToast?.('err', err instanceof Error ? err.message : 'Unable to mark fixed');
    } finally {
      setBusy(false);
    }
  };

  const handleDriverStatusChange = (patrolId: string, shiftIdx: number, nextStatus: DriverDutyStatus) => {
    setPatrolUnits((prev) =>
      prev.map((u) => {
        if (u.id !== patrolId) return u;
        const shifts = u.shifts.map((s, idx) => (idx === shiftIdx ? { ...s, status: nextStatus } : s));
        return { ...u, shifts };
      })
    );
  };

  const handleHandoverNextDriver = (patrolId: string) => {
    setPatrolUnits((prev) =>
      prev.map((u) => {
        if (u.id !== patrolId) return u;
        const nextIdx = (u.activeShiftIdx + 1) % u.shifts.length;
        const nextDriver = u.shifts[nextIdx];
        const shifts = u.shifts.map((s, idx) => ({
          ...s,
          status: (idx === nextIdx ? 'active' : idx === (nextIdx + 1) % u.shifts.length ? 'standby' : 'off_work') as DriverDutyStatus,
        }));
        onToast?.(
          'ok',
          pickLang(lang, {
            en: `Shift handover complete on ${u.id}: ${nextDriver.name} (${nextDriver.shiftLabel}) is now Active.`,
            ar: `تم تسليم الوردية للدورية ${u.id}: السائق ${nextDriver.nameAr} الآن نشط.`,
          })
        );
        return { ...u, activeShiftIdx: nextIdx, shifts };
      })
    );
  };

  const selectedPatrol = patrolUnits.find((p) => p.id === selectedPatrolId) || patrolUnits[0];
  const selectedDrone = droneUnits.find((d) => d.id === selectedDroneId) || droneUnits[0];

  const driverStatusStyle = (st: DriverDutyStatus) => {
    switch (st) {
      case 'active':
        return { cls: 'bg-emerald-500 text-white', en: 'Active', ar: 'نشط' };
      case 'on_break':
        return { cls: 'bg-amber-500 text-white', en: 'On Break', ar: 'استراحة' };
      case 'standby':
        return { cls: 'bg-sky-500/15 text-[#0054A6] dark:text-sky-300 border border-sky-400/40', en: 'Next Shift (6h)', ar: 'الوردية التالية' };
      default:
        return { cls: 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400', en: 'Off Work', ar: 'خارج الدوام' };
    }
  };

  return (
    <div className="space-y-4">
      {/* Unified Assets Management Command Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Icon3DAssetsGear className="w-10 h-10 shrink-0 drop-shadow-sm" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F2942] dark:text-white">
              {pickLang(lang, {
                en: 'Parking Assets Management',
                ar: 'إدارة أصول المواقف',
              })}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Sleek Segmented Asset Category Tabs with Real Studio 3D Icons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            {
              id: 'robots' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                  <img src="/assets/icons/dispatch-robot-3d.png?v=2" alt="Robots" className="w-full h-full object-contain" />
                </span>
              ),
              en: 'Robots (RMS)',
              ar: 'الروبوتات (RMS)',
              count: stats.robotsTotal,
              activeCls: 'from-emerald-600 to-teal-600',
            },
            {
              id: 'patrols' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                  <img src="/assets/icons/dispatch-patrol-3d.png?v=3" alt="Patrols" className="w-full h-full object-contain" />
                </span>
              ),
              en: 'ANPR Patrols',
              ar: 'دوريات ANPR',
              count: stats.patrolsTotal,
              activeCls: 'from-violet-600 to-purple-600',
            },
            {
              id: 'towing' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                  <Icon3DTowingTruck className="w-6 h-6" />
                </span>
              ),
              en: 'Towing Vehicles',
              ar: 'مركبات القطر',
              count: stats.towingTotal,
              activeCls: 'from-amber-500 to-orange-600',
            },
            {
              id: 'drones' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                  <img src="/assets/icons/dispatch-drone-3d.png?v=1" alt="Drones" className="w-full h-full object-contain" />
                </span>
              ),
              en: 'Aerial Drones',
              ar: 'الدرونز الذكية',
              count: stats.dronesTotal,
              activeCls: 'from-indigo-600 to-violet-600',
            },
            {
              id: 'registry' as const,
              icon3d: <Icon3DAssetsGear className="w-6 h-6 shrink-0" />,
              en: 'Field Assets',
              ar: 'أصول المواقف',
              count: stats.fieldTotal,
              activeCls: 'from-teal-600 to-cyan-600',
            },
            {
              id: 'reports' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 text-[#0054A6]">
                  <Icon3DInspectorFace className="w-5 h-5" />
                </span>
              ),
              en: 'Inspector Reports',
              ar: 'بلاغات المفتشين',
              count: stats.openReports,
              activeCls: 'from-amber-500 to-orange-600',
            },
            {
              id: 'inspectors' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                  <Icon3DInspectorFace className="w-5 h-5" />
                </span>
              ),
              en: 'Inspectors',
              ar: 'المفتشون',
              count: (state.fieldInspectors || []).length,
              activeCls: 'from-[#0F2942] to-[#0054A6]',
            },
            {
              id: 'handovers' as const,
              icon3d: (
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 text-emerald-700">
                  <ClipboardCheck className="w-4 h-4" />
                </span>
              ),
              en: 'Fleet Handover & Safety',
              ar: 'استلام وتسليم وفحص الأسطول',
              count: state.patrolUnits?.length || 0,
              activeCls: 'from-emerald-600 to-teal-600',
            },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? `bg-gradient-to-r ${tab.activeCls} text-white shadow-sm`
                    : 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                }`}
              >
                {tab.icon3d}
                <span>{isAr ? tab.ar : tab.en}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                    active ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================== TAB 1: ROBOTS (RMS) ===================== */}
      {subTab === 'inspectors' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800">
            <div>
              <div className="text-sm font-black text-[#0F2942] dark:text-white">
                {isAr ? 'إدارة المفتشين والملفات الوظيفية' : 'Field Inspectors Directory & Profiles'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isAr ? 'اضغط على أي مفتش لعرض سجله الكامل أو أضف مفتشاً جديداً' : 'Click any inspector to view full work records, or register a new inspector'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAddInspectorModal(true)}
              className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#0F2942] to-[#0054A6] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة مفتش جديد' : 'Add Inspector'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {[...(state.fieldInspectors || []), ...localAddedInspectors].map((ins) => {
              const insTasks = (state.opsIncidents || []).filter(
                (t) => t.assignedInspectorId === ins.id || t.assignedInspectorName === ins.name
              );
              const openCount = insTasks.filter((t) => t.status !== 'closed').length;
              const hoursToday = Math.min(8, Math.max(1.5, Number(((ins.completedToday || 0) * 0.65 + 2).toFixed(1))));
              const isActive = ins.status === 'available' || ins.status === 'busy';
              const displayName = isAr ? ins.nameAr || ins.name : ins.name;
              const statusLabel =
                ins.status === 'available'
                  ? isAr ? 'متاح / نشط' : 'Active / Available'
                  : ins.status === 'busy'
                    ? isAr ? 'في مهمة' : 'On Mission'
                    : ins.status === 'break'
                      ? isAr ? 'استراحة' : 'Break'
                      : isAr ? 'إجازة / خارج الخدمة' : 'On Leave / Off Duty';
              const statusCls =
                ins.status === 'available'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : ins.status === 'busy'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : ins.status === 'break'
                      ? 'bg-sky-50 text-[#0054A6] border-sky-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200';
              return (
                <button
                  key={ins.id}
                  type="button"
                  onClick={() => {
                    setHrProfileTab('personal');
                    setSelectedInspectorProfile({ ...ins, hr: buildInspectorHr(ins), insTasks, openCount, hoursToday });
                  }}
                  className="text-start bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/90 dark:border-slate-800 hover:border-[#0054A6] hover:shadow-md transition-all cursor-pointer space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-sky-50 dark:bg-sky-900/30 border-2 border-[#0054A6]/40 overflow-hidden shrink-0 flex items-center justify-center">
                        <img
                          src={ins.photoUrl || '/assets/icons/dispatch-inspector-3d.png'}
                          alt={displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-black text-[#0F2942] dark:text-white truncate">{displayName}</div>
                        <div className="text-[10.5px] font-mono text-slate-400 truncate">{ins.id} · {ins.zoneId || 'Unassigned'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${statusCls}`}>
                      {statusLabel}
                    </span>
                    <span className={`text-[10px] font-bold ${isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {isActive ? '● On Shift' : '○ Off'}
                    </span>
                  </div>

                {(() => {
                  const hrMeta = buildInspectorHr(ins);
                  return (
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                    <span className="truncate font-semibold">{isAr ? hrMeta.nationalityAr : hrMeta.nationality}</span>
                    <span className="font-mono shrink-0">{isAr ? `إجازة: ${hrMeta.annualLeaveBalance}ي` : `Leave: ${hrMeta.annualLeaveBalance}d`}</span>
                  </div>
                  );
                })()}
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                    <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                      <div className="font-mono font-black text-slate-900 dark:text-white">{hoursToday}h</div>
                      <div className="text-slate-400">{isAr ? 'اليوم' : 'Worked'}</div>
                    </div>
                    <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/30">
                      <div className="font-mono font-black text-[#0054A6]">{openCount}</div>
                      <div className="text-slate-400">{isAr ? 'مهام نشطة' : 'Active'}</div>
                    </div>
                    <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                      <div className="font-mono font-black text-emerald-700">{ins.completedToday ?? 0}</div>
                      <div className="text-slate-400">{isAr ? 'منجز' : 'Done'}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Add New Inspector Modal */}
          {showAddInspectorModal && (
            <div
              className="fixed inset-0 z-[1320] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setShowAddInspectorModal(false)}
            >
              <form
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newInsName.trim()) return;
                  const newRec = {
                    id: `INS-${Date.now().toString().slice(-4)}`,
                    name: newInsName.trim(),
                    nameAr: newInsNameAr.trim() || newInsName.trim(),
                    email: newInsEmail.trim() || `${newInsName.trim().toLowerCase().replace(/\s+/g, '.')}@saaed.ae`,
                    phone: newInsPhone.trim() || '+971 50 000 0000',
                    zoneId: newInsZone,
                    areaId: 'PA-01',
                    status: newInsStatus,
                    completedToday: 0,
                    photoUrl: newInsPhoto || '',
                    dateOfBirth: newInsDob,
                    dateOfJoin: newInsJoinDate,
                    nationality: newInsNationality.trim() || 'United Arab Emirates',
                    jobTitle: newInsJobTitle.trim() || 'Senior Parking Inspector',
                    department: newInsDepartment.trim() || 'Field Enforcement Operations',
                    emiratesId: newInsEmiratesId.trim(),
                    contractType: newInsContractType,
                    annualLeaveTotal: Number(newInsAnnualLeaveTotal) || 30,
                    annualLeaveUsed: Number(newInsAnnualLeaveUsed) || 0,
                    emergencyContactName: newInsEmergencyName.trim(),
                    emergencyContactPhone: newInsEmergencyPhone.trim(),
                    homeCity: newInsCity.trim() || 'Abu Dhabi',
                  };
                  setLocalAddedInspectors((prev) => [newRec, ...prev]);
                  setNewInsName('');
                  setNewInsNameAr('');
                  setNewInsEmail('');
                  setNewInsPhone('');
                  setNewInsPhoto('');
                  setNewInsEmiratesId('');
                  setNewInsEmergencyName('');
                  setNewInsEmergencyPhone('');
                  setShowAddInspectorModal(false);
                  onToast?.('ok', isAr ? `تم إضافة المفتش ${newRec.name}` : `Inspector ${newRec.name} added successfully`);
                }}
                className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
              >
                <div className="bg-gradient-to-r from-[#0F2942] to-[#0054A6] px-5 py-4 text-white flex items-center justify-between shrink-0">
                  <div>
                    <div className="text-sm font-black">{isAr ? 'تسجيل مفتش ميداني جديد (ملف موارد بشرية)' : 'Register New Field Inspector (HR Profile)'}</div>
                    <div className="text-[11px] text-sky-100">{isAr ? 'البيانات الشخصية، الوظيفة، الجنسية ورصيد الإجازات السنوية' : 'Personal details, employment info, nationality & annual leave balance'}</div>
                  </div>
                  <button type="button" onClick={() => setShowAddInspectorModal(false)} className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 space-y-3 text-xs overflow-y-auto">
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200 flex items-center justify-center shrink-0">
                      <img src={newInsPhoto || '/assets/icons/dispatch-inspector-3d.png'} alt="preview" className="w-full h-full object-cover" />
                    </div>
                    <label className="px-3 py-2 rounded-xl bg-sky-50 text-[#0054A6] border border-sky-200 font-bold cursor-pointer">
                      {isAr ? 'رفع صورة المفتش' : 'Upload Inspector Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => setNewInsPhoto(String(reader.result || ''));
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>

                  <div className="text-[10.5px] font-extrabold text-[#0054A6] uppercase tracking-wide pt-1">
                    {isAr ? 'البيانات الشخصية' : 'Personal Information'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input required value={newInsName} onChange={(e) => setNewInsName(e.target.value)} placeholder={isAr ? 'الاسم بالإنجليزية *' : 'Full Name (EN) *'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold" />
                    <input value={newInsNameAr} onChange={(e) => setNewInsNameAr(e.target.value)} placeholder={isAr ? 'الاسم بالعربية' : 'Full Name (AR)'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold" />
                    <input value={newInsEmail} onChange={(e) => setNewInsEmail(e.target.value)} placeholder={isAr ? 'البريد الإلكتروني (name@saaed.ae)' : 'Email (name@saaed.ae)'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                    <input value={newInsPhone} onChange={(e) => setNewInsPhone(e.target.value)} placeholder="+971 50..." className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                    <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-500">
                      <span>{isAr ? 'تاريخ الميلاد' : 'Date of Birth'}</span>
                      <input type="date" value={newInsDob} onChange={(e) => setNewInsDob(e.target.value)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white" />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-500">
                      <span>{isAr ? 'الجنسية' : 'Nationality'}</span>
                      <input value={newInsNationality} onChange={(e) => setNewInsNationality(e.target.value)} placeholder="United Arab Emirates" className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white" />
                    </label>
                    <input value={newInsEmiratesId} onChange={(e) => setNewInsEmiratesId(e.target.value)} placeholder={isAr ? 'رقم الهوية الإماراتية (784-...)' : 'Emirates ID (784-...)'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                    <input value={newInsCity} onChange={(e) => setNewInsCity(e.target.value)} placeholder={isAr ? 'المدينة / الإمارة' : 'City / Emirate'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  </div>

                  <div className="text-[10.5px] font-extrabold text-[#0054A6] uppercase tracking-wide pt-1">
                    {isAr ? 'معلومات العمل والإجازات السنوية' : 'Employment & Annual Leave'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={newInsJobTitle} onChange={(e) => setNewInsJobTitle(e.target.value)} placeholder={isAr ? 'المسمى الوظيفي' : 'Job Title'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                    <input value={newInsDepartment} onChange={(e) => setNewInsDepartment(e.target.value)} placeholder={isAr ? 'القسم / الإدارة' : 'Department'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                    <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-500">
                      <span>{isAr ? 'تاريخ الالتحاق' : 'Date of Join'}</span>
                      <input type="date" value={newInsJoinDate} onChange={(e) => setNewInsJoinDate(e.target.value)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white" />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-500">
                      <span>{isAr ? 'نوع العقد' : 'Contract Type'}</span>
                      <select value={newInsContractType} onChange={(e) => setNewInsContractType(e.target.value as any)} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white">
                        <option value="Full-Time">{isAr ? 'دوام كامل' : 'Full-Time'}</option>
                        <option value="Contract">{isAr ? 'عقد مؤقت' : 'Contract'}</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-500">
                      <span>{isAr ? 'رصيد الإجازة السنوية (يوم)' : 'Annual Leave Entitlement (days)'}</span>
                      <input type="number" min={0} max={90} value={newInsAnnualLeaveTotal} onChange={(e) => setNewInsAnnualLeaveTotal(e.target.value)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white" />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-500">
                      <span>{isAr ? 'الإجازة المستخدمة (يوم)' : 'Annual Leave Used (days)'}</span>
                      <input type="number" min={0} max={90} value={newInsAnnualLeaveUsed} onChange={(e) => setNewInsAnnualLeaveUsed(e.target.value)} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white" />
                    </label>
                    <select value={newInsZone} onChange={(e) => setNewInsZone(e.target.value)} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                      {state.zones.map((z) => <option key={z.id} value={z.id}>{z.code} — {z.name}</option>)}
                    </select>
                    <select value={newInsStatus} onChange={(e) => setNewInsStatus(e.target.value as any)} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold">
                      <option value="available">{isAr ? 'متاح / نشط' : 'Active / Available'}</option>
                      <option value="busy">{isAr ? 'في مهمة' : 'On Mission'}</option>
                      <option value="break">{isAr ? 'استراحة' : 'Break'}</option>
                      <option value="off_duty">{isAr ? 'إجازة / خارج الخدمة' : 'On Leave / Off Duty'}</option>
                    </select>
                  </div>

                  <div className="text-[10.5px] font-extrabold text-[#0054A6] uppercase tracking-wide pt-1">
                    {isAr ? 'بيانات الطوارئ' : 'Emergency Contact'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={newInsEmergencyName} onChange={(e) => setNewInsEmergencyName(e.target.value)} placeholder={isAr ? 'اسم شخص للتواصل عند الطوارئ' : 'Emergency Contact Name'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                    <input value={newInsEmergencyPhone} onChange={(e) => setNewInsEmergencyPhone(e.target.value)} placeholder={isAr ? 'هاتف الطوارئ (+971...)' : 'Emergency Phone (+971...)'} className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button type="button" onClick={() => setShowAddInspectorModal(false)} className="h-9 px-3 font-bold text-slate-500 cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
                    <button type="submit" className="h-9 px-5 rounded-xl bg-[#0054A6] text-white font-extrabold cursor-pointer">{isAr ? 'حفظ الملف الوظيفي' : 'Save HR Profile'}</button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* Rich Inspector HR Profile Popup Modal */}
          {selectedInspectorProfile && (() => {
            const hr = selectedInspectorProfile.hr || buildInspectorHr(selectedInspectorProfile);
            const leavePct = hr.annualLeaveTotal > 0 ? Math.min(100, Math.round((hr.annualLeaveUsed / hr.annualLeaveTotal) * 100)) : 0;
            return (
            <div
              className="fixed inset-0 z-[1300] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setSelectedInspectorProfile(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
              >
                <div className="bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] p-5 text-white flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-white/95 p-0.5 shrink-0 shadow-md overflow-hidden flex items-center justify-center">
                      <img
                        src={selectedInspectorProfile.photoUrl || '/assets/icons/dispatch-inspector-3d.png'}
                        alt={selectedInspectorProfile.name}
                        className="w-full h-full object-cover rounded-[14px]"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-black truncate">
                          {isAr ? selectedInspectorProfile.nameAr || selectedInspectorProfile.name : selectedInspectorProfile.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-mono font-bold">
                          {hr.employeeId}
                        </span>
                      </div>
                      <div className="text-xs text-sky-100 font-semibold truncate">
                        {isAr ? hr.jobTitleAr : hr.jobTitle} · {isAr ? hr.departmentAr : hr.department}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[10.5px]">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-100 font-bold uppercase">
                          {String(selectedInspectorProfile.status || 'available').replace('_', ' ')}
                        </span>
                        <span className="text-sky-100 font-mono">{selectedInspectorProfile.email || selectedInspectorProfile.id}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedInspectorProfile(null)}
                    className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Top HR KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 pb-2 text-center text-xs shrink-0">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="font-mono text-base font-black text-[#0054A6]">{selectedInspectorProfile.hoursToday}h</div>
                    <div className="text-[10px] text-slate-500">{isAr ? 'ساعات اليوم' : 'Hours Today'}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                    <div className="font-mono text-base font-black text-emerald-600">{hr.annualLeaveBalance}/{hr.annualLeaveTotal}d</div>
                    <div className="text-[10px] text-slate-500">{isAr ? 'رصيد الإجازة السنوية' : 'Annual Leave Left'}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <div className="font-mono text-base font-black text-slate-900 dark:text-white">{isAr ? hr.tenureLabelAr : hr.tenureLabel}</div>
                    <div className="text-[10px] text-slate-500">{isAr ? 'مدة الخدمة' : 'Tenure'}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
                    <div className="font-mono text-base font-black text-amber-600">{selectedInspectorProfile.completedToday ?? 0}</div>
                    <div className="text-[10px] text-slate-500">{isAr ? 'مهام منجزة' : 'Completed'}</div>
                  </div>
                </div>

                {/* HR Profile Sub-Tabs */}
                <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5 shrink-0 overflow-x-auto">
                  {([
                    { id: 'personal', en: 'Personal & Contact', ar: 'البيانات الشخصية' },
                    { id: 'employment', en: 'Work & Leave Record', ar: 'العمل والإجازات' },
                    { id: 'missions', en: `Missions (${selectedInspectorProfile.insTasks?.length || 0})`, ar: `المهام (${selectedInspectorProfile.insTasks?.length || 0})` },
                  ] as const).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setHrProfileTab(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                        hrProfileTab === t.id
                          ? 'bg-[#0054A6] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {isAr ? t.ar : t.en}
                    </button>
                  ))}
                </div>

                <div className="p-4 space-y-3 overflow-y-auto text-xs">
                  {hrProfileTab === 'personal' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'الاسم الكامل (EN / AR)' : 'Full Name (EN / AR)'}</div>
                        <div className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedInspectorProfile.name}</div>
                        {selectedInspectorProfile.nameAr && <div className="text-[11px] text-slate-600 dark:text-slate-300">{selectedInspectorProfile.nameAr}</div>}
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'الجنسية' : 'Nationality'}</div>
                        <div className="font-bold text-slate-900 dark:text-white mt-0.5">{isAr ? hr.nationalityAr : hr.nationality}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'تاريخ الميلاد والعمر' : 'Date of Birth & Age'}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{hr.dateOfBirth} ({hr.age} {isAr ? 'سنة' : 'yrs'})</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'الهوية الإماراتية' : 'Emirates ID'}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{hr.emiratesIdMasked}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'رقم الهاتف' : 'Mobile Phone'}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{hr.phone}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'البريد الإلكتروني' : 'Work Email'}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 truncate">{selectedInspectorProfile.email || `${selectedInspectorProfile.id.toLowerCase()}@saaed.ae`}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'المدينة / السكن' : 'City / Residence'}</div>
                        <div className="font-bold text-slate-900 dark:text-white mt-0.5">{isAr ? hr.homeCityAr : hr.homeCity}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                        <div className="text-[10px] font-bold text-slate-400">{isAr ? 'رخصة القيادة' : 'Driving License'}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{hr.licenseNo}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/50 sm:col-span-2">
                        <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400">{isAr ? 'جهة الاتصال للطوارئ' : 'Emergency Contact'}</div>
                        <div className="font-bold text-slate-900 dark:text-white mt-0.5 flex flex-wrap items-center justify-between gap-2">
                          <span>{hr.emergencyName}</span>
                          <span className="font-mono text-[#0054A6]">{hr.emergencyPhone}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {hrProfileTab === 'employment' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                          <div className="text-[10px] font-bold text-slate-400">{isAr ? 'الرقم الوظيفي والدرجة' : 'Employee ID & Grade'}</div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{hr.employeeId} · {hr.grade}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                          <div className="text-[10px] font-bold text-slate-400">{isAr ? 'تاريخ الالتحاق' : 'Date of Join'}</div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">{hr.dateOfJoin} ({isAr ? hr.tenureLabelAr : hr.tenureLabel})</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                          <div className="text-[10px] font-bold text-slate-400">{isAr ? 'نوع العقد' : 'Contract Type'}</div>
                          <div className="font-bold text-slate-900 dark:text-white mt-0.5">{isAr ? hr.contractTypeAr : hr.contractType}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                          <div className="text-[10px] font-bold text-slate-400">{isAr ? 'المدير المباشر' : 'Reporting Manager'}</div>
                          <div className="font-bold text-slate-900 dark:text-white mt-0.5">{isAr ? hr.reportingManagerAr : hr.reportingManager}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60">
                          <div className="text-[10px] font-bold text-[#0054A6]">{isAr ? 'منطقة المواقف المخصصة' : 'Assigned Parking Area / Zone'}</div>
                          <div className="font-mono font-bold text-[#0F2942] dark:text-sky-200 mt-0.5">
                            {selectedInspectorProfile.areaId || 'PA-01'} · {selectedInspectorProfile.zoneId || 'Unassigned'}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                          <div className="text-[10px] font-bold text-slate-400">{isAr ? 'نظام الورديات والإجازة الأسبوعية' : 'Shift Schedule & Days Off'}</div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">3 × 8h / day · 2d off / wk</div>
                        </div>
                      </div>

                      {/* Annual Leave Progress Card */}
                      <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/50 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-emerald-900 dark:text-emerald-200">
                            {isAr ? 'ملخص الإجازات السنوية والمرضية' : 'Annual & Sick Leave Balance'}
                          </span>
                          <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                            {hr.annualLeaveBalance} {isAr ? 'يوم متبقي' : 'days remaining'}
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-white dark:bg-slate-800 overflow-hidden border border-emerald-200/70 dark:border-slate-700">
                          <div className="h-full bg-gradient-to-r from-[#0054A6] to-emerald-500 rounded-full" style={{ width: `${leavePct}%` }} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-[10.5px]">
                          <div>
                            <div className="font-mono font-black text-slate-900 dark:text-white">{hr.annualLeaveTotal}d</div>
                            <div className="text-slate-500">{isAr ? 'الاستحقاق السنوي' : 'Entitlement'}</div>
                          </div>
                          <div>
                            <div className="font-mono font-black text-amber-600">{hr.annualLeaveUsed}d</div>
                            <div className="text-slate-500">{isAr ? 'المستخدمة' : 'Used'}</div>
                          </div>
                          <div>
                            <div className="font-mono font-black text-rose-600">{hr.sickLeaveUsed}d</div>
                            <div className="text-slate-500">{isAr ? 'إجازات مرضية' : 'Sick Leave'}</div>
                          </div>
                        </div>
                        <div className="text-[10.5px] text-slate-600 dark:text-slate-300 pt-1 border-t border-emerald-200/60 dark:border-emerald-900/50">
                          {isAr ? 'أقرب إجازة مجدولة:' : 'Next Scheduled Leave:'}{' '}
                          <span className="font-mono font-bold">{hr.nextLeaveDate}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {hrProfileTab === 'missions' && (
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        {isAr ? 'المهام والبعثات المسندة' : 'Assigned Tasks & Missions'} ({selectedInspectorProfile.insTasks?.length || 0})
                      </div>
                      {(selectedInspectorProfile.insTasks || []).length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500 text-center">
                          {isAr ? 'لا توجد مهام مسندة حالياً' : 'No active missions assigned right now.'}
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-60 overflow-y-auto">
                          {(selectedInspectorProfile.insTasks || []).map((t: any) => (
                            <div key={t.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="font-mono font-bold text-[#0054A6] truncate">{t.id}</div>
                                <div className="text-[11px] font-semibold truncate">{isAr ? t.titleAr || t.title : t.title}</div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase shrink-0">
                                {t.stage || t.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
            );
          })()}
        </div>
      )}

      {subTab === 'handovers' && (
        <OperationsSuiteView
          lang={lang}
          zones={state.zones}
          spaces={state.spaces}
          visibleTabs={['fleet']}
          defaultTab="fleet"
          hideHeader
        />
      )}
      {subTab === 'robots' && (
        <RobotsRmsView state={state} lang={lang} onDispatchRobot={onDispatchRobot} />
      )}

      {/* ===================== TAB 2: ANPR PATROL VEHICLES (VEHICLE SPECS + 6-HOUR DRIVER SHIFTS) ===================== */}
      {subTab === 'patrols' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-3.5">
            {patrolUnits.map((unit) => {
              const isSelected = unit.id === selectedPatrol?.id;
              const activeDriver = unit.shifts[unit.activeShiftIdx] || unit.shifts[0];
              const nextDriver = unit.shifts[(unit.activeShiftIdx + 1) % unit.shifts.length];
              const activeBadge = driverStatusStyle(activeDriver.status);
              return (
                <motion.div
                  key={unit.id}
                  whileHover={{ y: -2 }}
                  onClick={() => setSelectedPatrolId(unit.id)}
                  className={`relative overflow-hidden text-start p-4 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#0054A6] ring-2 ring-[#0054A6]/25 shadow-lg'
                      : 'border-slate-200/90 dark:border-slate-800 hover:border-[#0054A6]/50 shadow-xs'
                  } bg-white dark:bg-slate-900`}
                >
                  <img
                    src={mobilePatrolVehicle}
                    alt={unit.model}
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15 dark:opacity-12"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white via-white/92 to-white/50 dark:from-slate-900 dark:via-slate-900/92 dark:to-slate-900/50" />

                  <div className="relative z-10 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex items-center justify-center shrink-0 p-0.5">
                          <img src="/assets/icons/dispatch-patrol-3d.png?v=3" alt={unit.id} className="w-full h-full object-contain" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-sm font-black text-[#0F2942] dark:text-white">{unit.id}</span>
                            <UaeLicensePlate plate={unit.plate} size="sm" />
                          </div>
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
                            {unit.model} · <span className="text-[#0054A6] dark:text-sky-400">{isAr ? unit.vehicleTypeAr : unit.vehicleType}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {unit.cameraRig} · Zone <b className="font-mono">{unit.zoneId}</b>
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                          unit.status === 'patrolling'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40'
                            : unit.status === 'en_route'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {unit.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Current 6-Hour Shift Driver & Next Handover Strip */}
                    <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon3DInspectorFace className="w-8 h-8 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>{isAr ? activeDriver.nameAr : activeDriver.name}</span>
                            <span className="font-mono text-[10px] text-slate-500">({activeDriver.badgeNo})</span>
                            <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${activeBadge.cls}`}>
                              {isAr ? activeBadge.ar : activeBadge.en}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <Clock className="w-3 h-3 text-[#0054A6]" />
                            <span>{activeDriver.shiftLabel}</span>
                            <span>·</span>
                            <span>
                              {isAr ? 'البديل التالي:' : 'Next (6h):'}{' '}
                              <b className="text-slate-700 dark:text-slate-200">{isAr ? nextDriver.nameAr : nextDriver.name}</b>
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleHandoverNextDriver(unit.id);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#0054A6]/10 hover:bg-[#0054A6] text-[#0054A6] hover:text-white dark:text-sky-300 text-[10.5px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        <span>{isAr ? 'تسليم الوردية' : 'Handover 6h Shift'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-[11px] font-mono items-center">
                      <div>
                        <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                          <span>{isAr ? 'الطاقة' : 'Fuel/EV'}</span>
                          <span className="font-bold">{unit.fuelPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#0054A6] to-[#0284C7]" style={{ width: `${unit.fuelPct}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                          <span>ANPR</span>
                          <span className="font-bold">{unit.anprHealthPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${unit.anprHealthPct}%` }} />
                        </div>
                      </div>
                      <div className="text-end font-sans text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400">
                        {unit.scansToday} {isAr ? 'مسحة اليوم' : 'scans today'}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Right Column: 6-Hour Driver Shift Roster + Patrol Mission Command */}
          <div className="lg:col-span-5 space-y-4">
            {/* 4×6-Hour Rotating Driver Roster for Selected Patrol Vehicle */}
            {selectedPatrol && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon3DInspectorFace className="w-7 h-7" />
                    <div>
                      <div className="text-xs font-extrabold text-[#0F2942] dark:text-white">
                        {pickLang(lang, {
                          en: `${selectedPatrol.id} · 6-Hour Driver Shift Rotation`,
                          ar: `${selectedPatrol.id} · جدول مناوبات السائقين (كل 6 ساعات)`,
                        })}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {selectedPatrol.plate} · {isAr ? selectedPatrol.vehicleTypeAr : selectedPatrol.vehicleType}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleHandoverNextDriver(selectedPatrol.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    <span>{isAr ? 'تبديل الوردية' : 'Rotate Shift'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {selectedPatrol.shifts.map((drv, idx) => {
                    const isCurrent = idx === selectedPatrol.activeShiftIdx;
                    const badge = driverStatusStyle(drv.status);
                    return (
                      <div
                        key={drv.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                          isCurrent
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon3DInspectorFace className="w-7 h-7 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 dark:text-white truncate">
                              {isAr ? drv.nameAr : drv.name}{' '}
                              <span className="font-mono text-[10px] text-slate-500">· {drv.badgeNo}</span>
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500">
                              {drv.shiftLabel} {isCurrent && (isAr ? '· الوردية الحالية' : '· Current Shift')}
                            </div>
                          </div>
                        </div>
                        <select
                          value={drv.status}
                          onChange={(e) => handleDriverStatusChange(selectedPatrol.id, idx, e.target.value as DriverDutyStatus)}
                          className={`h-7 px-2 rounded-lg text-[10px] font-extrabold cursor-pointer outline-none ${badge.cls}`}
                        >
                          <option value="active" className="bg-white text-slate-900">{isAr ? 'نشط' : 'Active'}</option>
                          <option value="on_break" className="bg-white text-slate-900">{isAr ? 'استراحة' : 'On Break'}</option>
                          <option value="standby" className="bg-white text-slate-900">{isAr ? 'احتياط / التالي' : 'Standby / Next'}</option>
                          <option value="off_work" className="bg-white text-slate-900">{isAr ? 'خارج الدوام' : 'Off Work'}</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Patrol Mission Command Panel */}
            <form
              onSubmit={handleDispatchPatrol}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
                <Navigation className="w-4 h-4 text-[#0054A6]" />
                <span>{pickLang(lang, { en: 'Patrol Mission Command', ar: 'توجيه دورية المسح الذكي' })}</span>
              </div>
              <div className="space-y-2 text-xs">
                <select
                  value={patrolMission}
                  onChange={(e) => setPatrolMission(e.target.value as any)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  <option value="sweep">{isAr ? 'مسح ANPR + QR شامل للمنطقة' : 'Zone ANPR + QR Patrol Sweep'}</option>
                  <option value="reinspect">{isAr ? 'مرور ثانٍ بعد انتهاء فترة السماح' : '2nd-Pass Grace Expiry Verification'}</option>
                  <option value="standby">{isAr ? 'العودة لنقطة التمركز' : 'Return to Staging Base'}</option>
                </select>
                <select
                  value={patrolTargetZone}
                  onChange={(e) => setPatrolTargetZone(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  {state.zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#0F2942] via-[#0054A6] to-[#0284C7] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{pickLang(lang, { en: `Dispatch ${selectedPatrol?.id}`, ar: `توجيه ${selectedPatrol?.id}` })}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================== TAB 2B: TOWING VEHICLES FLEET (RMS STYLE + DIRECT DISPATCH) ===================== */}
      {subTab === 'towing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {towingFleet.map((truck) => {
              const isSelected = truck.id === selectedTowId;
              const isAvail = truck.status === 'available';
              return (
                <motion.button
                  key={truck.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedTowId(truck.id)}
                  className={`text-start p-4 rounded-2xl border transition-all cursor-pointer space-y-3 bg-white dark:bg-slate-900 ${
                    isSelected
                      ? 'border-amber-500 ring-2 ring-amber-500/25 shadow-lg'
                      : 'border-slate-200/90 dark:border-slate-800 hover:border-amber-400/60 shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 flex items-center justify-center shrink-0">
                        <Icon3DTowingTruck className="w-8 h-8" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-sm font-black text-[#0F2942] dark:text-white">{truck.id}</span>
                          <UaeLicensePlate plate={truck.plate} size="sm" />
                        </div>
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate mt-0.5">
                          {isAr ? truck.nameAr : truck.name}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                        isAvail
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40'
                      }`}
                    >
                      {isAvail ? (isAr ? 'متاح' : 'Available') : isAr ? 'في مهمة' : 'Dispatched'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {isAr ? truck.driverNameAr : truck.driverName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0054A6] dark:text-sky-400">
                        <Phone className="w-3 h-3" />
                        {truck.phone}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{truck.baseZone}</div>
                  </div>

                  {truck.activeRequestId && (
                    <div className="text-[11px] font-mono font-extrabold text-amber-700 dark:text-amber-400">
                      {isAr ? 'المهمة النشطة:' : 'Active Order:'} {truck.activeRequestId}
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Towing Vehicle Dispatch Panel */}
          <form
            onSubmit={handleDispatchTowingUnit}
            className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
              <Truck className="w-4 h-4 text-amber-600" />
              <span>{pickLang(lang, { en: 'Dispatch Towing Vehicle', ar: 'توجيه مركبة القطر والونش' })}</span>
            </div>
            <div className="space-y-2.5 text-xs">
              <select
                value={towServiceKey}
                onChange={(e) => setTowServiceKey(e.target.value as any)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                <option value="towing">{isAr ? 'قطر وونش مركبة' : 'Flatbed Towing & Recovery'}</option>
                <option value="battery">{isAr ? 'شحن البطارية' : 'Battery Jump-Start'}</option>
                <option value="tire">{isAr ? 'تبديل إطار' : 'Flat Tire Change'}</option>
                <option value="fuel">{isAr ? 'تزويد وقود' : 'Emergency Fuel'}</option>
                <option value="lockout">{isAr ? 'فتح المركبة' : 'Lockout Unlock'}</option>
              </select>
              <select
                value={towTargetZone}
                onChange={(e) => setTowTargetZone(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                {state.zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={towPlate}
                onChange={(e) => setTowPlate(e.target.value)}
                placeholder={isAr ? 'رقم لوحة المركبة المستهدفة (مثال: AD 12 45891)' : 'Target Vehicle Plate (e.g. AD 12 45891)'}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
              />
              <input
                type="text"
                value={towNote}
                onChange={(e) => setTowNote(e.target.value)}
                placeholder={isAr ? 'ملاحظة التوجيه (اختياري)...' : 'Dispatch note (optional)...'}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{pickLang(lang, { en: `Dispatch ${selectedTowId} Now`, ar: `توجيه ${selectedTowId} الآن` })}</span>
            </button>
          </form>
        </div>
      )}

      {/* ===================== TAB 3: AERIAL DRONES (RMS STYLE) ===================== */}
      {subTab === 'drones' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {droneUnits.map((drone) => {
              const isSelected = drone.id === selectedDrone?.id;
              return (
                <div
                  key={drone.id}
                  className={`p-[1.5px] rounded-[17.5px] transition-all shadow-2xs ${
                    isSelected
                      ? 'bg-gradient-to-br from-indigo-500 via-violet-400 to-sky-500 shadow-indigo-500/20'
                      : 'bg-gradient-to-br from-slate-200/90 via-white/95 to-indigo-200/75 dark:from-slate-700/85 dark:via-slate-800/70 dark:to-indigo-600/35 hover:from-indigo-400/75 hover:to-violet-400/75'
                  }`}
                >
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedDroneId(drone.id)}
                  className="group relative overflow-hidden w-full h-full text-start p-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 transition-all cursor-pointer"
                >
                  {/* Drone Photo Fading Top-Right -> Bottom-Left (same concept as Robot RMS cards) */}
                  <img
                    src="/assets/icons/drone-card-photo.jpg"
                    alt={drone.id}
                    className="absolute inset-0 w-full h-full object-cover object-right-top opacity-[0.81] transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    className="absolute inset-0 dark:hidden"
                    style={{
                      background:
                        'linear-gradient(225deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.58) 38%, rgba(255,255,255,0.93) 70%, rgba(255,255,255,0.98) 100%)',
                    }}
                  />
                  <div
                    className="hidden dark:block absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(225deg, rgba(15,23,42,0.14) 0%, rgba(15,23,42,0.72) 40%, rgba(15,23,42,0.95) 72%, rgba(15,23,42,0.99) 100%)',
                    }}
                  />

                  <div className="relative z-10 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-indigo-500/15 backdrop-blur-md border border-indigo-400/35 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                          <Radar className={`w-5 h-5 ${drone.status === 'airborne' ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-sm font-black text-[#0F2942] dark:text-white">{drone.id}</div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 truncate">{drone.model}</div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase whitespace-nowrap ${
                            drone.status === 'airborne'
                              ? 'bg-indigo-600 text-white'
                              : drone.status === 'charging'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-300/60'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60'
                          }`}
                        >
                          {drone.status}
                        </span>
                        <div className="px-1.5 py-0.5 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-indigo-400/45 backdrop-blur-md shadow-2xs flex items-center justify-center">
                          <img
                            src="/assets/icons/dispatch-drone-3d.png"
                            alt={`${drone.id} Drone Logo`}
                            className="w-8 h-6 object-contain drop-shadow-[0_2px_4px_rgba(15,41,66,0.22)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 max-w-[82%]">{drone.currentTask}</div>

                    <div className="grid grid-cols-2 gap-3 text-[11px] font-mono max-w-[88%]">
                      <div>
                        <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                          <span>{isAr ? 'البطارية' : 'Flight Bat'}</span>
                          <span className="font-bold">{drone.batteryPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${drone.batteryPct}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                          <span>{isAr ? 'اتصال 5G' : '5G Link'}</span>
                          <span className="font-bold">{drone.linkQualityPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${drone.linkQualityPct}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                      <span>Zone: {drone.zoneId}</span>
                      <span>ALT: {drone.altitudeM}m AGL</span>
                    </div>
                  </div>
                </motion.button>
                </div>
              );
            })}
          </div>

          {/* Aerial Drone Flight Command Panel */}
          <form
            onSubmit={handleDispatchDrone}
            className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F2942] dark:text-white">
              <Radio className="w-4 h-4 text-indigo-600" />
              <span>{pickLang(lang, { en: 'Drone Flight Command', ar: 'التحكم بمهام الدرونز' })}</span>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800 text-xs">
              <div className="font-mono font-black text-indigo-700 dark:text-indigo-300">{selectedDrone?.id}</div>
              <div className="text-slate-500 mt-0.5">{selectedDrone?.model}</div>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-600 dark:text-slate-300">{isAr ? 'مهمة الطيران' : 'Flight Mission'}</label>
              <select
                value={droneMission}
                onChange={(e) => setDroneMission(e.target.value as any)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                <option value="aerial_sweep">{isAr ? 'مسح جوي شامل للإشغال (42م)' : 'Launch Aerial Occupancy Sweep (42m)'}</option>
                <option value="spot_verify">{isAr ? 'تحقق جوي مباشر لمخالفة (24م)' : 'Spot Visual Verification Hover (24m)'}</option>
                <option value="rth">{isAr ? 'العودة التلقائية لمنصة الشحن (RTH)' : 'Return to Nest Pad & Charge (RTH)'}</option>
              </select>
              <label className="block font-bold text-slate-600 dark:text-slate-300 pt-1">{isAr ? 'المنطقة المستهدفة' : 'Target Zone'}</label>
              <select
                value={droneTargetZone}
                onChange={(e) => setDroneTargetZone(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                {state.zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{pickLang(lang, { en: 'Execute Drone Command', ar: 'تنفيذ أمر الدرون' })}</span>
            </button>
          </form>
        </div>
      )}

      {/* ===================== TAB 4: CODED FIELD ASSETS REGISTRY ===================== */}
      {subTab === 'registry' && (
        <div className="space-y-3.5">
          {/* Action Toolbar: Add Single Asset + Import Excel/CSV + Download Template */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreate((v) => !v)}
                className="h-9 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{pickLang(lang, { en: 'Add Asset', ar: 'إضافة أصل' })}</span>
              </button>
              <label className="h-9 px-3.5 rounded-xl bg-[#0054A6] hover:bg-[#004488] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{importingCsv ? (isAr ? 'جاري الاستيراد...' : 'Importing...') : pickLang(lang, { en: 'Import Excel / CSV', ar: 'استيراد إكسل / CSV' })}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleImportCsvFile(f);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#0054A6] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0054A6]" />
                <span>{pickLang(lang, { en: 'CSV Template', ar: 'نموذج CSV' })}</span>
              </button>
            </div>
            <span className="text-[11px] font-mono font-bold text-slate-500">
              {assets.length} {pickLang(lang, { en: 'assets registered', ar: 'أصل مسجل' })}
            </span>
          </div>

          {showCreate && (
            <form onSubmit={handleCreateAsset} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border-2 border-teal-500/35 shadow-sm space-y-3">
              <div className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
                {pickLang(lang, { en: 'Register & Code New Parking Asset', ar: 'تعريف وترقيم أصل موقف جديد' })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select value={newType} onChange={(e) => setNewType(e.target.value)} className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                  {assetTypes.map((t) => (
                    <option key={t.id} value={t.id}>{isAr ? t.ar : t.en}</option>
                  ))}
                </select>
                <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={isAr ? 'اسم الأصل' : 'Asset Name / Description'} className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={newZone} onChange={(e) => setNewZone(e.target.value)} placeholder="Zone" className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono" />
                  <input type="text" value={newBay} onChange={(e) => setNewBay(e.target.value)} placeholder="Bay" className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 text-xs font-bold text-slate-500 cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-extrabold cursor-pointer">{isAr ? 'حفظ الأصل' : 'Save Coded Asset'}</button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {assets.map((a) => (
              <motion.div
                key={a.id}
                whileHover={{ y: -2 }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col"
              >
                {/* Asset Photo Banner + Quick Attach Photo */}
                <div className="relative h-36 bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center overflow-hidden">
                  {a.photoUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAssetPhoto({
                          url: a.photoUrl!,
                          label: `${a.code} · ${isAr ? a.nameAr : a.name} (${a.condition.replace(/_/g, ' ')})`,
                        })
                      }
                      className="w-full h-full cursor-zoom-in focus:outline-none group"
                      title={pickLang(lang, { en: 'Click to view full photo', ar: 'اضغط لعرض الصورة كاملة' })}
                    >
                      <img
                        src={a.photoUrl}
                        alt={a.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </button>
                  ) : (
                    <div className="text-center text-slate-400">
                      <Camera className="w-6 h-6 mx-auto mb-1 opacity-60" />
                      <span className="text-[10px] font-bold">{isAr ? 'لا توجد صورة' : 'No asset photo'}</span>
                    </div>
                  )}
                  <span className="absolute top-2 start-2 px-2 py-0.5 rounded-lg bg-slate-900/90 text-white font-mono text-[10.5px] font-extrabold shadow-xs">
                    {a.code}
                  </span>
                  <label className="absolute bottom-2 end-2 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-900/95 hover:bg-[#0054A6] hover:text-white text-slate-800 dark:text-slate-100 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-xs transition-colors">
                    <Camera className="w-3 h-3" />
                    <span>{a.photoUrl ? (isAr ? 'تغيير' : 'Photo') : (isAr ? 'إرفاق صورة' : 'Attach Photo')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleUploadAssetPhoto(a.id, f);
                      }}
                    />
                  </label>
                </div>

                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col">
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                      {isAr ? a.nameAr : a.name}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 font-mono">
                      <span className="truncate">
                        {a.zoneId} {a.bayCode ? `· ${a.bayCode}` : ''} · {a.assetType.replace(/_/g, ' ')}
                      </span>
                      {(() => {
                        const z = state.zones.find((zn) => zn.id === a.zoneId || zn.code === a.zoneId);
                        const sp = state.spaces.find((s) => s.zoneId === (z?.id || a.zoneId) && (s.code === a.bayCode || s.id === a.bayCode));
                        const lat = sp?.lat ?? z?.lat;
                        const lng = sp?.lng ?? z?.lng;
                        return typeof lat === 'number' && typeof lng === 'number' ? (
                          <a
                            href={`https://www.google.com/maps?q=${lat},${lng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 inline-flex items-center gap-1 font-sans font-bold text-[#0054A6] dark:text-sky-400 hover:underline"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>{isAr ? 'خريطة' : 'Map'}</span>
                          </a>
                        ) : null;
                      })()}
                    </div>
                    {a.locationNote && <div className="text-[10.5px] text-slate-400 truncate">{a.locationNote}</div>}
                  </div>

                  {/* Direct Condition Selector */}
                  <div className="flex items-center gap-2 mt-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                    <select
                      value={a.condition}
                      onChange={(e) => void handleChangeAssetCondition(a.id, e.target.value as AssetItem['condition'])}
                      className={`h-8 flex-1 px-2 rounded-lg text-[10.5px] font-extrabold cursor-pointer outline-none border ${
                        a.condition === 'operational'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : a.condition === 'damaged' || a.condition === 'broken' || a.condition === 'issue_reported'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                            : a.condition === 'offline' || a.condition === 'under_maintenance'
                              ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                              : 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                      }`}
                    >
                      <option value="operational">{isAr ? 'يعمل بشكل سليم' : 'Operational'}</option>
                      <option value="damaged">{isAr ? 'متضرر' : 'Damaged'}</option>
                      <option value="broken">{isAr ? 'معطل / مكسور' : 'Broken'}</option>
                      <option value="offline">{isAr ? 'غير متصل' : 'Offline'}</option>
                      <option value="issue_reported">{isAr ? 'بلاغ عطل' : 'Issue Reported'}</option>
                      <option value="under_maintenance">{isAr ? 'تحت الصيانة' : 'Under Maintenance'}</option>
                      <option value="pending_verification">{isAr ? 'بانتظار التحقق' : 'Pending Verification'}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setAssignAssetTarget(a)}
                      className="h-8 px-2.5 rounded-lg bg-[#0F2942] hover:bg-[#0054A6] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      <span>{isAr ? 'توجيه فحص' : 'Assign Task'}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Reuse Unified Assign Task Popup directly from any Asset Card */}
          <AdminTaskAssignModal
            open={Boolean(assignAssetTarget)}
            onClose={() => setAssignAssetTarget(null)}
            state={state}
            lang={lang}
            initialTaskKey="camera_sensor_check"
            initialRegisteredAssetId={assignAssetTarget?.id}
            initialAsset={
              assignAssetTarget
                ? {
                    kind: 'inspector',
                    id: state.fieldInspectors?.[0]?.id || 'INS-01',
                    name: assignAssetTarget.name,
                    zoneId: assignAssetTarget.zoneId,
                    spaceId: assignAssetTarget.bayCode,
                  }
                : null
            }
            onAssigned={(msg) => onToast?.('ok', msg)}
          />

          {/* Full-Screen Asset Photo Lightbox Modal */}
          {previewAssetPhoto && (
            <div
              className="fixed inset-0 z-[1550] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setPreviewAssetPhoto(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-4xl w-full rounded-2xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-900/95 border-b border-white/10 flex items-center justify-between gap-2 text-white">
                  <span className="text-xs font-extrabold font-mono truncate">{previewAssetPhoto.label}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewAssetPhoto(null)}
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    aria-label="Close photo preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-2 bg-slate-950 flex items-center justify-center">
                  <img
                    src={previewAssetPhoto.url}
                    alt={previewAssetPhoto.label}
                    className="max-h-[82dvh] w-auto object-contain rounded-xl"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== TAB 5: ASSET MAINTENANCE LIFECYCLE REPORTS ===================== */}
      {subTab === 'reports' && (
        reports.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200/80 dark:border-slate-800 text-center space-y-2 text-slate-500">
            <ShieldCheck className="w-12 h-12 mx-auto text-emerald-500/70" />
            <div className="text-sm font-extrabold text-slate-700 dark:text-slate-300">
              {pickLang(lang, { en: 'No open asset defect reports.', ar: 'لا توجد بلاغات أعطال أصول حالياً.' })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {reports.map((r) => (
              <div key={r.id} className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black">{r.id}</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-extrabold">{r.assetCode}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    r.stage === 'reported' ? 'bg-rose-600 text-white'
                    : r.stage === 'assigned_to_entity' ? 'bg-amber-500 text-white'
                    : r.stage === 'pending_verification' ? 'bg-[#0054A6] text-white'
                    : 'bg-emerald-600 text-white'
                  }`}>
                    {r.stage.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="text-xs">
                  <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{r.issueTitle}</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{r.assetName} · {r.zoneId} · {r.reportedBy}</div>
                </div>

                {r.beforePhotos.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {r.beforePhotos.map((src, i) => (
                      <img key={i} src={src} alt={`Before ${i + 1}`} className="w-20 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0" />
                    ))}
                  </div>
                )}

                {r.stage === 'reported' && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="text-[11px] font-extrabold text-[#0054A6] dark:text-sky-400 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, { en: 'Assign to Responsible Entity', ar: 'إسناد للجهة المعنية' })}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select value={selectedEntityByRep[r.id] || entities[0]?.id || ''} onChange={(e) => setSelectedEntityByRep((p) => ({ ...p, [r.id]: e.target.value }))} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold">
                        {entities.map((ent) => (
                          <option key={ent.id} value={ent.id}>{isAr ? ent.ar : ent.en}</option>
                        ))}
                      </select>
                      <input type="text" value={entityNoteByRep[r.id] || ''} onChange={(e) => setEntityNoteByRep((p) => ({ ...p, [r.id]: e.target.value }))} placeholder={isAr ? 'ملاحظة للجهة...' : 'Entity note...'} className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
                    </div>
                    <button type="button" disabled={busy} onClick={() => void handleAssignEntity(r.id)} className="px-4 py-1.5 rounded-xl bg-[#0054A6] text-white text-xs font-extrabold cursor-pointer">
                      {isAr ? 'إسناد للجهة' : 'Assign Entity'}
                    </button>
                  </div>
                )}

                {r.stage === 'assigned_to_entity' && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                    <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      {isAr ? 'مسند إلى:' : 'Assigned:'} <b>{isAr ? r.assignedEntityAr || r.assignedEntity : r.assignedEntity}</b>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input type="text" value={fixSummaryByRep[r.id] || ''} onChange={(e) => setFixSummaryByRep((p) => ({ ...p, [r.id]: e.target.value }))} placeholder={isAr ? 'ملخص الإصلاح...' : 'Fix summary...'} className="flex-1 min-w-[160px] h-9 px-3 rounded-xl border border-amber-300 bg-white dark:bg-slate-900 text-xs" />
                      <button type="button" disabled={busy} onClick={() => void handleMarkFixed(r.id)} className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {isAr ? 'تم الإصلاح ← تحقق المفتش' : 'Mark Fixed → Verify'}
                      </button>
                    </div>
                  </div>
                )}

                {r.stage === 'pending_verification' && (
                  <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 text-xs font-bold text-[#0054A6] dark:text-sky-300">
                    {isAr ? 'بانتظار تحقق المفتش الميداني وإشعار العمليات.' : 'Awaiting Field Inspector on-site verification & closure.'}
                  </div>
                )}

                {r.stage === 'verified_closed' && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    ✓ {isAr ? 'تم التحقق والإغلاق بواسطة' : 'Verified & Closed by'} {r.verifiedBy}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
