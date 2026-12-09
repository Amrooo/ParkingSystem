import fs from 'node:fs';
import path from 'node:path';
import proj4 from 'proj4';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import type { SpaceType } from '../src/types/parkingHub';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface ParsedGpkgSlot {
  code: string;
  hasExplicitCode?: boolean;
  type: SpaceType;
  lat: number;
  lng: number;
  confidence?: number;
}

export interface ParsedSlotAnalysis {
  sourceMode:
    | 'point_features'
    | 'polygon_features'
    | 'mixed_features'
    | 'capacity_attribute'
    | 'area_estimate';
  sourceLayers: string[];
  otherAreaLayers: Array<{
    tableName: string;
    role: ParsedGpkgLayerInfo['role'];
    featureCount: number;
    geometryType: string;
  }>;
  rawExtractedCount: number;
  typeAttributeFound: boolean;
  typeAttributeKeys: string[];
  explanation: string;
}

export interface ParsedGpkgVectorFeature {
  kind: 'polygon' | 'polyline' | 'point';
  coords: LatLngPoint[];
  label?: string;
  props?: Record<string, string | number | boolean>;
}

export interface ParsedGpkgLayerInfo {
  tableName: string;
  geometryType: string;
  featureCount: number;
  srsId: number;
  crsLabel: string;
  role: 'boundary' | 'slots' | 'cameras' | 'aisles' | 'mixed';
  colorHex: string;
  columns: string[];
  features: ParsedGpkgVectorFeature[];
}

export interface ParsedGpkgViolation {
  plate: string;
  spaceCode?: string;
  violationType:
    | 'Non-payment'
    | 'Overstay'
    | 'POD misuse'
    | 'EV non-charging'
    | 'Restricted zone'
    | 'Double parking';
  fineAed?: number;
  note?: string;
  stage?: 'awaiting_review' | 'confirmed';
}

export interface ParsedGpkgAttributeTable {
  tableName: string;
  rowCount: number;
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface ParsedSiteMappingResult {
  ok: true;
  filename: string;
  format: 'gpkg' | 'geojson';
  detectedCrs: string;
  layers: ParsedGpkgLayerInfo[];
  attributeTables?: ParsedGpkgAttributeTable[];
  extractedViolations?: ParsedGpkgViolation[];
  suggestedAreaName: string;
  suggestedZoneName: string;
  suggestedDistrict: string;
  suggestedAddress: string;
  suggestedCategory: 'Standard' | 'Premium' | 'Commercial' | 'EV & POD';
  center: LatLngPoint;
  polygon: LatLngPoint[];
  footprintSqm: number;
  slots: ParsedGpkgSlot[];
  bayMix: {
    standard: number;
    ev: number;
    pod: number;
    premium: number;
    loading: number;
  };
  slotAnalysis: ParsedSlotAnalysis;
  warnings: string[];
}

// Pre-register standard UAE & global coordinate reference systems
proj4.defs('EPSG:4326', '+proj=longlat +datum=WGS84 +no_defs +type=crs');
proj4.defs('EPSG:3857', '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs +type=crs');
proj4.defs('EPSG:32640', '+proj=utm +zone=40 +datum=WGS84 +units=m +no_defs +type=crs');
proj4.defs('EPSG:32639', '+proj=utm +zone=39 +datum=WGS84 +units=m +no_defs +type=crs');
proj4.defs('EPSG:3996', '+proj=tmerc +lat_0=0 +lon_0=54 +k=0.9996 +x_0=500000 +y_0=0 +datum=WGS84 +units=m +no_defs +type=crs');
proj4.defs('EPSG:3997', '+proj=tmerc +lat_0=0 +lon_0=55.33333333333334 +k=1 +x_0=500000 +y_0=0 +datum=WGS84 +units=m +no_defs +type=crs');

let sqlPromise: Promise<SqlJsStatic> | null = null;

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const distDir = path.join(process.cwd(), 'node_modules/sql.js/dist');
    const wasmPath = path.join(distDir, 'sql-wasm.wasm');
    const wasmBinary = fs.existsSync(wasmPath) ? fs.readFileSync(wasmPath) : undefined;
    sqlPromise = initSqlJs({
      ...(wasmBinary ? { wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) } : {}),
      locateFile: (file: string) => path.join(distDir, file),
      useOldExtensionFunctions: false,
    });
  }
  return sqlPromise;
}

function escapeSqlIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

function approxRingAreaSqm(poly: LatLngPoint[]): number {
  if (poly.length < 3) return 0;
  const meanLatRad = (poly.reduce((acc, p) => acc + p.lat, 0) / poly.length) * (Math.PI / 180);
  const mPerDegLat = 111132.92;
  const mPerDegLng = 111412.84 * Math.cos(meanLatRad);
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    const xi = poly[i].lng * mPerDegLng;
    const yi = poly[i].lat * mPerDegLat;
    const xj = poly[j].lng * mPerDegLng;
    const yj = poly[j].lat * mPerDegLat;
    area += xi * yj - xj * yi;
  }
  return Math.round(Math.abs(area) / 2);
}

function centroidOfPoints(pts: LatLngPoint[]): LatLngPoint {
  if (pts.length === 0) return { lat: 24.4995, lng: 54.4052 };
  const lat = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
  const lng = pts.reduce((a, p) => a + p.lng, 0) / pts.length;
  return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
}

function buildPaddedBoundsPolygon(pts: LatLngPoint[]): LatLngPoint[] {
  if (pts.length === 0) return [];
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of pts) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const padLat = Math.max(0.00014, (maxLat - minLat) * 0.22);
  const padLng = Math.max(0.00016, (maxLng - minLng) * 0.22);
  return [
    { lat: +(maxLat + padLat).toFixed(6), lng: +(minLng - padLng).toFixed(6) },
    { lat: +(maxLat + padLat).toFixed(6), lng: +(maxLng + padLng).toFixed(6) },
    { lat: +(minLat - padLat).toFixed(6), lng: +(maxLng + padLng).toFixed(6) },
    { lat: +(minLat - padLat).toFixed(6), lng: +(minLng - padLng).toFixed(6) },
  ];
}

function makeReprojector(srsCode?: string, wktDef?: string): (x: number, y: number) => LatLngPoint {
  return (x: number, y: number): LatLngPoint => {
    // Heuristic guard if coordinates already look like WGS84 lat/lng
    if (Math.abs(x) <= 180 && Math.abs(y) <= 90 && (srsCode === 'EPSG:4326' || !srsCode)) {
      return { lat: +y.toFixed(6), lng: +x.toFixed(6) };
    }

    const candidates: string[] = [];
    if (srsCode && proj4.defs(srsCode)) candidates.push(srsCode);
    if (wktDef && wktDef.trim() && wktDef !== 'undefined') candidates.push(wktDef);

    // Coordinate-magnitude fallback when CRS is unknown or omitted
    if (Math.abs(x) <= 180 && Math.abs(y) <= 90) {
      return { lat: +y.toFixed(6), lng: +x.toFixed(6) };
    }
    if (x >= 100_000 && x <= 900_000 && y >= 2_400_000 && y <= 3_100_000) {
      candidates.push('EPSG:32640');
    } else if (Math.abs(x) > 1_000_000) {
      candidates.push('EPSG:3857');
    }

    for (const src of candidates) {
      try {
        const [lng, lat] = proj4(src, 'EPSG:4326', [x, y]);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
        }
      } catch {
        // try next CRS candidate
      }
    }

    return { lat: +y.toFixed(6), lng: +x.toFixed(6) };
  };
}

interface RawGeometry {
  kind: 'point' | 'polygon' | 'multipolygon' | 'linestring';
  points?: Array<[number, number]>;
  polygons?: Array<Array<[number, number]>>;
}

