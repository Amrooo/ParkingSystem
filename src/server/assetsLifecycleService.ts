import fs from 'fs';
import path from 'path';
import type { Express, RequestHandler } from 'express';

export type ParkingAssetType =
  | 'signage'
  | 'anpr_camera'
  | 'bay_sensor'
  | 'payment_kiosk'
  | 'ev_charger'
  | 'barrier_gate'
  | 'road_marking'
  | 'lighting';

export type ParkingAssetCondition =
  | 'operational'
  | 'damaged'
  | 'broken'
  | 'offline'
  | 'issue_reported'
  | 'under_maintenance'
  | 'pending_verification';

export type AssetReportStage =
  | 'reported'
  | 'assigned_to_entity'
  | 'pending_verification'
  | 'verified_closed';

export interface ParkingAssetRecord {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  assetType: ParkingAssetType;
  zoneId: string;
  bayCode?: string;
  locationNote?: string;
  photoUrl?: string;
  condition: ParkingAssetCondition;
  installedAt: string;
  updatedAt: string;
}

export interface ParkingAssetReport {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetType: ParkingAssetType;
  zoneId: string;
  bayCode?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  issueTitle: string;
  issueDescription: string;
  reportedBy: string;
  reportedByEmail?: string;
  reportedAt: string;
  beforePhotos: string[];
  stage: AssetReportStage;
  assignedEntity?: string | null;
  assignedEntityAr?: string | null;
  assignedBy?: string | null;
  assignedAt?: string | null;
  entityNote?: string | null;
  fixSummary?: string | null;
  fixedAt?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  verificationNote?: string | null;
  verificationPhotos: string[];
  updatedAt: string;
}

export const ASSET_TYPES: Array<{ id: ParkingAssetType; en: string; ar: string; prefix: string }> = [
  { id: 'signage', en: 'Regulatory Signage', ar: 'لوحة إرشادية / تنظيمية', prefix: 'AST-SIGN' },
  { id: 'anpr_camera', en: 'ANPR Camera', ar: 'كاميرا قراءة اللوحات ANPR', prefix: 'AST-CAM' },
  { id: 'bay_sensor', en: 'Ground Bay Sensor', ar: 'مستشعر موقف أرضي', prefix: 'AST-SEN' },
  { id: 'payment_kiosk', en: 'Payment Meter / Kiosk', ar: 'جهاز دفع تذاكر المواقف', prefix: 'AST-MTR' },
  { id: 'ev_charger', en: 'EV Charging Unit', ar: 'شاحن مركبات كهربائية', prefix: 'AST-EV' },
  { id: 'barrier_gate', en: 'Entry / Exit Barrier', ar: 'بوابة وحاجز ذكي', prefix: 'AST-BAR' },
  { id: 'road_marking', en: 'Bay Paint & Curb Marking', ar: 'تخطيط المواقف والأرصفة', prefix: 'AST-MRK' },
  { id: 'lighting', en: 'Zone Lighting Pole', ar: 'عمود إنارة المواقف', prefix: 'AST-LGT' },
];