function readWkbGeometry(view: DataView, state: { offset: number }): RawGeometry | null {
  if (state.offset + 5 > view.byteLength) return null;
  const byteOrder = view.getUint8(state.offset);
  const le = byteOrder === 1;
  state.offset += 1;
  const rawType = view.getUint32(state.offset, le);
  state.offset += 4;

  // ISO WKB z/m flags (1000=Z, 2000=M, 3000=ZM) or EWKB high bits
  const hasEwkbSrid = (rawType & 0x20000000) !== 0;
  const ewkbHasZ = (rawType & 0x80000000) !== 0;
  const ewkbHasM = (rawType & 0x40000000) !== 0;
  if (hasEwkbSrid) state.offset += 4;

  const masked = rawType & 0xffff;
  const isoDim = Math.floor(masked / 1000);
  const baseType = masked % 1000;
  const dims =
    2 +
    (isoDim === 1 || isoDim === 2 ? 1 : isoDim === 3 ? 2 : 0) +
    (isoDim === 0 ? (ewkbHasZ ? 1 : 0) + (ewkbHasM ? 1 : 0) : 0);

  const readCoord = (): [number, number] => {
    const x = view.getFloat64(state.offset, le);
    const y = view.getFloat64(state.offset + 8, le);
    state.offset += dims * 8;
    return [x, y];
  };

  if (baseType === 1) {
    // Point
    const pt = readCoord();
    return { kind: 'point', points: [pt] };
  }

  if (baseType === 2) {
    // LineString
    const count = view.getUint32(state.offset, le);
    state.offset += 4;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < count; i++) pts.push(readCoord());
    return { kind: 'linestring', points: pts };
  }

  if (baseType === 3) {
    // Polygon
    const numRings = view.getUint32(state.offset, le);
    state.offset += 4;
    let outerRing: Array<[number, number]> = [];
    for (let r = 0; r < numRings; r++) {
      const nPts = view.getUint32(state.offset, le);
      state.offset += 4;
      const ring: Array<[number, number]> = [];
      for (let i = 0; i < nPts; i++) ring.push(readCoord());
      if (r === 0) outerRing = ring;
    }
    return { kind: 'polygon', polygons: outerRing.length >= 3 ? [outerRing] : [] };
  }

  if (baseType === 4) {
    // MultiPoint
    const nGeoms = view.getUint32(state.offset, le);
    state.offset += 4;
    const pts: Array<[number, number]> = [];
    for (let g = 0; g < nGeoms; g++) {
      const sub = readWkbGeometry(view, state);
      if (sub?.points) pts.push(...sub.points);
    }
    return { kind: 'point', points: pts };
  }

  if (baseType === 5) {
    // MultiLineString — collect all segments as polygons/polylines cleanly
    const nGeoms = view.getUint32(state.offset, le);
    state.offset += 4;
    const lines: Array<Array<[number, number]>> = [];
    for (let g = 0; g < nGeoms; g++) {
      const sub = readWkbGeometry(view, state);
      if (sub?.points && sub.points.length >= 2) lines.push(sub.points);
    }
    if (lines.length === 1) return { kind: 'linestring', points: lines[0] };
    return { kind: 'linestring', points: lines[0], polygons: lines };
  }

  if (baseType === 6 || baseType === 7) {
    // MultiPolygon or GeometryCollection
    const nGeoms = view.getUint32(state.offset, le);
    state.offset += 4;
    const polys: Array<Array<[number, number]>> = [];
    const pts: Array<[number, number]> = [];
    for (let g = 0; g < nGeoms; g++) {
      const sub = readWkbGeometry(view, state);
      if (!sub) continue;
      if (sub.polygons) polys.push(...sub.polygons);
      if (sub.points) pts.push(...sub.points);
    }
    if (polys.length > 0) return { kind: 'multipolygon', polygons: polys };
    if (pts.length > 0) return { kind: 'point', points: pts };
  }

  return null;
}

function parseGpkgBinaryGeometry(blob: Uint8Array): { srsId?: number; geom: RawGeometry | null } {
  if (!blob || blob.byteLength < 8) return { geom: null };
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);

  // Check OGC GeoPackage Binary header ('G' 'P' = 0x47 0x50)
  if (blob[0] === 0x47 && blob[1] === 0x50) {
    const flags = blob[3];
    const headerLe = (flags & 0x01) === 1;
    const envelopeInd = (flags >> 1) & 0x07;
    const isEmpty = ((flags >> 4) & 0x01) === 1;
    const srsId = view.getInt32(4, headerLe);
    if (isEmpty) return { srsId, geom: null };

    const envBytes =
      envelopeInd === 1 ? 32 :
      envelopeInd === 2 || envelopeInd === 3 ? 48 :
      envelopeInd === 4 ? 64 : 0;

    const wkbOffset = 8 + envBytes;
    if (wkbOffset >= blob.byteLength) return { srsId, geom: null };
    return { srsId, geom: readWkbGeometry(view, { offset: wkbOffset }) };
  }

  // Raw WKB fallback
  return { geom: readWkbGeometry(view, { offset: 0 }) };
}

const TYPE_ATTR_KEYS = [
  'bay_type',
  'slot_type',
  'space_type',
  'stall_type',
  'parking_type',
  'spot_type',
  'type',
  'category',
  'class',
  'kind',
  'subclass',
  'designation',
  'tariff',
  'purpose',
  'access',
  'restriction',
  'disabled',
  'wheelchair',
  'pmr',
  'parking',
  'amenity',
  'ev',
  'charging',
  'label',
  'name',
] as const;

function classifyTextToSpaceType(text: string): SpaceType | null {
  if (!text) return null;
  if (/rest|no.?park|fire|red.?zone|prohibit|forbid|emergenc|пожар|запрещ|ممنوع|طوارئ/i.test(text)) {
    return 'Restricted';
  }
  if (/\b(pod|ada|pmr)\b|disab|access|handi|wheelchair|special.?need|инвалид|мгн|маломобил|коляс|ذوي|احتياج|معاق/i.test(text)) {
    return 'POD';
  }
  if (/\b(ev|phev|bev)\b|charg|elec|e-?vehicle|supercharg|wallbox|электро|заряд|شحن|كهرب/i.test(text)) {
    return 'EV';
  }
  if (/load|deliv|truck|cargo|freight|courier|dropoff|drop.?off|груз|разгруз|погруз|достав|تحميل|تنزيل/i.test(text)) {
    return 'Loading';
  }
  if (/\b(vip)\b|prem|exec|valet|priority|reserved|служеб|вип|премиум|резерв|كبار/i.test(text)) {
    return 'Premium';
  }
  if (/std|standard|regular|normal|general|public|passenger|car|обычн|стандарт|обще|عادي|قياسي/i.test(text)) {
    return 'Standard';
  }
  return null;
}

function buildLowerPropMap(props: Record<string, unknown>): Record<string, unknown> {
  const lower: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    lower[k.toLowerCase()] = v;
  }
  return lower;
}

function classifySpaceType(props: Record<string, unknown>): {
  type: SpaceType;
  matchedKey?: string;
} {
  const lp = buildLowerPropMap(props);
  const isTruthyFlag = (v: unknown) =>
    v === true ||
    v === 1 ||
    (typeof v === 'string' && /^(1|true|yes|y|да|نعم)$/i.test(v.trim()));

  // Check explicit boolean/flag GIS fields first (e.g. { disabled: true, ev: true })
  if (isTruthyFlag(lp.disabled) || isTruthyFlag(lp.wheelchair) || isTruthyFlag(lp.pmr) || isTruthyFlag(lp.pod)) {
    const key = isTruthyFlag(lp.disabled) ? 'disabled' : isTruthyFlag(lp.wheelchair) ? 'wheelchair' : isTruthyFlag(lp.pmr) ? 'pmr' : 'pod';
    return { type: 'POD', matchedKey: key };
  }
  if (isTruthyFlag(lp.ev) || isTruthyFlag(lp.charging) || isTruthyFlag(lp.electric)) {
    const key = isTruthyFlag(lp.ev) ? 'ev' : isTruthyFlag(lp.charging) ? 'charging' : 'electric';
    return { type: 'EV', matchedKey: key };
  }

  for (const key of TYPE_ATTR_KEYS) {
    const val = lp[key];
    if (val === undefined || val === null || val === '') continue;
    const text = String(val).trim();
    if (!text) continue;
    const matched = classifyTextToSpaceType(text);
    if (matched) {
      return { type: matched, matchedKey: key };
    }
  }

  // Fallback: inspect remaining non-system string properties in case a schema uses custom column names
  for (const [key, val] of Object.entries(props)) {
    if (typeof val !== 'string' || !val.trim()) continue;
    if (/^(geom|geometry|wkt|fid|ogc_fid|area|layer|table)$/i.test(key)) continue;
    const matched = classifyTextToSpaceType(val);
    if (matched) {
      return { type: matched, matchedKey: key };
    }
  }

  return { type: 'Standard' };
}

function extractSlotCode(
  props: Record<string, unknown>,
  idx: number
): { code: string; hasExplicitCode: boolean } {
  const lp = buildLowerPropMap(props);
  const alphaId = typeof lp.id === 'string' && /[a-z]/i.test(lp.id) ? lp.id : undefined;
  const raw =
    lp.bay_code ??
    lp.slot_code ??
    lp.slotcode ??
    lp.baycode ??
    lp.code ??
    lp.slot_id ??
    lp.slotid ??
    lp.bay_id ??
    lp.bayid ??
    lp.pu_id ??
    lp.puid ??
    lp.pu_code ??
    lp.space_id ??
    lp.spaceid ??
    lp.spot_id ??
    lp.spotid ??
    lp.stall_id ??
    lp.stallid ??
    alphaId ??
    lp.slot_num ??
    lp.bay_num ??
    lp.number ??
    lp.num ??
    lp.nomer ??
    lp.label ??
    lp.name ??
    lp.title ??
    lp.slot ??
    lp.bay;
  if (raw !== undefined && raw !== null && String(raw).trim()) {
    const cleaned = String(raw)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
    if (cleaned) {
      return { code: cleaned, hasExplicitCode: true };
    }
  }
  return { code: `GP${String(idx + 1).padStart(2, '0')}`, hasExplicitCode: false };
}

function extractZoneOrAreaHints(
  items: Array<{ props: Record<string, unknown> }>,
  filename: string
): {
  areaName: string;
  zoneName: string;
  district: string;
  address: string;
} {
  let areaName = '';
  let zoneName = '';
  let district = '';
  let address = '';

  for (const item of items) {
    const p = item.props;
    if (!areaName && (p.area_name || p.area || p.precinct || p.site_name || p.project)) {
      areaName = String(p.area_name || p.area || p.precinct || p.site_name || p.project).trim();
    }
    if (!zoneName && (p.zone_name || p.zone || p.sector || p.lot_name || p.name)) {
      zoneName = String(p.zone_name || p.zone || p.sector || p.lot_name || p.name).trim();
    }
    if (!district && (p.district || p.sector || p.city_sector)) {
      district = String(p.district || p.sector || p.city_sector).trim();
    }
    if (!address && (p.address || p.street || p.location)) {
      address = String(p.address || p.street || p.location).trim();
    }
  }

  const baseName = filename
    .replace(/\.(gpkg|geojson|json)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

  const resolvedArea = areaName || baseName || 'Imported Site-Map Precinct';
  const resolvedZone = zoneName || `${resolvedArea} Lot`;
  return {
    areaName: resolvedArea,
    zoneName: resolvedZone,
    district: district || 'Site-Mapped Sector · Abu Dhabi',
    address: address || `${resolvedZone}, Abu Dhabi`,
  };
}

const EXTRA_LAYER_PALETTE = [
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
  '#14B8A6',
  '#F97316',
  '#84CC16',
  '#E11D48',
  '#6366F1',
];

function layerColorForRole(role: ParsedGpkgLayerInfo['role'], idx: number): string {
  if (role === 'boundary') return '#0054A6';
  if (role === 'slots') return '#10B981';
  if (role === 'aisles') return '#F59E0B';
  if (role === 'cameras') return '#06B6D4';
  return EXTRA_LAYER_PALETTE[idx % EXTRA_LAYER_PALETTE.length];
}

function compactFeatureProps(
  props: Record<string, unknown>
): Record<string, string | number | boolean> | undefined {
  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [k, v] of Object.entries(props)) {
    if (count >= 6) break;
    if (v === null || v === undefined || v === '') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = typeof v === 'string' && v.length > 60 ? `${v.slice(0, 57)}...` : v;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

function featureLabelFromProps(props: Record<string, unknown>, fallback: string): string {
  const candidate =
    props.bay_code ||
    props.slot_code ||
    props.code ||
    props.name ||
    props.zone_name ||
    props.area_name ||
    props.camera_id ||
    props.label ||
    props.id ||
    props.fid;
  return candidate ? String(candidate).trim() : fallback;
}

const EXPLICIT_NON_BAY_LAYER_RE =
  /camera|anpr|cctv|radar|lidar|pole|sensor|gantry|aisle|lane|road|street|curb|tree|light|lamp|sign|bollard|gate|entrance|exit|hydrant|kiosk|util|pipe|manhole|drain|building|canopy|roof|sidewalk|pedestrian|crosswalk|walkway|landscape|island|buffer|green|lawn|median|fence|other.?area|extra|misc|газон|тротуар|здан/i;
const EXPLICIT_SLOT_LAYER_RE =
  /slot|bay|space|stall|spot|parking_spot|park_place|parkov|mest|parking_bays|مواقف/i;
const EXPLICIT_BOUNDARY_LAYER_RE =
  /bound|parcel|lot_bound|perimeter|outline|zone_bound|parking_area|site_bound|lot_area|границ|участ/i;

function featureIsNonSlot(props: Record<string, unknown>): boolean {
  const hint = [
    props.kind,
    props.type,
    props.category,
    props.class,
    props.layer,
    props.layer_name,
    props.name,
  ]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v))
    .join(' ');
  if (!hint) return false;
  if (/parking|bay|slot|stall|ev|charg|disab|handi|pod|vip|loading/i.test(hint)) {
    return false;
  }
  return /camera|anpr|sensor|pole|tree|light|lamp|sign|hydrant|gate|building|sidewalk|pedestrian|crosswalk|walkway|island|green|lawn|canopy|roof|road|aisle|other.?area/i.test(
    hint
  );
}

function featureLooksLikeSlot(props: Record<string, unknown>): boolean {
  const lp = buildLowerPropMap(props);
  if (
    lp.bay_code !== undefined ||
    lp.slot_code !== undefined ||
    lp.slot_id !== undefined ||
    lp.slotid !== undefined ||
    lp.bay_id !== undefined ||
    lp.pu_id !== undefined ||
    lp.bay_type !== undefined ||
    lp.slot_type !== undefined ||
    lp.space_type !== undefined
  ) {
    return true;
  }
  const vals = [lp.kind, lp.type, lp.category, lp.class, lp.parking, lp.amenity]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v))
    .join(' ');
  return /slot|bay|stall|parking_spot|parking_space|park_place|ev|charg|disab|handi|pod|vip|loading/i.test(
    vals
  );
}

function extractCapacityAttribute(
  candidates: Array<{ props: Record<string, unknown> }>
): number | null {
  const capKeys = [
    'capacity',
    'total_slots',
    'slots',
    'total_bays',
    'bays',
    'spaces',
    'stalls',
    'places',
    'parking_spaces',
    'mest',
  ];
  for (const item of candidates) {
    for (const k of capKeys) {
      const raw = item.props[k];
      if (raw !== undefined && raw !== null && raw !== '') {
        const num = Math.round(Number(raw));
        if (Number.isFinite(num) && num >= 2 && num <= 500) {
          return num;
        }
      }
    }
  }
  return null;
}