export const RESPONSIBLE_ENTITIES: Array<{ id: string; en: string; ar: string }> = [
  { id: 'ENT-SIGN-ELEC', en: 'Signage & Electrical Maintenance Dept', ar: 'إدارة صيانة اللوحات والكهرباء' },
  { id: 'ENT-SMART-TECH', en: 'Smart Sensors & ANPR Technical Team', ar: 'فريق الأنظمة الذكية والكاميرات والمستشعرات' },
  { id: 'ENT-CIVIL-MRK', en: 'Civil Works & Road Markings Contractor', ar: 'مقاول الأعمال المدنية وتخطيط الطرق' },
  { id: 'ENT-MUNI-MAINT', en: 'Municipality Public Assets Maintenance', ar: 'صيانة الأصول العامة بالبلدية' },
  { id: 'ENT-EV-VENDOR', en: 'EV Charging Infrastructure Partner', ar: 'شريك صيانة شواحن المركبات الكهربائية' },
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ASSETS_FILE = path.resolve(DATA_DIR, 'parking-assets.json');

const SEED_ASSETS: ParkingAssetRecord[] = [
  {
    id: 'ASSET-1',
    code: 'AST-SIGN-001',
    name: 'Paid Parking Tariff Sign — North Entry',
    nameAr: 'لوحة تعرفة المواقف — المدخل الشمالي',
    assetType: 'signage',
    zoneId: 'PZ_A1',
    bayCode: 'PU_1',
    locationNote: 'Main street curb entrance',
    condition: 'operational',
    installedAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'ASSET-2',
    code: 'AST-CAM-002',
    name: 'Overhead ANPR Gantry Camera #1',
    nameAr: 'كاميرا قراءة اللوحات العلوية رقم 1',
    assetType: 'anpr_camera',
    zoneId: 'PZ_A1',
    bayCode: 'PU_2',
    locationNote: 'Pole 2 facing PU_1..PU_5',
    condition: 'operational',
    installedAt: '2026-01-12T08:00:00.000Z',
    updatedAt: '2026-01-12T08:00:00.000Z',
  },
  {
    id: 'ASSET-3',
    code: 'AST-SEN-003',
    name: 'Ultrasonic Ground Sensor — Bay PU_3',
    nameAr: 'مستشعر الإشغال الأرضي — موقف PU_3',
    assetType: 'bay_sensor',
    zoneId: 'PZ_A1',
    bayCode: 'PU_3',
    locationNote: 'Center asphalt mount',
    condition: 'operational',
    installedAt: '2026-01-15T08:00:00.000Z',
    updatedAt: '2026-01-15T08:00:00.000Z',
  },
  {
    id: 'ASSET-4',
    code: 'AST-MTR-004',
    name: 'Solar Parking Payment Kiosk K-04',
    nameAr: 'جهاز دفع تذاكر المواقف بالطاقة الشمسية K-04',
    assetType: 'payment_kiosk',
    zoneId: 'PZ_A1',
    bayCode: 'PU_5',
    locationNote: 'Sidewalk plaza next to pedestrian crossing',
    condition: 'operational',
    installedAt: '2026-01-18T08:00:00.000Z',
    updatedAt: '2026-01-18T08:00:00.000Z',
  },
  {
    id: 'ASSET-5',
    code: 'AST-EV-005',
    name: 'Fast EV Charger Pedestal 22kW',
    nameAr: 'وحدة شحن مركبات كهربائية 22 كيلوواط',
    assetType: 'ev_charger',
    zoneId: 'PZ_A1',
    bayCode: 'DP_1',
    locationNote: 'EV dedicated bays',
    condition: 'operational',
    installedAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-01T08:00:00.000Z',
  },
];

let parkingAssets: ParkingAssetRecord[] = [...SEED_ASSETS];
let assetReports: ParkingAssetReport[] = [];

function loadAssetsStore(): void {
  try {
    if (fs.existsSync(ASSETS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ASSETS_FILE, 'utf8'));
      if (Array.isArray(parsed?.assets) && parsed.assets.length > 0) parkingAssets = parsed.assets;
      if (Array.isArray(parsed?.reports)) assetReports = parsed.reports;
    }
  } catch {
    // keep defaults
  }
}

function saveAssetsStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ASSETS_FILE, JSON.stringify({ assets: parkingAssets, reports: assetReports }, null, 2));
  } catch {
    // non-blocking
  }
}