function finalizeResult(params: {
  filename: string;
  format: 'gpkg' | 'geojson';
  detectedCrs: string;
  layers: ParsedGpkgLayerInfo[];
  polygons: Array<{ ring: LatLngPoint[]; props: Record<string, unknown>; areaSqm: number; layerHint: string }>;
  points: Array<{ pt: LatLngPoint; props: Record<string, unknown>; layerHint: string }>;
  warnings: string[];
}): ParsedSiteMappingResult {
  const { filename, format, detectedCrs, layers, polygons, points, warnings } = params;

  const explicitSlotLayerNames = new Set(
    layers.filter((l) => l.role === 'slots').map((l) => l.tableName)
  );
  const hasExplicitSlotLayer =
    explicitSlotLayerNames.size > 0 ||
    points.some((item) => EXPLICIT_SLOT_LAYER_RE.test(item.layerHint)) ||
    polygons.some((p) => EXPLICIT_SLOT_LAYER_RE.test(p.layerHint) && !EXPLICIT_BOUNDARY_LAYER_RE.test(p.layerHint));

  // Separate outer boundary polygons from individual parking-stall polygons and non-parking areas
  const explicitBoundaryPolys = polygons.filter(
    (p) =>
      p.ring.length >= 3 &&
      EXPLICIT_BOUNDARY_LAYER_RE.test(p.layerHint) &&
      !EXPLICIT_SLOT_LAYER_RE.test(p.layerHint)
  );
  const boundaryCandidates =
    explicitBoundaryPolys.length > 0
      ? explicitBoundaryPolys
      : polygons.filter((p) => {
          if (EXPLICIT_SLOT_LAYER_RE.test(p.layerHint) && p.areaSqm <= 75) return false;
          if (EXPLICIT_NON_BAY_LAYER_RE.test(p.layerHint)) return false;
          if (polygons.length > 3 && p.areaSqm <= 42) return false;
          return p.ring.length >= 3;
        });

  boundaryCandidates.sort((a, b) => b.areaSqm - a.areaSqm);
  let primaryPolygon: LatLngPoint[] = boundaryCandidates[0]?.ring || [];

  const slotList: ParsedGpkgSlot[] = [];
  const sourceLayerSet = new Set<string>();
  const typeAttrKeySet = new Set<string>();
  let pointSlotsCount = 0;
  let polySlotsCount = 0;

  // 1. Add explicit Point bay features
  for (const item of points) {
    const isSlotLayer =
      explicitSlotLayerNames.has(item.layerHint) || EXPLICIT_SLOT_LAYER_RE.test(item.layerHint);
    const featSlot = featureLooksLikeSlot(item.props);
    if (hasExplicitSlotLayer && !isSlotLayer && !featSlot) {
      continue;
    }
    if ((!isSlotLayer && EXPLICIT_NON_BAY_LAYER_RE.test(item.layerHint)) || featureIsNonSlot(item.props)) {
      continue;
    }
    const { code, hasExplicitCode } = extractSlotCode(item.props, slotList.length);
    const { type, matchedKey } = classifySpaceType(item.props);
    if (matchedKey) typeAttrKeySet.add(matchedKey);
    sourceLayerSet.add(item.layerHint);
    pointSlotsCount += 1;
    slotList.push({
      code,
      hasExplicitCode,
      type,
      lat: item.pt.lat,
      lng: item.pt.lng,
      confidence: typeof item.props.confidence === 'number' ? item.props.confidence : 0.99,
    });
  }

  // 2. Extract individual stall polygons (CAD/LiDAR/QGIS stall boxes, including wider POD bays)
  const stallPolygons = polygons.filter((p) => {
    const isSlotLayer =
      explicitSlotLayerNames.has(p.layerHint) ||
      (EXPLICIT_SLOT_LAYER_RE.test(p.layerHint) && !EXPLICIT_BOUNDARY_LAYER_RE.test(p.layerHint));
    if (EXPLICIT_NON_BAY_LAYER_RE.test(p.layerHint) && !isSlotLayer) return false;
    if (EXPLICIT_BOUNDARY_LAYER_RE.test(p.layerHint) && !isSlotLayer) return false;
    if (featureIsNonSlot(p.props)) return false;

    const featSlot = featureLooksLikeSlot(p.props);
    if (hasExplicitSlotLayer) {
      return (isSlotLayer && p.areaSqm <= 140) || (featSlot && p.areaSqm >= 3 && p.areaSqm <= 140);
    }
    if (featSlot && p.areaSqm >= 3 && p.areaSqm <= 140) return true;
    return polygons.length >= 2 && p.areaSqm >= 4 && p.areaSqm <= 65;
  });

  for (const sp of stallPolygons) {
    const c = centroidOfPoints(sp.ring);
    const { code, hasExplicitCode } = extractSlotCode(sp.props, slotList.length);
    const { type, matchedKey } = classifySpaceType(sp.props);
    if (matchedKey) typeAttrKeySet.add(matchedKey);
    sourceLayerSet.add(sp.layerHint);
    polySlotsCount += 1;
    slotList.push({
      code,
      hasExplicitCode,
      type,
      lat: c.lat,
      lng: c.lng,
      confidence: typeof sp.props.confidence === 'number' ? sp.props.confidence : 0.99,
    });
  }

  const rawExtractedCount = slotList.length;
  const cappedSlots = slotList.slice(0, 500);
  if (rawExtractedCount > cappedSlots.length) {
    warnings.push(
      `Extracted ${rawExtractedCount} bay features; capped live zone payload to ${cappedSlots.length} bays for smooth map rendering.`
    );
  }

  if (primaryPolygon.length < 3 && cappedSlots.length > 0) {
    primaryPolygon = buildPaddedBoundsPolygon(cappedSlots.map((s) => ({ lat: s.lat, lng: s.lng })));
  }

  const center =
    primaryPolygon.length >= 3
      ? centroidOfPoints(primaryPolygon)
      : cappedSlots.length > 0
        ? centroidOfPoints(cappedSlots.map((s) => ({ lat: s.lat, lng: s.lng })))
        : { lat: 24.4995, lng: 54.4052 };

  const footprintSqm =
    primaryPolygon.length >= 3
      ? approxRingAreaSqm(primaryPolygon)
      : Math.max(120, cappedSlots.length * 34);

  const bayMix = { standard: 0, ev: 0, pod: 0, premium: 0, loading: 0 };
  let sourceMode: ParsedSlotAnalysis['sourceMode'];

  if (cappedSlots.length > 0) {
    for (const s of cappedSlots) {
      if (s.type === 'EV') bayMix.ev += 1;
      else if (s.type === 'POD') bayMix.pod += 1;
      else if (s.type === 'Premium') bayMix.premium += 1;
      else if (s.type === 'Loading') bayMix.loading += 1;
      else bayMix.standard += 1;
    }
    sourceMode =
      pointSlotsCount > 0 && polySlotsCount > 0
        ? 'mixed_features'
        : polySlotsCount > 0
          ? 'polygon_features'
          : 'point_features';
  } else {
    const capFromAttr = extractCapacityAttribute(boundaryCandidates);
    if (capFromAttr !== null) {
      sourceMode = 'capacity_attribute';
      const cappedCap = Math.min(200, capFromAttr);
      bayMix.ev = Math.max(1, Math.round(cappedCap * 0.15));
      bayMix.pod = Math.max(1, Math.round(cappedCap * 0.08));
      bayMix.premium = cappedCap >= 10 ? Math.round(cappedCap * 0.1) : 0;
      bayMix.standard = Math.max(1, cappedCap - bayMix.ev - bayMix.pod - bayMix.premium);
      if (boundaryCandidates[0]?.layerHint) {
        sourceLayerSet.add(boundaryCandidates[0].layerHint);
      }
    } else {
      sourceMode = 'area_estimate';
      const estTotal = Math.max(4, Math.min(40, Math.round(footprintSqm / 34)));
      bayMix.ev = Math.max(1, Math.round(estTotal * 0.2));
      bayMix.pod = Math.max(1, Math.round(estTotal * 0.1));
      bayMix.premium = estTotal >= 8 ? Math.round(estTotal * 0.12) : 0;
      bayMix.standard = Math.max(1, estTotal - bayMix.ev - bayMix.pod - bayMix.premium);
      if (boundaryCandidates[0]?.layerHint) {
        sourceLayerSet.add(boundaryCandidates[0].layerHint);
      }
    }
  }

  const hints = extractZoneOrAreaHints(
    [...boundaryCandidates, ...points, ...stallPolygons],
    filename
  );

  const suggestedCategory: ParsedSiteMappingResult['suggestedCategory'] =
    bayMix.ev + bayMix.pod >= 2
      ? 'EV & POD'
      : bayMix.premium >= 3
        ? 'Premium'
        : 'Standard';

  if (primaryPolygon.length < 3 && cappedSlots.length === 0) {
    throw new Error('No spatial Polygon or Point parking features could be extracted from this file.');
  }

  const sourceLayers = Array.from(sourceLayerSet);
  const typeAttributeKeys = Array.from(typeAttrKeySet);
  const typeAttributeFound = typeAttributeKeys.length > 0;
  const otherAreaLayers = layers
    .filter((l) => !sourceLayerSet.has(l.tableName) && l.role !== 'boundary')
    .map((l) => ({
      tableName: l.tableName,
      role: l.role,
      featureCount: l.featureCount,
      geometryType: l.geometryType,
    }));

  const totalDerived =
    cappedSlots.length > 0
      ? cappedSlots.length
      : bayMix.standard + bayMix.ev + bayMix.pod + bayMix.premium + bayMix.loading;

  const explanation =
    sourceMode === 'point_features' || sourceMode === 'polygon_features' || sourceMode === 'mixed_features'
      ? `${totalDerived} slots extracted directly from ${rawExtractedCount} ${
          sourceMode === 'polygon_features'
            ? 'stall polygon'
            : sourceMode === 'mixed_features'
              ? 'point & polygon'
              : 'point'
        } features (${sourceLayers.join(', ') || 'site layer'}). ${
          typeAttributeFound
            ? `Slot types classified from attributes (${typeAttributeKeys.join(', ')}).`
            : 'No slot type/category attribute found on features — defaulted to Standard (editable in Bay Mix).'
        }`
      : sourceMode === 'capacity_attribute'
        ? `${totalDerived} bays read from polygon capacity attribute (${sourceLayers.join(', ') || 'boundary'}).`
        : `${totalDerived} bays estimated from ${footprintSqm.toLocaleString()} m² boundary footprint (~34 m²/bay gross ratio; no individual bay geometry found).`;

  return {
    ok: true,
    filename,
    format,
    detectedCrs,
    layers,
    suggestedAreaName: hints.areaName,
    suggestedZoneName: hints.zoneName,
    suggestedDistrict: hints.district,
    suggestedAddress: hints.address,
    suggestedCategory,
    center,
    polygon: primaryPolygon,
    footprintSqm,
    slots: cappedSlots,
    bayMix,
    slotAnalysis: {
      sourceMode,
      sourceLayers,
      otherAreaLayers,
      rawExtractedCount,
      typeAttributeFound,
      typeAttributeKeys,
      explanation,
    },
    warnings,
  };
}

export async function parseGeoPackageBuffer(
  buffer: Buffer,
  filename: string
): Promise<ParsedSiteMappingResult> {
  const SQL = await getSqlJs();
  const db = new SQL.Database(new Uint8Array(buffer));

  try {
    const warnings: string[] = [];

    // 1. Read CRS catalog from gpkg_spatial_ref_sys
    const srsMap = new Map<number, { crsCode: string; definition: string }>();
    try {
      const srsRes = db.exec(
        'SELECT srs_id, organization, organization_coordsys_id, definition FROM gpkg_spatial_ref_sys'
      );
      if (srsRes[0]) {
        for (const row of srsRes[0].values) {
          const id = Number(row[0]);
          const org = String(row[1] || 'EPSG').toUpperCase();
          const orgId = Number(row[2]);
          const def = String(row[3] || '');
          const crsCode = org && Number.isFinite(orgId) && orgId > 0 ? `${org}:${orgId}` : `EPSG:4326`;
          srsMap.set(id, { crsCode, definition: def });
        }
      }
    } catch {
      warnings.push('gpkg_spatial_ref_sys table missing; using coordinate heuristic.');
    }

    // 2. Discover feature layers from gpkg_contents + gpkg_geometry_columns
    const geomCols = new Map<string, { geomCol: string; geomType: string; srsId: number }>();
    try {
      const gcRes = db.exec(
        'SELECT table_name, column_name, geometry_type_name, srs_id FROM gpkg_geometry_columns'
      );
      if (gcRes[0]) {
        for (const row of gcRes[0].values) {
          geomCols.set(String(row[0]), {
            geomCol: String(row[1]),
            geomType: String(row[2] || 'GEOMETRY'),
            srsId: Number(row[3] || 4326),
          });
        }
      }
    } catch {
      throw new Error('Invalid GeoPackage: missing gpkg_geometry_columns table.');
    }

    const layerNames: string[] = [];
    try {
      const contentsRes = db.exec(
        "SELECT table_name FROM gpkg_contents WHERE LOWER(data_type) = 'features'"
      );
      if (contentsRes[0]) {
        for (const row of contentsRes[0].values) {
          const tName = String(row[0]);
          if (geomCols.has(tName) && !layerNames.includes(tName)) {
            layerNames.push(tName);
          }
        }
      }
    } catch {
      // Fallback to geometry columns list
    }

    for (const name of geomCols.keys()) {
      if (!layerNames.includes(name)) layerNames.push(name);
    }

    if (layerNames.length === 0) {
      throw new Error('No vector feature layers found in GeoPackage (.gpkg).');
    }

    const layers: ParsedGpkgLayerInfo[] = [];
    const polygons: Array<{ ring: LatLngPoint[]; props: Record<string, unknown>; areaSqm: number; layerHint: string }> = [];
    const points: Array<{ pt: LatLngPoint; props: Record<string, unknown>; layerHint: string }> = [];
    let primaryDetectedCrs = 'EPSG:4326';
    let assignedBoundaryRole = false;

    for (let layerIdx = 0; layerIdx < layerNames.length; layerIdx += 1) {
      const tableName = layerNames[layerIdx];
      const meta = geomCols.get(tableName);
      if (!meta) continue;
      const srsEntry = srsMap.get(meta.srsId);
      const crsLabel = srsEntry?.crsCode || `EPSG:${meta.srsId || 4326}`;
      if (layerIdx === 0 || primaryDetectedCrs === 'EPSG:4326') {
        primaryDetectedCrs = crsLabel;
      }
      const reproject = makeReprojector(crsLabel, srsEntry?.definition);

      const safeTable = escapeSqlIdent(tableName);
      const rowsRes = db.exec(`SELECT * FROM ${safeTable} LIMIT 1000`);
      if (!rowsRes[0]) {
        layers.push({
          tableName,
          geometryType: meta.geomType,
          featureCount: 0,
          srsId: meta.srsId,
          crsLabel,
          role: 'mixed',
          colorHex: layerColorForRole('mixed', layerIdx),
          columns: [],
          features: [],
        });
        continue;
      }

      const columns = rowsRes[0].columns;
      const geomIdx = columns.findIndex((c) => c.toLowerCase() === meta.geomCol.toLowerCase());
      let polyCount = 0;
      let lineCount = 0;
      let pointCount = 0;
      const layerFeatures: ParsedGpkgVectorFeature[] = [];

      for (const row of rowsRes[0].values) {
        const props: Record<string, unknown> = {};
        for (let c = 0; c < columns.length; c++) {
          if (c !== geomIdx) props[columns[c]] = row[c];
        }

        const rawGeom = geomIdx >= 0 ? row[geomIdx] : null;
        if (!(rawGeom instanceof Uint8Array)) continue;
        const decoded = parseGpkgBinaryGeometry(rawGeom);
        const featureSrs = decoded.srsId ? srsMap.get(decoded.srsId) : undefined;
        const featReproject = featureSrs
          ? makeReprojector(featureSrs.crsCode, featureSrs.definition)
          : reproject;

        if (!decoded.geom) continue;
        const featProps = compactFeatureProps(props);
        const featLabel = featureLabelFromProps(props, tableName);

        if (decoded.geom.kind === 'linestring' && decoded.geom.polygons && decoded.geom.polygons.length > 0) {
          for (const rawLine of decoded.geom.polygons) {
            const line = rawLine.map(([x, y]) => featReproject(x, y));
            if (line.length >= 2) {
              lineCount += 1;
              if (layerFeatures.length < 800) {
                layerFeatures.push({
                  kind: 'polyline',
                  coords: line,
                  label: featLabel,
                  props: featProps,
                });
              }
            }
          }
        } else if (decoded.geom.polygons && decoded.geom.polygons.length > 0) {
          for (const rawRing of decoded.geom.polygons) {
            const ring = rawRing.map(([x, y]) => featReproject(x, y));
            if (ring.length >= 3) {
              polyCount += 1;
              polygons.push({
                ring,
                props,
                areaSqm: approxRingAreaSqm(ring),
                layerHint: tableName,
              });
              if (layerFeatures.length < 800) {
                layerFeatures.push({
                  kind: 'polygon',
                  coords: ring,
                  label: featLabel,
                  props: featProps,
                });
              }
            }
          }
        } else if (decoded.geom.points && decoded.geom.points.length > 0) {
          if (decoded.geom.kind === 'linestring') {
            const line = decoded.geom.points.map(([x, y]) => featReproject(x, y));
            if (line.length >= 2) {
              lineCount += 1;
              if (layerFeatures.length < 800) {
                layerFeatures.push({
                  kind: 'polyline',
                  coords: line,
                  label: featLabel,
                  props: featProps,
                });
              }
              // Only treat closed linestrings in explicit boundary/parcel layers as polygon candidates
              const first = line[0];
              const last = line[line.length - 1];
              const isClosed =
                line.length >= 4 &&
                Math.abs(first.lat - last.lat) < 0.00005 &&
                Math.abs(first.lng - last.lng) < 0.00005;
              if (isClosed && /bound|parcel|lot|zone|area/i.test(tableName)) {
                polyCount += 1;
                polygons.push({
                  ring: line,
                  props,
                  areaSqm: approxRingAreaSqm(line),
                  layerHint: tableName,
                });
              }
            }
          } else {
            for (const [x, y] of decoded.geom.points) {
              const pt = featReproject(x, y);
              pointCount += 1;
              points.push({
                pt,
                props,
                layerHint: tableName,
              });
              if (layerFeatures.length < 800) {
                layerFeatures.push({
                  kind: 'point',
                  coords: [pt],
                  label: featLabel,
                  props: featProps,
                });
              }
            }
          }
        }
      }

      const isExplicitCameras = /camera|anpr|cctv|radar|lidar_pole|pole|sensor|gantry/i.test(tableName);
      const isExplicitAisles = /aisle|lane|road|street|curb|path|route|drive|centerline|marking/i.test(tableName);
      const isExplicitBoundary = EXPLICIT_BOUNDARY_LAYER_RE.test(tableName);
      const isExplicitSlots = EXPLICIT_SLOT_LAYER_RE.test(tableName) && !isExplicitBoundary;
      const isNonParkingInfra = EXPLICIT_NON_BAY_LAYER_RE.test(tableName) && !isExplicitSlots && !isExplicitAisles && !isExplicitCameras;

      let role: ParsedGpkgLayerInfo['role'] = 'mixed';
      if (isExplicitCameras) {
        role = 'cameras';
      } else if (isNonParkingInfra) {
        role = 'mixed';
      } else if (isExplicitAisles || (lineCount > 0 && polyCount === 0 && pointCount === 0 && !isExplicitBoundary)) {
        role = 'aisles';
      } else if (isExplicitSlots) {
        role = 'slots';
      } else if (isExplicitBoundary && !assignedBoundaryRole) {
        role = 'boundary';
        assignedBoundaryRole = true;
      } else if (!assignedBoundaryRole && polyCount > 0 && polyCount <= 3 && pointCount === 0) {
        role = 'boundary';
        assignedBoundaryRole = true;
      }

      layers.push({
        tableName,
        geometryType: meta.geomType,
        featureCount: rowsRes[0].values.length,
        srsId: meta.srsId,
        crsLabel,
        role,
        colorHex: layerColorForRole(role, layerIdx),
        columns: columns.filter((c) => c !== meta.geomCol),
        features: layerFeatures,
      });
    }

    // If no layer was explicitly named as slots, promote the primary point layer (if any) only when it was used for slots
    if (!layers.some((l) => l.role === 'slots')) {
      const candidateSlotLayer = layers.find(
        (l) =>
          l.role === 'mixed' &&
          l.features.some((f) => f.kind === 'point') &&
          !/tree|light|lamp|sign|bollard|gate|hydrant|kiosk|util|pipe|manhole|drain/i.test(l.tableName)
      );
      if (candidateSlotLayer) {
        candidateSlotLayer.role = 'slots';
        candidateSlotLayer.colorHex = layerColorForRole('slots', 0);
      }
    }

    // 3. Discover any non-spatial attribute tables (e.g. rules, violations, fines, tariffs, roles)
    const attributeTables: ParsedGpkgAttributeTable[] = [];
    const extractedViolations: ParsedGpkgViolation[] = [];

    const mapViolationType = (raw: string): ParsedGpkgViolation['violationType'] => {
      const s = raw.toLowerCase();
      if (/pod|disab|handicap|wheelchair|همم/.test(s)) return 'POD misuse';
      if (/ev|electric|charg|شحن/.test(s)) return 'EV non-charging';
      if (/double|two.?bay|2.?bay|موقفين/.test(s)) return 'Double parking';
      if (/overstay|expir|exceed|تجاوز/.test(s)) return 'Overstay';
      if (/restrict|no.?park|hydrant|fire|shipment|forbid|prohibit|ممنوع|حريق/.test(s)) return 'Restricted zone';
      return 'Non-payment';
    };

    try {
      const tblRes = db.exec(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'gpkg_%' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'rtree_%'"
      );
      if (tblRes[0]) {
        for (const r of tblRes[0].values) {
          const tName = String(r[0] || '');
          if (!tName || geomCols.has(tName)) continue;
          try {
            const safeTbl = escapeSqlIdent(tName);
            const dataRes = db.exec(`SELECT * FROM ${safeTbl} LIMIT 250`);
            if (!dataRes[0]) continue;
            const cols = dataRes[0].columns;
            const rows: Record<string, unknown>[] = dataRes[0].values.map((vals) => {
              const obj: Record<string, unknown> = {};
              for (let i = 0; i < cols.length; i++) obj[cols[i]] = vals[i];
              return obj;
            });
            attributeTables.push({
              tableName: tName,
              rowCount: rows.length,
              columns: cols,
              rows,
            });
            if (/violat|fine|case|citation|offense|infract/i.test(tName)) {
              for (const row of rows) {
                const plateVal = String(row.plate || row.license_plate || row.plate_number || row.vehicle_plate || '').trim();
                const spaceVal = String(row.space_id || row.slot_id || row.bay_id || row.space_code || '').trim();
                const typeVal = String(row.violation_type || row.violation || row.type || row.reason || 'Restricted zone');
                const fineNum = Number(row.fine_aed ?? row.fine ?? row.amount ?? 0);
                const noteVal = String(row.note || row.notes || row.description || '').trim();
                if (plateVal || spaceVal) {
                  extractedViolations.push({
                    plate: plateVal || `UNIDENTIFIED-${spaceVal || extractedViolations.length + 1}`,
                    spaceCode: spaceVal || undefined,
                    violationType: mapViolationType(typeVal),
                    fineAed: Number.isFinite(fineNum) && fineNum > 0 ? fineNum : undefined,
                    note: noteVal || `Imported from GPKG table ${tName}`,
                    stage: /confirm|approv|issu/i.test(String(row.stage || row.status || '')) ? 'confirmed' : 'awaiting_review',
                  });
                }
              }
            }
          } catch {
            // ignore unreadable auxiliary table
          }
        }
      }
    } catch {
      // ignore sqlite_master query failure
    }

    // Also inspect spatial features for any embedded violation records (e.g. plate + violation/status='violation')
    for (const layer of layers) {
      const isViolLayer = /violat|fine|citation|offense|infract/i.test(layer.tableName);
      for (const feat of layer.features) {
        const p = (feat.props || {}) as Record<string, unknown>;
        const statusStr = String(p.status || p.state || '').toLowerCase();
        const violStr = String(p.violation_type || p.violation || '');
        const plateStr = String(p.plate || p.license_plate || p.plate_number || '').trim();
        if (isViolLayer || statusStr === 'violation' || Boolean(violStr && plateStr)) {
          extractedViolations.push({
            plate: plateStr || `UNIDENTIFIED-${feat.label || layer.tableName}`,
            spaceCode: feat.label || String(p.slot_id || p.space_id || p.id || '').trim() || undefined,
            violationType: mapViolationType(violStr || String(p.reason || p.note || layer.tableName)),
            fineAed: Number(p.fine_aed ?? p.fine ?? 0) > 0 ? Number(p.fine_aed ?? p.fine) : undefined,
            note: String(p.note || p.reason || `Imported from GPKG layer ${layer.tableName}`),
            stage: /confirm|approv|issu/i.test(statusStr) ? 'confirmed' : 'awaiting_review',
          });
        }
      }
    }

    const finalized = finalizeResult({
      filename,
      format: 'gpkg',
      detectedCrs: primaryDetectedCrs,
      layers,
      polygons,
      points,
      warnings,
    });
    return {
      ...finalized,
      attributeTables: attributeTables.length > 0 ? attributeTables : undefined,
      extractedViolations: extractedViolations.length > 0 ? extractedViolations : undefined,
    };
  } finally {
    db.close();
  }
}