export function registerAssetsLifecycleRoutes(
  app: Express,
  deps: {
    requireRoles: (...roles: Array<'admin' | 'ops' | 'owner' | 'inspector' | 'driver' | 'towing_manager'>) => RequestHandler;
    emitPortalNotification: (p: any) => void;
    broadcastState: () => void;
  }
): void {
  loadAssetsStore();

  // List all coded parking assets, maintenance reports, asset types, and responsible entities
  app.get('/api/assets', deps.requireRoles('admin', 'ops', 'owner', 'inspector'), (_req, res) => {
    res.json({
      ok: true,
      assets: parkingAssets,
      reports: assetReports,
      assetTypes: ASSET_TYPES,
      entities: RESPONSIBLE_ENTITIES,
    });
  });

  // Step 1 (Admin / Ops): Define & code a new parking asset
  app.post('/api/assets', deps.requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const { code, name, nameAr, assetType = 'signage', zoneId = 'PZ_A1', bayCode, locationNote } = (req.body || {}) as Record<string, any>;
    const typeMeta = ASSET_TYPES.find((t) => t.id === assetType) || ASSET_TYPES[0];
    const cleanName = String(name || '').trim();
    if (!cleanName) return res.status(400).json({ ok: false, error: 'Asset name is required.' });
    const nextNum = String(parkingAssets.length + 1).padStart(3, '0');
    const cleanCode = String(code || `${typeMeta.prefix}-${nextNum}`).trim().toUpperCase();
    if (parkingAssets.some((a) => a.code.toUpperCase() === cleanCode)) {
      return res.status(409).json({ ok: false, error: `Asset code ${cleanCode} already exists.` });
    }
    const now = new Date().toISOString();
    const record: ParkingAssetRecord = {
      id: `ASSET-${Date.now().toString().slice(-6)}`,
      code: cleanCode,
      name: cleanName.slice(0, 140),
      nameAr: String(nameAr || cleanName).trim().slice(0, 140),
      assetType: typeMeta.id,
      zoneId: String(zoneId || 'PZ_A1').trim(),
      bayCode: bayCode ? String(bayCode).trim() : undefined,
      locationNote: locationNote ? String(locationNote).trim().slice(0, 180) : undefined,
      condition: 'operational',
      installedAt: now,
      updatedAt: now,
    };
    parkingAssets.unshift(record);
    saveAssetsStore();
    deps.broadcastState();
    res.status(201).json({ ok: true, asset: record });
  });

  // Bulk Excel/CSV import of parking assets
  app.post('/api/assets/import', deps.requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const rows = Array.isArray(req.body?.assets) ? (req.body.assets as Array<Record<string, any>>) : [];
    if (rows.length === 0) {
      return res.status(400).json({ ok: false, error: 'No asset rows provided for import.' });
    }
    const now = new Date().toISOString();
    const created: ParkingAssetRecord[] = [];
    let skipped = 0;

    for (const row of rows.slice(0, 500)) {
      const rawName = String(row.name || row.assetName || row.title || '').trim();
      if (!rawName) {
        skipped++;
        continue;
      }
      const rawType = String(row.assetType || row.type || 'signage').trim().toLowerCase();
      const typeMeta =
        ASSET_TYPES.find((t) => t.id === rawType || t.en.toLowerCase().includes(rawType) || t.prefix.toLowerCase().includes(rawType)) ||
        ASSET_TYPES[0];
      const nextNum = String(parkingAssets.length + created.length + 1).padStart(3, '0');
      const cleanCode = String(row.code || row.assetCode || `${typeMeta.prefix}-${nextNum}`)
        .trim()
        .toUpperCase();
      if (parkingAssets.some((a) => a.code.toUpperCase() === cleanCode)) {
        skipped++;
        continue;
      }
      const validConds: ParkingAssetCondition[] = [
        'operational',
        'damaged',
        'broken',
        'offline',
        'issue_reported',
        'under_maintenance',
        'pending_verification',
      ];
      const rawCond = String(row.condition || row.status || 'operational').trim().toLowerCase().replace(/\s+/g, '_') as ParkingAssetCondition;
      const cond: ParkingAssetCondition = validConds.includes(rawCond) ? rawCond : 'operational';

      const rec: ParkingAssetRecord = {
        id: `ASSET-${Date.now().toString().slice(-6)}-${created.length}`,
        code: cleanCode,
        name: rawName.slice(0, 140),
        nameAr: String(row.nameAr || rawName).trim().slice(0, 140),
        assetType: typeMeta.id,
        zoneId: String(row.zoneId || row.zone || row.location || 'PZ_A1').trim(),
        bayCode: row.bayCode || row.bay ? String(row.bayCode || row.bay).trim() : undefined,
        locationNote: row.locationNote || row.location ? String(row.locationNote || row.location).trim().slice(0, 180) : undefined,
        photoUrl: typeof row.photoUrl === 'string' && row.photoUrl.startsWith('data:image/') ? row.photoUrl : undefined,
        condition: cond,
        installedAt: now,
        updatedAt: now,
      };
      parkingAssets.unshift(rec);
      created.push(rec);
    }

    saveAssetsStore();
    deps.broadcastState();
    res.status(201).json({ ok: true, importedCount: created.length, skippedCount: skipped, assets: created });
  });

  // Attach / update asset photo
  app.post('/api/assets/:id/photo', deps.requireRoles('admin', 'ops', 'owner', 'inspector'), (req, res) => {
    const asset = parkingAssets.find((a) => a.id === req.params.id || a.code === req.params.id);
    if (!asset) return res.status(404).json({ ok: false, error: 'Asset not found.' });
    const photoUrl = typeof req.body?.photoUrl === 'string' ? req.body.photoUrl : '';
    if (!photoUrl || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(photoUrl)) {
      return res.status(400).json({ ok: false, error: 'Valid image data URL required.' });
    }
    asset.photoUrl = photoUrl;
    asset.updatedAt = new Date().toISOString();
    saveAssetsStore();
    deps.broadcastState();
    res.json({ ok: true, asset });
  });

  // Update asset condition directly (operational, damaged, broken, offline, under_maintenance, etc.)
  app.post('/api/assets/:id/condition', deps.requireRoles('admin', 'ops', 'owner', 'inspector'), (req, res) => {
    const asset = parkingAssets.find((a) => a.id === req.params.id || a.code === req.params.id);
    if (!asset) return res.status(404).json({ ok: false, error: 'Asset not found.' });
    const validConds: ParkingAssetCondition[] = [
      'operational',
      'damaged',
      'broken',
      'offline',
      'issue_reported',
      'under_maintenance',
      'pending_verification',
    ];
    const nextCond = String(req.body?.condition || '').trim().toLowerCase() as ParkingAssetCondition;
    if (!validConds.includes(nextCond)) {
      return res.status(400).json({ ok: false, error: 'Invalid asset condition.' });
    }
    asset.condition = nextCond;
    if (typeof req.body?.photoUrl === 'string' && req.body.photoUrl.startsWith('data:image/')) {
      asset.photoUrl = req.body.photoUrl;
    }
    asset.updatedAt = new Date().toISOString();
    saveAssetsStore();
    deps.broadcastState();
    res.json({ ok: true, asset });
  });

  // Step 2 (Inspector): Report an asset condition/issue with multiple photos -> sends to Operations
  app.post('/api/assets/reports', deps.requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser;
    const { assetId, severity = 'medium', issueTitle, issueDescription, photos } = (req.body || {}) as Record<string, any>;
    const asset = parkingAssets.find((a) => a.id === assetId || a.code === assetId);
    if (!asset) return res.status(404).json({ ok: false, error: 'Parking asset not found.' });
    const cleanTitle = String(issueTitle || '').trim();
    if (!cleanTitle) return res.status(400).json({ ok: false, error: 'Issue title is required.' });

    const validPhotos = Array.isArray(photos)
      ? photos.filter((p: unknown): p is string => typeof p === 'string' && p.startsWith('data:image/')).slice(0, 5)
      : [];
    const now = new Date().toISOString();
    const report: ParkingAssetReport = {
      id: `ASR-${Date.now().toString().slice(-6)}`,
      assetId: asset.id,
      assetCode: asset.code,
      assetName: asset.name,
      assetType: asset.assetType,
      zoneId: asset.zoneId,
      bayCode: asset.bayCode,
      severity: ['low', 'medium', 'high', 'critical'].includes(severity) ? severity : 'medium',
      issueTitle: cleanTitle.slice(0, 140),
      issueDescription: String(issueDescription || '').trim().slice(0, 400),
      reportedBy: authUser?.fullName || 'Field Inspector',
      reportedByEmail: authUser?.email,
      reportedAt: now,
      beforePhotos: validPhotos,
      stage: 'reported',
      verificationPhotos: [],
      updatedAt: now,
    };

    asset.condition = 'issue_reported';
    asset.updatedAt = now;
    assetReports.unshift(report);
    saveAssetsStore();
    deps.broadcastState();

    deps.emitPortalNotification({
      targetRoles: ['admin', 'ops'],
      category: 'maintenance',
      severity: report.severity === 'critical' || report.severity === 'high' ? 'urgent' : 'warning',
      title: `Asset Issue Reported · ${asset.code}`,
      titleAr: `بلاغ حالة أصل موقف · ${asset.code}`,
      message: `${report.reportedBy} reported "${report.issueTitle}" on ${asset.code} (${asset.zoneId}). Assign to responsible entity.`,
      messageAr: `رصد ${report.reportedBy} حالة "${report.issueTitle}" للأصل ${asset.code}. يرجى الإسناد للجهة المعنية.`,
      zoneId: asset.zoneId,
      spaceId: asset.bayCode || null,
      entityId: report.id,
    });

    res.status(201).json({ ok: true, report, asset });
  });

  // Step 3 (Operations): Assign reported asset issue to Responsible Entity
  app.post('/api/assets/reports/:id/assign', deps.requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const authUser = (req as any).authUser;
    const report = assetReports.find((r) => r.id === req.params.id);
    if (!report) return res.status(404).json({ ok: false, error: 'Asset report not found.' });

    const { entityId, entityNote } = (req.body || {}) as { entityId?: string; entityNote?: string };
    const entity = RESPONSIBLE_ENTITIES.find((e) => e.id === entityId) || RESPONSIBLE_ENTITIES[0];
    const now = new Date().toISOString();

    report.stage = 'assigned_to_entity';
    report.assignedEntity = entity.en;
    report.assignedEntityAr = entity.ar;
    report.assignedBy = authUser?.fullName || 'Operations Control';
    report.assignedAt = now;
    report.entityNote = entityNote ? String(entityNote).trim().slice(0, 300) : null;
    report.updatedAt = now;

    const asset = parkingAssets.find((a) => a.id === report.assetId);
    if (asset) {
      asset.condition = 'under_maintenance';
      asset.updatedAt = now;
    }

    saveAssetsStore();
    deps.broadcastState();
    res.json({ ok: true, report, asset });
  });

  // Step 3b (Operations / Entity): Mark repair executed -> request Inspector on-site verification
  app.post('/api/assets/reports/:id/mark-fixed', deps.requireRoles('admin', 'ops', 'owner'), (req, res) => {
    const report = assetReports.find((r) => r.id === req.params.id);
    if (!report) return res.status(404).json({ ok: false, error: 'Asset report not found.' });

    const { fixSummary } = (req.body || {}) as { fixSummary?: string };
    const now = new Date().toISOString();
    report.stage = 'pending_verification';
    report.fixSummary = String(fixSummary || 'Maintenance action completed by responsible entity.').trim().slice(0, 300);
    report.fixedAt = now;
    report.updatedAt = now;

    const asset = parkingAssets.find((a) => a.id === report.assetId);
    if (asset) {
      asset.condition = 'pending_verification';
      asset.updatedAt = now;
    }

    saveAssetsStore();
    deps.broadcastState();

    deps.emitPortalNotification({
      targetRoles: ['inspector'],
      category: 'maintenance',
      severity: 'info',
      title: `Verify Asset Repair · ${report.assetCode}`,
      titleAr: `التحقق من إصلاح الأصل · ${report.assetCode}`,
      message: `${report.assignedEntity || 'Maintenance Entity'} completed repair on ${report.assetCode}. Inspect on-site and notify Operations.`,
      messageAr: `أنهت الجهة المعنية إصلاح الأصل ${report.assetCode}. يرجى التحقق الميداني وإشعار العمليات.`,
      zoneId: report.zoneId,
      spaceId: report.bayCode || null,
      entityId: report.id,
    });

    res.json({ ok: true, report, asset });
  });

  // Step 4 (Inspector): Verify on-site that repair was completed & notify Operations to close
  app.post('/api/assets/reports/:id/verify', deps.requireRoles('inspector', 'admin', 'ops'), (req, res) => {
    const authUser = (req as any).authUser;
    const report = assetReports.find((r) => r.id === req.params.id);
    if (!report) return res.status(404).json({ ok: false, error: 'Asset report not found.' });

    const { passed = true, verificationNote, photos } = (req.body || {}) as Record<string, any>;
    const validPhotos = Array.isArray(photos)
      ? photos.filter((p: unknown): p is string => typeof p === 'string' && p.startsWith('data:image/')).slice(0, 5)
      : [];
    const now = new Date().toISOString();
    report.verifiedBy = authUser?.fullName || 'Field Inspector';
    report.verifiedAt = now;
    report.verificationNote = String(verificationNote || '').trim().slice(0, 300);
    if (validPhotos.length > 0) report.verificationPhotos = validPhotos;
    report.updatedAt = now;

    const asset = parkingAssets.find((a) => a.id === report.assetId);
    if (passed) {
      report.stage = 'verified_closed';
      if (asset) {
        asset.condition = 'operational';
        asset.updatedAt = now;
      }
      deps.emitPortalNotification({
        targetRoles: ['admin', 'ops'],
        category: 'maintenance',
        severity: 'success',
        title: `Asset Verified & Closed · ${report.assetCode}`,
        titleAr: `تم التحقق من إصلاح الأصل · ${report.assetCode}`,
        message: `${report.verifiedBy} verified on-site that ${report.assetCode} repair is complete. Asset returned to Operational.`,
        messageAr: `تحقق ${report.verifiedBy} ميدانياً من إتمام إصلاح الأصل ${report.assetCode} وتم إغلاق البلاغ.`,
        zoneId: report.zoneId,
        entityId: report.id,
      });
    } else {
      report.stage = 'assigned_to_entity';
      if (asset) {
        asset.condition = 'under_maintenance';
        asset.updatedAt = now;
      }
      deps.emitPortalNotification({
        targetRoles: ['admin', 'ops'],
        category: 'maintenance',
        severity: 'warning',
        title: `Asset Repair Reopened · ${report.assetCode}`,
        titleAr: `إعادة فتح بلاغ الأصل · ${report.assetCode}`,
        message: `${report.verifiedBy} inspected ${report.assetCode} and reported issue still unresolved: ${report.verificationNote || 'Requires rework'}.`,
        messageAr: `أفاد ${report.verifiedBy} أن الأصل ${report.assetCode} لا يزال بحاجة لمعالجة إضافية.`,
        zoneId: report.zoneId,
        entityId: report.id,
      });
    }

    saveAssetsStore();
    deps.broadcastState();
    res.json({ ok: true, report, asset });
  });
}