export function parseGeoJsonSiteMapping(
  rawJson: unknown,
  filename: string
): ParsedSiteMappingResult {
  const obj = (rawJson || {}) as {
    type?: string;
    crs?: { properties?: { name?: string } };
    features?: Array<{
      geometry?: { type?: string; coordinates?: unknown };
      properties?: Record<string, unknown>;
    }>;
    geometry?: { type?: string; coordinates?: unknown };
    properties?: Record<string, unknown>;
  };

  const features =
    obj.type === 'FeatureCollection' && Array.isArray(obj.features)
      ? obj.features
      : obj.type === 'Feature'
        ? [obj]
        : obj.geometry
          ? [{ geometry: obj.geometry, properties: obj.properties || {} }]
          : [];

  if (features.length === 0) {
    throw new Error('GeoJSON file contains no FeatureCollection features.');
  }

  const crsName = obj.crs?.properties?.name || 'EPSG:4326';
  const epsgMatch = crsName.match(/EPSG[:/]+(\d+)/i);
  const detectedCrs = epsgMatch ? `EPSG:${epsgMatch[1]}` : 'EPSG:4326';
  const srsId = epsgMatch ? Number(epsgMatch[1]) : 4326;
  const reproject = makeReprojector(detectedCrs);

  const polygons: Array<{ ring: LatLngPoint[]; props: Record<string, unknown>; areaSqm: number; layerHint: string }> = [];
  const points: Array<{ pt: LatLngPoint; props: Record<string, unknown>; layerHint: string }> = [];
  const layerBuckets = new Map<
    string,
    { features: ParsedGpkgVectorFeature[]; columns: Set<string>; kinds: Set<string>; count: number }
  >();

  const ensureBucket = (name: string) => {
    let b = layerBuckets.get(name);
    if (!b) {
      b = { features: [], columns: new Set<string>(), kinds: new Set<string>(), count: 0 };
      layerBuckets.set(name, b);
    }
    return b;
  };

  for (const feat of features.slice(0, 1000)) {
    const geom = feat.geometry;
    const props = feat.properties || {};
    if (!geom || !geom.coordinates) continue;

    const layerName = String(
      props.layer ||
        props.layer_name ||
        props.table ||
        (geom.type === 'LineString' || geom.type === 'MultiLineString'
          ? 'drive_aisles'
          : geom.type === 'Point'
            ? 'parking_bays'
            : 'parking_boundary')
    );

    const bucket = ensureBucket(layerName);
    bucket.count += 1;
    bucket.kinds.add((geom.type || 'GEOMETRY').toUpperCase());
    for (const k of Object.keys(props)) bucket.columns.add(k);
    const featProps = compactFeatureProps(props);
    const featLabel = featureLabelFromProps(props, layerName);

    if (geom.type === 'Point') {
      const [x, y] = geom.coordinates as [number, number];
      const pt = reproject(x, y);
      points.push({ pt, props, layerHint: layerName });
      if (bucket.features.length < 800) {
        bucket.features.push({ kind: 'point', coords: [pt], label: featLabel, props: featProps });
      }
    } else if (geom.type === 'LineString') {
      const coords = (geom.coordinates as Array<[number, number]>).map(([x, y]) => reproject(x, y));
      if (coords.length >= 2 && bucket.features.length < 800) {
        bucket.features.push({ kind: 'polyline', coords, label: featLabel, props: featProps });
      }
    } else if (geom.type === 'MultiLineString') {
      for (const part of geom.coordinates as Array<Array<[number, number]>>) {
        const coords = part.map(([x, y]) => reproject(x, y));
        if (coords.length >= 2 && bucket.features.length < 800) {
          bucket.features.push({ kind: 'polyline', coords, label: featLabel, props: featProps });
        }
      }
    } else if (geom.type === 'Polygon') {
      const rings = geom.coordinates as Array<Array<[number, number]>>;
      if (rings[0]?.length >= 3) {
        const ring = rings[0].map(([x, y]) => reproject(x, y));
        polygons.push({
          ring,
          props,
          areaSqm: approxRingAreaSqm(ring),
          layerHint: layerName,
        });
        if (bucket.features.length < 800) {
          bucket.features.push({ kind: 'polygon', coords: ring, label: featLabel, props: featProps });
        }
      }
    } else if (geom.type === 'MultiPolygon') {
      const mPolys = geom.coordinates as Array<Array<Array<[number, number]>>>;
      for (const poly of mPolys) {
        if (poly[0]?.length >= 3) {
          const ring = poly[0].map(([x, y]) => reproject(x, y));
          polygons.push({
            ring,
            props,
            areaSqm: approxRingAreaSqm(ring),
            layerHint: layerName,
          });
          if (bucket.features.length < 800) {
            bucket.features.push({ kind: 'polygon', coords: ring, label: featLabel, props: featProps });
          }
        }
      }
    }
  }

  let geojsonBoundaryAssigned = false;
  const layers: ParsedGpkgLayerInfo[] = Array.from(layerBuckets.entries()).map(
    ([tableName, bucket], idx) => {
      const isExplicitCameras = /camera|anpr|cctv|radar|lidar_pole|pole|sensor|gantry/i.test(tableName);
      const isExplicitAisles = /aisle|lane|road|street|curb|path|route|drive|centerline|marking/i.test(tableName);
      const isExplicitBoundary = EXPLICIT_BOUNDARY_LAYER_RE.test(tableName);
      const isExplicitSlots = EXPLICIT_SLOT_LAYER_RE.test(tableName) && !isExplicitBoundary;
      const isNonParkingInfra = EXPLICIT_NON_BAY_LAYER_RE.test(tableName) && !isExplicitSlots && !isExplicitAisles && !isExplicitCameras;

      let role: ParsedGpkgLayerInfo['role'] = 'mixed';
      if (isExplicitCameras) {
        role = 'cameras';
      } else if (isNonParkingInfra) {
        role = 'mixed';
      } else if (
        isExplicitAisles ||
        (!isExplicitBoundary && (bucket.kinds.has('LINESTRING') || bucket.kinds.has('MULTILINESTRING')) && !bucket.kinds.has('POLYGON'))
      ) {
        role = 'aisles';
      } else if (isExplicitSlots) {
        role = 'slots';
      } else if ((isExplicitBoundary || bucket.kinds.has('POLYGON')) && !geojsonBoundaryAssigned) {
        role = 'boundary';
        geojsonBoundaryAssigned = true;
      } else if (bucket.kinds.size === 1 && bucket.kinds.has('POINT') && layerBuckets.size <= 2) {
        role = 'slots';
      }

      return {
        tableName,
        geometryType: bucket.kinds.size === 1 ? Array.from(bucket.kinds)[0] : 'MIXED',
        featureCount: bucket.count,
        srsId,
        crsLabel: detectedCrs,
        role,
        colorHex: layerColorForRole(role, idx),
        columns: Array.from(bucket.columns),
        features: bucket.features,
      };
    }
  );

  return finalizeResult({
    filename,
    format: 'geojson',
    detectedCrs,
    layers,
    polygons,
    points,
    warnings: [],
  });
}

// Helper to encode a GeoPackage Binary Point/Polygon for genuine sample .gpkg export
function encodeGpkgPoint(srsId: number, x: number, y: number): Uint8Array {
  const buf = new ArrayBuffer(8 + 21);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes[0] = 0x47; // 'G'
  bytes[1] = 0x50; // 'P'
  bytes[2] = 0x00; // version 0
  bytes[3] = 0x01; // little-endian header, no envelope
  view.setInt32(4, srsId, true);
  // WKB Point
  view.setUint8(8, 1);
  view.setUint32(9, 1, true);
  view.setFloat64(13, x, true);
  view.setFloat64(21, y, true);
  return bytes;
}

function encodeGpkgPolygon(srsId: number, ring: Array<[number, number]>): Uint8Array {
  const closed =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring
      : [...ring, ring[0]];
  const buf = new ArrayBuffer(8 + 13 + closed.length * 16);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes[0] = 0x47;
  bytes[1] = 0x50;
  bytes[2] = 0x00;
  bytes[3] = 0x01;
  view.setInt32(4, srsId, true);
  // WKB Polygon
  view.setUint8(8, 1);
  view.setUint32(9, 3, true);
  view.setUint32(13, 1, true); // 1 ring
  view.setUint32(17, closed.length, true);
  let offset = 21;
  for (const [x, y] of closed) {
    view.setFloat64(offset, x, true);
    view.setFloat64(offset + 8, y, true);
    offset += 16;
  }
  return bytes;
}

function encodeGpkgLineString(srsId: number, line: Array<[number, number]>): Uint8Array {
  const buf = new ArrayBuffer(8 + 9 + line.length * 16);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes[0] = 0x47;
  bytes[1] = 0x50;
  bytes[2] = 0x00;
  bytes[3] = 0x01;
  view.setInt32(4, srsId, true);
  // WKB LineString (type 2)
  view.setUint8(8, 1);
  view.setUint32(9, 2, true);
  view.setUint32(13, line.length, true);
  let offset = 17;
  for (const [x, y] of line) {
    view.setFloat64(offset, x, true);
    view.setFloat64(offset + 8, y, true);
    offset += 16;
  }
  return bytes;
}

export async function generateSampleGeoPackageBuffer(): Promise<Buffer> {
  const SQL = await getSqlJs();
  const db = new SQL.Database();

  try {
    db.run(`
      CREATE TABLE gpkg_spatial_ref_sys (
        srs_name TEXT NOT NULL,
        srs_id INTEGER NOT NULL PRIMARY KEY,
        organization TEXT NOT NULL,
        organization_coordsys_id INTEGER NOT NULL,
        definition TEXT NOT NULL,
        description TEXT
      );
      INSERT INTO gpkg_spatial_ref_sys VALUES
        ('WGS 84', 4326, 'EPSG', 4326, 'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]', 'WGS84 Lat/Lng'),
        ('WGS 84 / UTM zone 40N', 32640, 'EPSG', 32640, 'PROJCS["WGS 84 / UTM zone 40N",GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",57],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",0],UNIT["metre",1]]', 'UAE / Abu Dhabi UTM Zone 40N');

      CREATE TABLE gpkg_contents (
        table_name TEXT NOT NULL PRIMARY KEY,
        data_type TEXT NOT NULL,
        identifier TEXT,
        description TEXT,
        last_change DATETIME NOT NULL,
        min_x DOUBLE,
        min_y DOUBLE,
        max_x DOUBLE,
        max_y DOUBLE,
        srs_id INTEGER
      );

      CREATE TABLE gpkg_geometry_columns (
        table_name TEXT NOT NULL,
        column_name TEXT NOT NULL,
        geometry_type_name TEXT NOT NULL,
        srs_id INTEGER NOT NULL,
        z TINYINT NOT NULL,
        m TINYINT NOT NULL,
        PRIMARY KEY (table_name, column_name)
      );

      CREATE TABLE parking_boundary (
        fid INTEGER PRIMARY KEY AUTOINCREMENT,
        geom BLOB,
        area_name TEXT,
        zone_name TEXT,
        district TEXT,
        address TEXT
      );

      CREATE TABLE parking_bays (
        fid INTEGER PRIMARY KEY AUTOINCREMENT,
        geom BLOB,
        bay_code TEXT,
        bay_type TEXT,
        confidence REAL
      );

      CREATE TABLE drive_aisles (
        fid INTEGER PRIMARY KEY AUTOINCREMENT,
        geom BLOB,
        name TEXT,
        direction TEXT,
        width_m REAL
      );

      CREATE TABLE anpr_lidar_poles (
        fid INTEGER PRIMARY KEY AUTOINCREMENT,
        geom BLOB,
        camera_id TEXT,
        kind TEXT,
        coverage_deg INTEGER
      );
    `);

    // Generate authentic Abu Dhabi Saadiyat Cultural Plaza coordinates in UTM Zone 40N (EPSG:32640)
    const centerLat = 24.5338;
    const centerLng = 54.4046;
    const wgsPolygon: Array<[number, number]> = [
      [centerLng - 0.00072, centerLat + 0.00042],
      [centerLng + 0.00076, centerLat + 0.00046],
      [centerLng + 0.00072, centerLat - 0.00042],
      [centerLng - 0.00074, centerLat - 0.00044],
    ];
    const utmPolygon = wgsPolygon.map(([lng, lat]) => proj4('EPSG:4326', 'EPSG:32640', [lng, lat]) as [number, number]);

    const boundaryStmt = db.prepare(
      'INSERT INTO parking_boundary (geom, area_name, zone_name, district, address) VALUES (?, ?, ?, ?, ?)'
    );
    boundaryStmt.run([
      encodeGpkgPolygon(32640, utmPolygon),
      'Saadiyat Cultural Precinct',
      'Museum Boulevard LiDAR Sector',
      'Saadiyat Cultural District',
      'Jacques Chirac St, Saadiyat Island',
    ]);
    boundaryStmt.free();

    const baySpecs: Array<{ code: string; type: SpaceType; dLng: number; dLat: number }> = [
      { code: 'SC01', type: 'EV', dLng: -0.00048, dLat: 0.00018 },
      { code: 'SC02', type: 'EV', dLng: -0.00032, dLat: 0.00018 },
      { code: 'SC03', type: 'POD', dLng: -0.00016, dLat: 0.00018 },
      { code: 'SC04', type: 'Premium', dLng: 0.0, dLat: 0.00018 },
      { code: 'SC05', type: 'Premium', dLng: 0.00016, dLat: 0.00018 },
      { code: 'SC06', type: 'Standard', dLng: 0.00032, dLat: 0.00018 },
      { code: 'SC07', type: 'Standard', dLng: 0.00048, dLat: 0.00018 },
      { code: 'SC08', type: 'Standard', dLng: -0.00048, dLat: -0.00018 },
      { code: 'SC09', type: 'Standard', dLng: -0.00032, dLat: -0.00018 },
      { code: 'SC10', type: 'Standard', dLng: -0.00016, dLat: -0.00018 },
      { code: 'SC11', type: 'Standard', dLng: 0.0, dLat: -0.00018 },
      { code: 'SC12', type: 'Standard', dLng: 0.00016, dLat: -0.00018 },
      { code: 'SC13', type: 'EV', dLng: 0.00032, dLat: -0.00018 },
      { code: 'SC14', type: 'Loading', dLng: 0.00048, dLat: -0.00018 },
    ];

    const slotStmt = db.prepare(
      'INSERT INTO parking_bays (geom, bay_code, bay_type, confidence) VALUES (?, ?, ?, ?)'
    );
    for (const s of baySpecs) {
      const [ux, uy] = proj4('EPSG:4326', 'EPSG:32640', [centerLng + s.dLng, centerLat + s.dLat]);
      slotStmt.run([encodeGpkgPoint(32640, ux, uy), s.code, s.type, 0.992]);
    }
    slotStmt.free();

    const aisleLines: Array<{ name: string; dir: string; w: number; pts: Array<[number, number]> }> = [
      {
        name: 'Central Drive Aisle',
        dir: 'two-way',
        w: 6.4,
        pts: [
          [centerLng - 0.00062, centerLat],
          [centerLng + 0.00064, centerLat],
        ],
      },
      {
        name: 'West Entry Lane',
        dir: 'entry',
        w: 4.8,
        pts: [
          [centerLng - 0.00062, centerLat - 0.00034],
          [centerLng - 0.00062, centerLat + 0.00034],
        ],
      },
    ];
    const aisleStmt = db.prepare(
      'INSERT INTO drive_aisles (geom, name, direction, width_m) VALUES (?, ?, ?, ?)'
    );
    for (const a of aisleLines) {
      const utmPts = a.pts.map(([lng, lat]) => proj4('EPSG:4326', 'EPSG:32640', [lng, lat]) as [number, number]);
      aisleStmt.run([encodeGpkgLineString(32640, utmPts), a.name, a.dir, a.w]);
    }
    aisleStmt.free();

    const sensorPoles: Array<{ id: string; kind: string; fov: number; dLng: number; dLat: number }> = [
      { id: 'ANPR-GATE-01', kind: 'Entry ANPR Gantry', fov: 120, dLng: -0.00065, dLat: -0.00034 },
      { id: 'LIDAR-MAST-02', kind: '360° Hesai LiDAR Pole', fov: 360, dLng: 0.00004, dLat: 0.00001 },
    ];
    const sensorStmt = db.prepare(
      'INSERT INTO anpr_lidar_poles (geom, camera_id, kind, coverage_deg) VALUES (?, ?, ?, ?)'
    );
    for (const cam of sensorPoles) {
      const [ux, uy] = proj4('EPSG:4326', 'EPSG:32640', [centerLng + cam.dLng, centerLat + cam.dLat]);
      sensorStmt.run([encodeGpkgPoint(32640, ux, uy), cam.id, cam.kind, cam.fov]);
    }
    sensorStmt.free();

    const xs = utmPolygon.map((p) => p[0]);
    const ys = utmPolygon.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const now = new Date().toISOString();
    db.run(
      `INSERT INTO gpkg_contents VALUES
        ('parking_boundary', 'features', 'Parking Area Boundary', 'LiDAR mapped perimeter', '${now}', ${minX}, ${minY}, ${maxX}, ${maxY}, 32640),
        ('parking_bays', 'features', 'Parking Bays', 'Classified EV/POD/Standard bays', '${now}', ${minX}, ${minY}, ${maxX}, ${maxY}, 32640),
        ('drive_aisles', 'features', 'Drive Aisles', 'Access & circulation centerlines', '${now}', ${minX}, ${minY}, ${maxX}, ${maxY}, 32640),
        ('anpr_lidar_poles', 'features', 'ANPR & LiDAR Poles', 'Enforcement camera & sensor masts', '${now}', ${minX}, ${minY}, ${maxX}, ${maxY}, 32640);
       INSERT INTO gpkg_geometry_columns VALUES
        ('parking_boundary', 'geom', 'POLYGON', 32640, 0, 0),
        ('parking_bays', 'geom', 'POINT', 32640, 0, 0),
        ('drive_aisles', 'geom', 'LINESTRING', 32640, 0, 0),
        ('anpr_lidar_poles', 'geom', 'POINT', 32640, 0, 0);`
    );

    const exported = db.export();
    return Buffer.from(exported);
  } finally {
    db.close();
  }
}
